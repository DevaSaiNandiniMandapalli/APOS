#!/usr/bin/env node
/**
 * APOS development launcher.
 *
 * Starts each acquired project as an independent OS process, records real
 * PIDs, captures per-process logs and writes a status registry that the APOS
 * API serves to the development dashboard.
 *
 * Commands:
 *   start <target|all>   start a project, a single process, or everything
 *   stop  <target|all>   stop a project, a single process, or everything
 *   restart <target|all>
 *   status               live table of every registered process
 *   logs [id]            print the log path (and tail) for a process
 *
 * Flags:
 *   --detach             leave processes running, with a small monitor that
 *                        keeps the status registry fresh. Without it the
 *                        launcher supervises in the foreground (Ctrl+C stops).
 */

import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import {
  ROOT,
  processes,
  processById,
  projects,
  resolveTargets,
} from "./projects.mjs";

const STATE_DIR = path.join(ROOT, ".apos");
const PID_DIR = path.join(STATE_DIR, "pids");
const LOG_DIR = path.join(STATE_DIR, "logs");
const STATUS_FILE = path.join(STATE_DIR, "dev-status.json");
const MONITOR_FILE = path.join(PID_DIR, "monitor.json");
const SUPERVISOR_FILE = path.join(PID_DIR, "supervisor.json");
const TMP_DIR = path.join(STATE_DIR, "tmp");
const SELF = fileURLToPath(import.meta.url);
const WRAPPER = path.join(ROOT, "scripts", "development", "run-logged.mjs");
const SPAWN_HELPER = path.join(
  ROOT,
  "scripts",
  "development",
  "spawn-hidden.ps1",
);

const isWin = process.platform === "win32";
const HEALTH_TIMEOUT_MS = 2500;
const START_TIMEOUT_MS = 90_000;

function ensureDirs() {
  for (const dir of [
    STATE_DIR,
    PID_DIR,
    LOG_DIR,
    TMP_DIR,
    path.join(STATE_DIR, "output"),
  ]) {
    mkdirSync(dir, { recursive: true });
  }
}

function pidFile(id) {
  return path.join(PID_DIR, `${id}.json`);
}

function logFile(id) {
  return path.join(LOG_DIR, `${id}.log`);
}

function readPid(id) {
  try {
    return JSON.parse(readFileSync(pidFile(id), "utf8"));
  } catch {
    return null;
  }
}

function writePid(id, data) {
  writeFileSync(pidFile(id), JSON.stringify(data, null, 2), "utf8");
}

function removePid(id) {
  try {
    rmSync(pidFile(id), { force: true });
  } catch {
    // ignore
  }
}

