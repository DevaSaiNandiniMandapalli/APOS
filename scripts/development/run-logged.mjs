#!/usr/bin/env node
/**
 * Run one development process with a single merged log file.
 *
 * The Windows launcher starts this wrapper with `Start-Process -WindowStyle
 * Hidden`. The wrapper owns the child, so the child is attached to the
 * wrapper's hidden console rather than the caller's terminal. Killing the
 * wrapper tree (taskkill /T) also stops the child tree.
 *
 * Usage: node run-logged.mjs <spec.json>
 */

import { spawn } from "node:child_process";
import {
  appendFileSync,
  closeSync,
  openSync,
  readFileSync,
  writeSync,
} from "node:fs";

const specPath = process.argv[2];
if (!specPath) {
  console.error("usage: run-logged.mjs <spec.json>");
  process.exit(2);
}

let spec;
try {
  spec = JSON.parse(readFileSync(specPath, "utf8"));
} catch (error) {
  console.error(`could not read spec: ${error.message}`);
  process.exit(2);
}

const {
  id,
  command,
  args = [],
  cwd,
  env = {},
  logFile,
  port = null,
} = spec;

if (!command || !cwd || !logFile) {
  console.error("spec requires command, cwd and logFile");
  process.exit(2);
}

const fd = openSync(logFile, "a");
writeSync(
  fd,
  `\n===== ${new Date().toISOString()} wrapper ${id} starting =====\n` +
    `cwd: ${cwd}\ncommand: ${command} ${args.join(" ")}\n` +
    `wrapper pid: ${process.pid}\n\n`,
);

let child;
try {
  child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env, FORCE_COLOR: "0" },
    stdio: ["ignore", fd, fd],
    windowsHide: true,
  });
} catch (error) {
  writeSync(fd, `spawn failed: ${error?.message ?? error}\n`);
  closeSync(fd);
  process.exit(1);
}

closeSync(fd);

if (child.pid) {
  appendFileSync(
    logFile,
    `child pid: ${child.pid}${port ? ` port: ${port}` : ""}\n\n`,
  );
}

child.on("error", (error) => {
  appendFileSync(logFile, `process error: ${error?.message ?? error}\n`);
});

child.on("exit", (code, signal) => {
  appendFileSync(
    logFile,
    `\n===== ${new Date().toISOString()} child exited code=${code} signal=${signal} =====\n`,
  );
  process.exit(typeof code === "number" ? code : 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    appendFileSync(logFile, `\n===== received ${signal}, stopping child =====\n`);
    try {
      child.kill(signal);
    } catch {
      // already gone
    }
  });
}
