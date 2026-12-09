#!/usr/bin/env node
/**
 * APOS local setup doctor.
 *
 * This script only inspects the machine and the cloned projects. It does not
 * install or upgrade anything, so it is safe to run at any time. The exact
 * install commands live in docs/LOCAL_SETUP_GUIDE.md.
 *
 * Usage: npm run setup
 */

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
let failures = 0;

function run(command, args = []) {
  try {
    return execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15_000,
    }).trim();
  } catch {
    return null;
  }
}

function line(label, value, required = true) {
  const ok = Boolean(value);
  if (!ok && required) failures += 1;
  const mark = ok ? "OK  " : required ? "MISS" : "N/A ";
  console.log(`  [${mark}] ${label.padEnd(26)} ${value || "not found"}`);
}

console.log("\nAPOS setup doctor\n");

console.log("Core tools");
const npmCli = path.join(
  path.dirname(process.execPath),
  "node_modules",
  "npm",
  "bin",
  "npm-cli.js",
);
const node = run("node", ["--version"]);
const npm = existsSync(npmCli)
  ? run(process.execPath, [npmCli, "--version"])
  : run("npm", ["--version"]);
const python = run("python", ["--version"]);
const git = run("git", ["--version"]);
line("Node.js >= 20", node);
line("npm", npm);
line("Python >= 3.10", python);
line("Git", git);

const nodeMajor = Number((node ?? "").replace(/^v/, "").split(".")[0]);
if (nodeMajor && nodeMajor < 20) {
  console.log("  [FAIL] Node.js 20 or newer is required.");
  failures += 1;
}

console.log("\nOptional processing engines");
const portableGo = path.join(ROOT, "tools", "go", "bin", process.platform === "win32" ? "go.exe" : "go");
line("Rust / Cargo", run("cargo", ["--version"]), false);
line(
  "Go",
  run("go", ["version"]) ??
    (existsSync(portableGo) ? `${run(portableGo, ["version"])} (portable tools/go)` : null),
  false,
);
line("LibreOffice", run("soffice", ["--version"]), false);
line("Tesseract", run("tesseract", ["--version"]), false);
line("Ghostscript", run("gswin64c", ["--version"]), false);

console.log("\nAPOS workspace");
line("apps/apos-web", existsSync(path.join(ROOT, "apps", "apos-web", "package.json")));
line("apps/apos-web/node_modules", existsSync(path.join(ROOT, "apps", "apos-web", "node_modules")) || existsSync(path.join(ROOT, "node_modules")), false);
line("apps/apos-api/.venv", existsSync(path.join(ROOT, "apps", "apos-api", ".venv")));
line("scripts/development/launcher.mjs", existsSync(path.join(ROOT, "scripts", "development", "launcher.mjs")));

console.log("\nAcquired repositories");
const projects = [
  ["offpdf", "node_modules"],
  ["s-pdf", "node_modules"],
  ["pdf-master", ".venv"],
  ["parchment", null],
  ["pdf-toolkit", "bin/pdf-toolkit.exe"],
];
for (const [id, install] of projects) {
  const dir = path.join(ROOT, "acquisitions", id);
  const cloned = existsSync(dir);
  const installed = install ? existsSync(path.join(dir, install)) : true;
  const license = cloned
    ? readdirSync(dir).some((name) => /^LICENSE/i.test(name))
    : false;
  console.log(
    `  ${cloned ? "OK  " : "MISS"} ${id.padEnd(14)} clone=${cloned} install=${install ? installed : "n/a"} license=${license}`,
  );
  if (!cloned) failures += 1;
}

console.log("\nNext steps");
console.log("  1. npm install");
console.log("  2. python -m venv apps/apos-api/.venv && apps/apos-api/.venv/Scripts/pip install -r apps/apos-api/requirements.txt");
console.log("  3. npm run dev:all");
console.log("  4. npm run status");
console.log("  5. npm run verify");
console.log("\nSee docs/LOCAL_SETUP_GUIDE.md for per-project commands and known blockers.\n");

process.exit(failures > 0 ? 1 : 0);