function isAlive(pid) {
  if (!pid || Number.isNaN(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

function readJsonFile(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function isMonitorRunning() {
  const info = readJsonFile(MONITOR_FILE);
  return Boolean(info?.pid && isAlive(info.pid));
}

function isSupervisorRunning() {
  const info = readJsonFile(SUPERVISOR_FILE);
  return Boolean(info?.pid && isAlive(info.pid));
}

function anyLauncherRunning() {
  return isMonitorRunning() || isSupervisorRunning();
}

function spawnMonitor() {
  if (isMonitorRunning()) return;

  const child = spawn(process.execPath, [SELF, "monitor"], {
    cwd: ROOT,
    env: { ...process.env, FORCE_COLOR: "0" },
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
  writeFileSync(
    MONITOR_FILE,
    JSON.stringify(
      { pid: child.pid, startedAt: new Date().toISOString() },
      null,
      2,
    ),
    "utf8",
  );
}

async function stopMonitor() {
  for (const file of [MONITOR_FILE, SUPERVISOR_FILE]) {
    const info = readJsonFile(file);
    if (info?.pid && isAlive(info.pid)) {
      await killTree(info.pid);
    }
    try {
      rmSync(file, { force: true });
    } catch {
      // ignore
    }
  }
}

async function monitorLoop() {
  ensureDirs();
  writeFileSync(
    MONITOR_FILE,
    JSON.stringify(
      { pid: process.pid, startedAt: new Date().toISOString() },
      null,
      2,
    ),
    "utf8",
  );

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    const info = readJsonFile(MONITOR_FILE);
    if (info?.pid === process.pid) {
      try {
        rmSync(MONITOR_FILE, { force: true });
      } catch {
        // ignore
      }
    }
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  const tick = async () => {
    try {
      writeStatus(await collectStatus());
    } catch {
      // A failed status write must not kill the monitor.
    }
  };
  await tick();
  setInterval(() => void tick(), 5000);
}

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(700);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function checkHealth(url) {
  if (!url) return "unknown";
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      redirect: "manual",
    });
    // Any HTTP response means the server is listening and answering.
    return response.status < 500 ? "ok" : "unreachable";
  } catch {
    return "unreachable";
  }
}

function baseRecord(proc) {
  return {
    id: proc.id,
    projectId: proc.projectId,
    label: proc.label,
    pid: null,
    state: "stopped",
    health: "unknown",
    port: proc.port ?? null,
    url: proc.url ?? null,
    startedAt: null,
    logFile: path.relative(ROOT, logFile(proc.id)).replace(/\\/g, "/"),
    exitCode: null,
    note: proc.note ?? null,
  };
}

async function collectProcessStatus(proc) {
  const record = baseRecord(proc);
  const info = readPid(proc.id);

  if (!info) {
    // No registry entry: report the port honestly if something else owns it.
    if (proc.port && (await portInUse(proc.port))) {
      record.state = "unknown";
      record.health = await checkHealth(proc.healthUrl);
      record.note = "Port is in use by a process the launcher did not start.";
    }
    return record;
  }

  record.pid = info.pid ?? null;
  record.startedAt = info.startedAt ?? null;

  if (!isAlive(info.pid)) {
    const age = info.startedAt ? Date.now() - Date.parse(info.startedAt) : Infinity;
    record.state = age < 120_000 ? "error" : "stopped";
    // Never show a dead PID as if it were a live process.
    record.pid = null;
    if (record.state === "error") {
      record.note =
        "Process exited shortly after start. Open the log for the reason.";
    }
    return record;
  }

  record.health = await checkHealth(proc.healthUrl);
  const age = info.startedAt ? Date.now() - Date.parse(info.startedAt) : Infinity;
  if (record.health === "ok") {
    record.state = "running";
  } else if (age < START_TIMEOUT_MS) {
    record.state = "starting";
  } else {
    record.state = "error";
    record.note = "Process is alive but its health endpoint does not answer.";
  }
  return record;
}

function aggregateProject(project, records) {
  const own = records.filter((record) => record.projectId === project.id);
  let state = "stopped";
  if (own.some((record) => record.state === "running")) state = "running";
  else if (own.some((record) => record.state === "starting")) state = "starting";
  else if (own.some((record) => record.state === "error")) state = "error";
  else if (own.some((record) => record.state === "unknown")) state = "unknown";

  const health = own.some((record) => record.health === "ok")
    ? "ok"
    : own.some((record) => record.health === "unreachable")
      ? "unreachable"
      : "unknown";

  return {
    id: project.id,
    name: project.name,
    url: project.url ?? null,
    port: project.port ?? null,
    state,
    health,
    note: project.note ?? null,
    processes: own,
  };
}

async function collectStatus() {
  const records = [];
  for (const proc of processes) {
    records.push(await collectProcessStatus(proc));
  }
  const projectStatuses = projects.map((project) =>
    aggregateProject(project, records),
  );
  return {
    generatedAt: new Date().toISOString(),
    apiVersion: "0.1.0",
    statusFileFound: true,
    launcherRunning: anyLauncherRunning(),
    projects: projectStatuses,
    processes: records,
  };
}

function writeStatus(status) {
  const tmp = `${STATUS_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(status, null, 2), "utf8");
  // rename is atomic on the same volume
  try {
    rmSync(STATUS_FILE, { force: true });
  } catch {
    // ignore
  }
  writeFileSync(STATUS_FILE, readFileSync(tmp));
  rmSync(tmp, { force: true });
}

function spawnProcess(proc) {
  const cwd = path.resolve(ROOT, proc.cwd);
  if (!existsSync(cwd)) {
    return { ok: false, reason: `working directory missing: ${proc.cwd}` };
  }

  const log = logFile(proc.id);
  ensureDirs();

  if (isWin && existsSync(SPAWN_HELPER) && existsSync(WRAPPER)) {
    return spawnHiddenWindows(proc, cwd, log);
  }

  const fd = openSync(log, "a");
  writeSync(
    fd,
    `\n===== ${new Date().toISOString()} starting ${proc.id} =====\n` +
      `cwd: ${cwd}\ncommand: ${proc.command} ${proc.args.join(" ")}\n\n`,
  );

  // Windows cannot execute .cmd/.bat directly. Wrap npm.cmd in cmd.exe instead
  // of using shell:true, so arguments are passed as an explicit array.
  const needsCmd = isWin && /\.(cmd|bat)$/i.test(proc.command);
  const command = needsCmd ? process.env.ComSpec || "cmd.exe" : proc.command;
  const args = needsCmd
    ? ["/d", "/s", "/c", [proc.command, ...proc.args].map(quoteArg).join(" ")]
    : proc.args;

  let child;
  try {
    child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...(proc.env ?? {}), FORCE_COLOR: "0" },
      detached: true,
      stdio: ["ignore", fd, fd],
      windowsHide: true,
    });
  } catch (error) {
    writeSync(fd, `spawn failed: ${error?.message ?? error}\n`);
    closeSync(fd);
    return { ok: false, reason: error?.message ?? String(error) };
  }

  closeSync(fd);

  child.on("error", (error) => {
    appendFileSync(log, `process error: ${error?.message ?? error}\n`);
  });
  child.on("exit", (code, signal) => {
    appendFileSync(
      log,
      `\n===== ${new Date().toISOString()} exited code=${code} signal=${signal} =====\n`,
    );
    const info = readPid(proc.id);
    if (info && info.pid === child.pid) {
      writePid(proc.id, { ...info, exitCode: code, exitedAt: new Date().toISOString() });
    }
  });

  child.unref();

  writePid(proc.id, {
    id: proc.id,
    pid: child.pid,
    startedAt: new Date().toISOString(),
    command: proc.command,
    args: proc.args,
    cwd,
    port: proc.port ?? null,
    logFile: path.relative(ROOT, log).replace(/\\/g, "/"),
  });

  return { ok: true, pid: child.pid };
}

/**
 * Windows: start the wrapper with Start-Process -WindowStyle Hidden.
 *
 * A plain detached `spawn` still ends up in the caller's console/job in this
 * environment, so a console close delivers Ctrl+C to every dev server. The
 * hidden wrapper owns the child in its own console and keeps one merged log.
 */
function spawnHiddenWindows(proc, cwd, log) {
  const needsCmd = /\.(cmd|bat)$/i.test(proc.command);
  const command = needsCmd ? process.env.ComSpec || "cmd.exe" : proc.command;
  const args = needsCmd
    ? ["/d", "/s", "/c", [proc.command, ...proc.args].map(quoteArg).join(" ")]
    : proc.args;

  const specPath = path.join(TMP_DIR, `${proc.id}.json`);
  writeFileSync(
    specPath,
    JSON.stringify(
      {
        node: process.execPath,
        wrapper: WRAPPER,
        id: proc.id,
        command,
        args,
        cwd,
        env: proc.env ?? {},
        logFile: log,
        port: proc.port ?? null,
      },
      null,
      2,
    ),
    "utf8",
  );

  let output;
  try {
    output = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        SPAWN_HELPER,
        "-Spec",
        specPath,
      ],
      { encoding: "utf8", windowsHide: true, timeout: 30_000 },
    );
  } catch (error) {
    appendFileSync(
      log,
      `\n===== ${new Date().toISOString()} hidden spawn failed =====\n` +
        `${error?.message ?? error}\n`,
    );
    return { ok: false, reason: error?.message ?? String(error) };
  }

  const matches = output.match(/\d+/g);
  const pid = matches ? Number(matches[matches.length - 1]) : NaN;
  if (!Number.isInteger(pid) || pid <= 0) {
    appendFileSync(
      log,
      `\n===== ${new Date().toISOString()} hidden spawn returned no pid =====\n${output}\n`,
    );
    return { ok: false, reason: `could not read wrapper pid: ${output.trim()}` };
  }

  writePid(proc.id, {
    id: proc.id,
    pid,
    startedAt: new Date().toISOString(),
    command: proc.command,
    args: proc.args,
    cwd,
    port: proc.port ?? null,
    logFile: path.relative(ROOT, log).replace(/\\/g, "/"),
    wrapper: path.relative(ROOT, WRAPPER).replace(/\\/g, "/"),
  });

  return { ok: true, pid };
}

function quoteArg(value) {
  const text = String(value);
  return /[\s"]/.test(text) ? `"${text.replace(/"/g, '\\"')}"` : text;
}

async function waitForHealth(proc, timeoutMs = START_TIMEOUT_MS) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const info = readPid(proc.id);
    if (!info || !isAlive(info.pid)) return "dead";
    if ((await checkHealth(proc.healthUrl)) === "ok") return "ok";
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return "timeout";
}

