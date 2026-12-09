#!/usr/bin/env node
/**
 * Generate the combined tool matrix from the single source of truth:
 * apps/apos-web/src/lib/inventory.ts.
 *
 * Usage: node scripts/verification/generate-tool-matrix.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const SOURCE = path.join(ROOT, "apps", "apos-web", "src", "lib", "inventory.ts");
const OUT_MD = path.join(ROOT, "docs", "repository-inventory", "tool-matrix.md");
const OUT_JSON = path.join(ROOT, ".apos", "tool-matrix.json");

const source = readFileSync(SOURCE, "utf8");
const blocks = source.split(/projectId: "/).slice(1);
const projects = [];

for (const block of blocks) {
  const projectId = block.slice(0, block.indexOf('"'));
  const projectName = block.match(/projectName: "([^"]+)"/)?.[1] ?? projectId;
  const tools = [];
  const pattern =
    /\{ name: "([^"]+)", source: "([^"]+)", engine: "([^"]+)", input: "([^"]+)", output: "([^"]+)", mode: "([^"]+)", status: "([^"]+)"(?:, note: "([^"]*)")? \}/g;
  let match;
  while ((match = pattern.exec(block))) {
    tools.push({
      name: match[1],
      source: match[2],
      engine: match[3],
      input: match[4],
      output: match[5],
      mode: match[6],
      status: match[7],
      note: match[8] ?? "",
    });
  }
  projects.push({ projectId, projectName, tools });
}

const all = projects.flatMap((project) =>
  project.tools.map((tool) => ({ project: project.projectName, ...tool })),
);

const counts = {
  verified: all.filter((tool) => tool.status === "verified").length,
  runsUnverified: all.filter((tool) => tool.status === "runs-unverified").length,
  blocked: all.filter((tool) => tool.status === "blocked").length,
  needsBinary: all.filter((tool) => tool.status === "needs-binary").length,
};

const statusLabel = {
  verified: "Verified",
  "runs-unverified": "Runs, unverified",
  blocked: "Blocked",
  "needs-binary": "Needs binary",
};

const lines = [
  "# Acquired tool comparison matrix",
  "",
  `Generated from \`apps/apos-web/src/lib/inventory.ts\` on ${new Date().toISOString().slice(0, 10)}.`,
  "",
  "**Status key**",
  "",
  "- **Verified** - the operation was executed locally against generated fixtures and produced the expected output.",
  "- **Runs, unverified** - the implementation is present and the app starts, but this operation was not exercised in Phase 1.",
  "- **Needs binary** - the code path is present but a required native engine (LibreOffice, Ghostscript, Tesseract) is missing.",
  "- **Blocked** - the operation cannot run in this environment at all (for example OffPDF needs a Rust/Tauri build).",
  "",
  "Do not read an interface as proof of functionality. Only **Verified** has test evidence.",
  "",
  "## Summary",
  "",
  "| Project | Observed tools | Verified | Runs, unverified | Needs binary | Blocked |",
  "| --- | ---: | ---: | ---: | ---: | ---: |",
  ...projects.map((project) => {
    const by = (status) => project.tools.filter((tool) => tool.status === status).length;
    return `| ${project.projectName} | ${project.tools.length} | ${by("verified")} | ${by("runs-unverified")} | ${by("needs-binary")} | ${by("blocked")} |`;
  }),
  `| **Total** | **${all.length}** | **${counts.verified}** | **${counts.runsUnverified}** | **${counts.needsBinary}** | **${counts.blocked}** |`,
  "",
  "## Matrix",
  "",
  "| Project | Tool | Source | Engine | In → Out | Mode | Status | Note |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...all.map(
    (tool) =>
      `| ${tool.project} | ${tool.name} | \`${tool.source}\` | ${tool.engine} | ${tool.input} → ${tool.output} | ${tool.mode} | ${statusLabel[tool.status] ?? tool.status} | ${tool.note || "—"} |`,
  ),
  "",
  "## Evidence",
  "",
  "- API/engine results: [`docs/verification/pdf-smoke-results.json`](../../docs/verification/pdf-smoke-results.json)",
  "- Parchment browser results: [`docs/verification/parchment-browser-results.json`](../../docs/verification/parchment-browser-results.json)",
  "- Environment checks: [`docs/verification/verify-results.json`](../../docs/verification/verify-results.json)",
  "",
  "Per-project inventories live in `docs/repository-inventory/`.",
  "",
];

mkdirSync(path.dirname(OUT_MD), { recursive: true });
writeFileSync(OUT_MD, lines.join("\n"), "utf8");
writeFileSync(OUT_JSON, JSON.stringify({ generatedAt: new Date().toISOString(), counts, projects }, null, 2), "utf8");

console.log(`wrote ${path.relative(ROOT, OUT_MD)}`);
console.log(`wrote ${path.relative(ROOT, OUT_JSON)}`);
console.log(`${all.length} tools: ${counts.verified} verified, ${counts.runsUnverified} unverified, ${counts.needsBinary} need binaries, ${counts.blocked} blocked.`);
