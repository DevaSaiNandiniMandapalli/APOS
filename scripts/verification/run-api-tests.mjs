#!/usr/bin/env node
/** Run the local API pytest suite from the repository root. */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const python =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");

const result = spawnSync(python, ["-m", "pytest"], {
  cwd: path.join(ROOT, "apps", "apos-api"),
  stdio: "inherit",
  env: { ...process.env, PYTHONIOENCODING: "utf-8" },
});
process.exit(result.status ?? 1);