async function start(target, options = {}) {
  ensureDirs();
  const resolved = resolveTargets(target);
  if (!resolved) {
    console.error(`Unknown target: ${target}`);
    console.error(
      `Valid targets: all, ${projects.map((p) => p.id).join(", ")}, or a process id.`,
    );
    process.exit(2);
  }

  console.log(`\nAPOS launcher - starting ${resolved.processes.length} process(es)\n`);

  const started = [];
  for (const id of resolved.processes) {
    const proc = processById.get(id);
    if (!proc) continue;

    const info = readPid(id);
    if (info && isAlive(info.pid)) {
      console.log(`  = ${id.padEnd(16)} already running (pid ${info.pid})`);
      continue;
    }

    if (proc.port && (await portInUse(proc.port))) {
      console.log(
        `  ! ${id.padEnd(16)} port ${proc.port} is already in use - not starting`,
      );
      writePid(id, {
        id,
        pid: null,
        startedAt: new Date().toISOString(),
        state: "error",
        note: `port ${proc.port} already in use`,
      });
      continue;
    }

    const result = spawnProcess(proc);
    if (!result.ok) {
      console.log(`  x ${id.padEnd(16)} ${result.reason}`);
      continue;
    }
    console.log(`  + ${id.padEnd(16)} pid ${result.pid}, waiting for health...`);
    started.push(proc);
  }

  writeStatus(await collectStatus());

  for (const proc of started) {
    const outcome = await waitForHealth(proc);
    const label = proc.id.padEnd(16);
    if (outcome === "ok") {
      console.log(`  ✓ ${label} ${proc.url ?? ""}`);
    } else if (outcome === "dead") {
      console.log(
        `  x ${label} exited during startup - see ${path.relative(ROOT, logFile(proc.id))}`,
      );
    } else {
      console.log(
        `  ! ${label} still starting after ${START_TIMEOUT_MS / 1000}s - see log`,
      );
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 400));

  if (options.detach) {
    if (started.length > 0 || processes.some((proc) => {
      const info = readPid(proc.id);
      return Boolean(info?.pid && isAlive(info.pid));
    })) {
      spawnMonitor();
    }
    writeStatus(await collectStatus());
    printStatusTable(await collectStatus());
    console.log(
      "\nProcesses run independently. Use `npm run status` and `npm run stop:all`.\n",
    );
    return;
  }

  writeFileSync(
    SUPERVISOR_FILE,
    JSON.stringify(
      { pid: process.pid, startedAt: new Date().toISOString() },
      null,
      2,
    ),
    "utf8",
  );
  writeStatus(await collectStatus());
  printStatusTable(await collectStatus());

  console.log(
    "\nSupervising. Press Ctrl+C to stop the processes started by this session.\n",
  );

  // Keep the registry fresh while the supervisor is alive.
  const heartbeat = setInterval(async () => {
    try {
      writeStatus(await collectStatus());
    } catch {
      // never let a status write kill the supervisor
    }
  }, 5000);
  // Keep the interval referenced: the supervisor must stay alive even when no
  // other handle is active. A pending Promise alone does not keep Node alive.

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(heartbeat);
    console.log(`\nReceived ${signal}. Stopping supervised processes...`);
    for (const proc of started) {
      const info = readPid(proc.id);
      if (info?.pid && isAlive(info.pid)) {
        await killTree(info.pid);
        removePid(proc.id);
        console.log(`  - ${proc.id}`);
      }
    }
    try {
      rmSync(SUPERVISOR_FILE, { force: true });
    } catch {
      // ignore
    }
    writeStatus(await collectStatus());
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  // Block forever; the signal handlers above end the process.
  await new Promise(() => {});
}

