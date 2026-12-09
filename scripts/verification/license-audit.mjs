#!/usr/bin/env node
/**
 * Offline dependency licence audit for a Node project.
 *
 * Walks node_modules and reads each package's declared `license` field. It does
 * not download anything and does not modify the project.
 *
 * Usage:
 *   node scripts/verification/license-audit.mjs <projectDir> [--json out.json]
 */

import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const PERMISSIVE = [
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
  "Unlicense",
  "CC0-1.0",
  "BlueOak-1.0.0",
  "Python-2.0",
  "WTFPL",
  "Zlib",
];

const WEAK_COPYLEFT = ["MPL-2.0", "LGPL-2.1", "LGPL-3.0", "EPL-2.0", "CDDL-1.0"];
const STRONG_COPYLEFT = ["GPL-2.0", "GPL-3.0", "AGPL-3.0"];

function classify(license) {
  if (!license) return "unknown";
  const value = String(license).toUpperCase();
  if (value.includes("AGPL")) return "strong-copyleft";
  if (value.includes("LGPL")) return "weak-copyleft";
  if (value.includes("GPL")) return "strong-copyleft";
  if (value.includes("CC-BY")) return "attribution-required";
  if (WEAK_COPYLEFT.some((l) => value.includes(l.toUpperCase())))
    return "weak-copyleft";
  if (PERMISSIVE.some((l) => value.includes(l.toUpperCase()))) return "permissive";
  if (value.includes("UNLICENSED") || value.includes("PROPRIETARY"))
    return "proprietary";
  return "unknown";
}

async function collectPackageJsonDirs(root) {
  const results = [];
  const queue = [root];
  const seen = new Set();

  while (queue.length) {
    const dir = queue.shift();
    if (seen.has(dir)) continue;
    seen.add(dir);
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      if (entry.name.startsWith("@")) {
        queue.push(full);
        continue;
      }
      const pkgFile = path.join(full, "package.json");
      if (existsSync(pkgFile)) {
        results.push(full);
        const nested = path.join(full, "node_modules");
        if (existsSync(nested)) queue.push(nested);
      }
    }
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const projectDir = args.find((a) => !a.startsWith("--"));
  const jsonIndex = args.indexOf("--json");
  const jsonOut = jsonIndex >= 0 ? args[jsonIndex + 1] : null;

  if (!projectDir) {
    console.error("usage: license-audit.mjs <projectDir> [--json out.json]");
    process.exit(2);
  }

  const modulesDir = path.join(projectDir, "node_modules");
  if (!existsSync(modulesDir)) {
    console.error(`no node_modules in ${projectDir}`);
    process.exit(1);
  }

  const dirs = await collectPackageJsonDirs(modulesDir);
  const packages = [];
  for (const dir of dirs) {
    try {
      const raw = await readFile(path.join(dir, "package.json"), "utf8");
      const pkg = JSON.parse(raw);
      const license =
        typeof pkg.license === "string"
          ? pkg.license
          : pkg.license?.type ??
            (Array.isArray(pkg.licenses)
              ? pkg.licenses.map((l) => l.type).join(" OR ")
              : null);
      packages.push({
        name: pkg.name,
        version: pkg.version,
        license: license ?? null,
        classification: classify(license),
        repository:
          typeof pkg.repository === "string"
            ? pkg.repository
            : pkg.repository?.url ?? null,
      });
    } catch {
      // ignore malformed package.json
    }
  }

  packages.sort((a, b) => a.name.localeCompare(b.name));
  const counts = packages.reduce((acc, pkg) => {
    acc[pkg.classification] = (acc[pkg.classification] ?? 0) + 1;
    return acc;
  }, {});

  const flagged = packages.filter(
    (pkg) => pkg.classification !== "permissive",
  );

  const report = {
    project: path.basename(path.resolve(projectDir)),
    generatedAt: new Date().toISOString(),
    totalPackages: packages.length,
    counts,
    flagged,
    packages,
  };

  console.log(`\n${report.project}: ${packages.length} packages`);
  for (const [key, value] of Object.entries(counts)) {
    console.log(`  ${key}: ${value}`);
  }
  if (flagged.length) {
    console.log("  flagged:");
    for (const pkg of flagged) {
      console.log(
        `    - ${pkg.name}@${pkg.version} :: ${pkg.license ?? "NO LICENSE"} (${pkg.classification})`,
      );
    }
  }

  if (jsonOut) {
    await mkdir(path.dirname(jsonOut), { recursive: true });
    await writeFile(jsonOut, JSON.stringify(report, null, 2), "utf8");
    console.log(`  wrote ${jsonOut}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
