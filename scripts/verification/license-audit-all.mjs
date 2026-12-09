#!/usr/bin/env node
/**
 * Regenerate all acquisition licence reports into docs/licenses/.
 *
 * Node projects are audited with license-audit.mjs; PDF Master's installed
 * Python environment uses python_license_audit.py. Go and Parchment audit notes
 * are maintained as markdown because they have no lockfile/package manager.
 *
 * Usage: npm run audit:licenses
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const DOCS = path.join(ROOT, "docs", "licenses");
const NODE_AUDIT = path.join(ROOT, "scripts", "verification", "license-audit.mjs");
const PY_AUDIT = path.join(ROOT, "scripts", "verification", "python_license_audit.py");

mkdirSync(DOCS, { recursive: true });

function run(label, command, args) {
  process.stdout.write(`\n=== ${label} ===\n`);
  try {
    execFileSync(command, args, { cwd: ROOT, stdio: "inherit" });
    return true;
  } catch (error) {
    console.error(`${label} failed: ${error.message}`);
    return false;
  }
}

let ok = true;
ok = run("OffPDF (npm)", process.execPath, [
  NODE_AUDIT,
  path.join(ROOT, "acquisitions", "offpdf"),
  "--json",
  path.join(DOCS, "offpdf-node.json"),
]) && ok;

ok = run("S-PDF (npm)", process.execPath, [
  NODE_AUDIT,
  path.join(ROOT, "acquisitions", "s-pdf"),
  "--json",
  path.join(DOCS, "s-pdf-node.json"),
]) && ok;

const pdfMasterPython = path.join(
  ROOT,
  "acquisitions",
  "pdf-master",
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
if (existsSync(pdfMasterPython)) {
  ok = run("PDF Master (pip)", pdfMasterPython, [
    PY_AUDIT,
    "--json",
    path.join(DOCS, "pdf-master-python.json"),
  ]) && ok;
} else {
  console.error("PDF Master venv not found; run `npm run setup` for instructions.");
  ok = false;
}

console.log("\nLicence reports are in docs/licenses/.");
console.log("Parchment, PDF Toolkit and OffPDF Rust notes are maintained in markdown.");
process.exit(ok ? 0 : 1);