function killTree(pid) {
  return new Promise((resolve) => {
    if (!pid) return resolve(false);
    if (isWin) {
      const child = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
      child.on("exit", () => resolve(true));
      child.on("error", () => resolve(false));
      return;
    }
    try {
      process.kill(-pid, "SIGTERM");
      setTimeout(() => {
        try {
          process.kill(-pid, "SIGKILL");
        } catch {
          // already gone
        }
      }, 3000);
      resolve(true);
    } catch {
      try {
        process.kill(pid, "SIGTERM");
        resolve(true);
      } catch {
        resolve(false);
      }
    }
  });
}

async function stop(target) {
  ensureDirs();
  const resolved = resolveTargets(target);
  if (!resolved) {
    console.error(`Unknown target: ${target}`);
    process.exit(2);
  }

  console.log(`\nAPOS launcher - stopping ${resolved.processes.length} process(es)\n`);
  for (const id of resolved.processes) {
    const info = readPid(id);
    if (!info || !info.pid || !isAlive(info.pid)) {
      removePid(id);
      console.log(`  = ${id.padEnd(16)} not running`);
      continue;
    }
    await killTree(info.pid);
    removePid(id);
    console.log(`  - ${id.padEnd(16)} stopped (pid ${info.pid})`);
  }

  const remaining = processes.some((proc) => {
    const info = readPid(proc.id);
    return Boolean(info?.pid && isAlive(info.pid));
  });
  if (target === "all" || !remaining) {
    await stopMonitor();
    if (anyLauncherRunning()) {
      console.log("  - launcher monitor stopped");
    }
  }

  writeStatus(await collectStatus());
  console.log("");
}

function printStatusTable(status) {
  const rows = status.processes.map((record) => ({
    id: record.id,
    state: record.state,
    health: record.health,
    port: record.port ?? "-",
    pid: record.pid ?? "-",
    url: record.url ?? "-",
  }));

  const widths = {
    id: Math.max(8, ...rows.map((row) => String(row.id).length)),
    state: Math.max(6, ...rows.map((row) => String(row.state).length)),
    health: Math.max(6, ...rows.map((row) => String(row.health).length)),
    port: 5,
    pid: Math.max(3, ...rows.map((row) => String(row.pid).length)),
  };

  const line = (cells) =>
    `  ${String(cells[0]).padEnd(widths.id)}  ${String(cells[1]).padEnd(widths.state)}  ` +
    `${String(cells[2]).padEnd(widths.health)}  ${String(cells[3]).padEnd(widths.port)}  ` +
    `${String(cells[4]).padEnd(widths.pid)}  ${cells[5]}`;

  console.log(line(["PROCESS", "STATE", "HEALTH", "PORT", "PID", "URL"]));
  console.log(
    "  " +
      "-".repeat(
        widths.id + widths.state + widths.health + widths.port + widths.pid + 20,
      ),
  );
  for (const row of rows) {
    console.log(line([row.id, row.state, row.health, row.port, row.pid, row.url]));
  }
}

async function status() {
  ensureDirs();
  const current = await collectStatus();
  writeStatus(current);
  console.log(`\nAPOS development environment - ${new Date().toLocaleString()}\n`);
  printStatusTable(current);

  const blocked = current.processes.filter((record) => record.state === "error");
  if (blocked.length) {
    console.log("\n  Attention:");
    for (const record of blocked) {
      console.log(`    ${record.id}: ${record.note ?? "error"}`);
    }
  }
  console.log("");
}

function logs(id) {
  ensureDirs();
  if (!id) {
    console.log("\nLog files:");
    for (const proc of processes) {
      const file = logFile(proc.id);
      console.log(
        `  ${proc.id.padEnd(16)} ${existsSync(file) ? path.relative(ROOT, file) : "(no log yet)"}`,
      );
    }
    console.log("");
    return;
  }
  const proc = processById.get(id);
  if (!proc) {
    console.error(`Unknown process: ${id}`);
    process.exit(2);
  }
  const file = logFile(id);
  if (!existsSync(file)) {
    console.log(`No log for ${id} yet.`);
    return;
  }
  const content = readFileSync(file, "utf8").split(/\r?\n/);
  console.log(`\n${path.relative(ROOT, file)} (last 80 lines)\n`);
  console.log(content.slice(-80).join("\n"));
  console.log("");
}

async function main() {
  const args = process.argv.slice(2);
  const detach = args.includes("--detach");
  const positional = args.filter((arg) => arg !== "--detach");
  const [command = "status", target = "all"] = positional;
  switch (command) {
    case "start":
      await start(target, { detach });
      break;
    case "stop":
      await stop(target);
      break;
    case "restart":
      await stop(target);
      await start(target, { detach });
      break;
    case "monitor":
      await monitorLoop();
      break;
    case "status":
      await status();
      break;
    case "logs":
      logs(positional[1]);
      break;
    case "list":
      console.log("\nProjects:");
      for (const project of projects) {
        console.log(
          `  ${project.id.padEnd(14)} ${String(project.url ?? "").padEnd(26)} ${project.processes.join(", ")}`,
        );
      }
      console.log("");
      break;
    default:
      console.log(
        "usage: launcher.mjs <start|stop|restart|status|logs|list> [target] [--detach]",
      );
      process.exit(2);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
