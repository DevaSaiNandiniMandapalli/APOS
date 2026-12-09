#!/usr/bin/env node
/**
 * Offline-cached licence audit for the OffPDF Cargo.lock.
 *
 * Cargo is not installed on this machine. The only reliable way to inspect the
 * 596 locked crates is crates.io's version metadata. This script caches every
 * response locally and marks failures as unknown instead of guessing.
 *
 * Usage: node scripts/analysis/rust-license-audit.mjs [--limit N]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const LOCK = path.join(ROOT, "acquisitions", "offpdf", "src-tauri", "Cargo.lock");
const CACHE = path.join(ROOT, ".apos", "rust-license-cache.json");
const OUT = path.join(ROOT, "docs", "licenses", "offpdf-rust-crates.json");
const MD = path.join(ROOT, "docs", "licenses", "offpdf-rust-crates.md");
const USER_AGENT = "APOS-license-audit/0.1 (local research; no distribution)";

const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;

function parseLock() {
  const text = readFileSync(LOCK, "utf8");
  const blocks = text.split("[[package]]").slice(1);
  const packages = [];
  for (const block of blocks) {
    const name = block.match(/^name = "([^"]+)"/m)?.[1];
    const version = block.match(/^version = "([^"]+)"/m)?.[1];
    const source = block.match(/^source = "([^"]+)"/m)?.[1] ?? null;
    if (name && version) packages.push({ name, version, source });
  }
  return packages;
}

function classify(license) {
  if (!license) return "unknown";
  const v = license.toUpperCase();
  if (v.includes("AGPL")) return "strong-copyleft";
  if (v.includes("LGPL")) return "weak-copyleft";
  if (v.includes("GPL")) return "strong-copyleft";
  if (v.includes("MPL")) return "weak-copyleft";
  if (v.includes("CC-BY")) return "attribution-required";
  if (/UNICODE-3|CDLA-PERMISSIVE/.test(v)) return "permissive";
  if (/MIT|ISC|BSD|APACHE|UNLICENSE|CC0|ZLIB/.test(v)) return "permissive";
  if (/PROPRIETARY|UNLICENSED|COMMERCIAL/.test(v)) return "proprietary";
  return "unknown";
}

const LOCAL_LICENSES = {
  offpdf: "MIT (workspace package)",
  "heif-rs": "Apache-2.0 (vendored; statically links LGPL libheif/libde265 and GPL-capable x265)",
};

async function fetchOne(name, version, attempt = 0) {
  const url = `https://crates.io/api/v1/crates/${encodeURIComponent(name)}/${encodeURIComponent(version)}`;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 429) {
      const wait = 5_000 * (attempt + 1);
      console.log(`429 for ${name}@${version}; waiting ${wait}ms`);
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (attempt < 5) return fetchOne(name, version, attempt + 1);
      return { license: null, error: "HTTP 429" };
    }
    if (!response.ok) {
      return { license: null, error: `HTTP ${response.status}` };
    }
    const data = await response.json();
    return {
      license: data.version?.license ?? null,
      license_file: data.version?.license_file ?? null,
      repository: data.version?.repository ?? null,
      crate_url: `https://crates.io/crates/${name}/${version}`,
    };
  } catch (error) {
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      return fetchOne(name, version, attempt + 1);
    }
    return { license: null, error: error.message };
  }
}

async function main() {
  const packages = parseLock();
  const unique = [];
  const seen = new Set();
  for (const pkg of packages) {
    const key = `${pkg.name}@${pkg.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(pkg);
  }

  const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
  const todo = unique
    .filter((pkg) => pkg.source && !cache[`${pkg.name}@${pkg.version}`])
    .slice(0, Number.isFinite(limit) ? limit : undefined);

  console.log(`Cargo.lock: ${packages.length} entries, ${unique.length} unique, ${todo.length} to fetch`);

  let completed = 0;
  const concurrency = 3;
  let cursor = 0;

  async function worker(workerId) {
    while (cursor < todo.length) {
      const pkg = todo[cursor++];
      const key = `${pkg.name}@${pkg.version}`;
      const result = await fetchOne(pkg.name, pkg.version);
      cache[key] = { ...result, fetchedAt: new Date().toISOString() };
      completed += 1;
      if (completed % 20 === 0 || completed === todo.length) {
        console.log(`[worker ${workerId}] ${completed}/${todo.length}`);
        writeFileSync(CACHE, JSON.stringify(cache, null, 2), "utf8");
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }

  await Promise.all(Array.from({ length: concurrency }, (_, index) => worker(index + 1)));

  const results = unique.map((pkg) => {
    const cached = cache[`${pkg.name}@${pkg.version}`];
    const license = cached?.license ?? LOCAL_LICENSES[pkg.name] ?? null;
    return {
      name: pkg.name,
      version: pkg.version,
      source: pkg.source ?? "workspace/path",
      license,
      license_file: cached?.license_file ?? null,
      classification: classify(license),
      error: cached?.error ?? null,
      repository: cached?.repository ?? null,
    };
  });

  const counts = {};
  for (const item of results) counts[item.classification] = (counts[item.classification] ?? 0) + 1;
  const flagged = results.filter((item) => item.classification !== "permissive");
  const missing = results.filter((item) => !item.license);

  const report = {
    generatedAt: new Date().toISOString(),
    source: "Cargo.lock read directly; licences resolved from crates.io version metadata",
    cargoLockEntries: packages.length,
    uniqueCrates: unique.length,
    counts,
    flagged,
    missing,
    packages: results,
  };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(report, null, 2), "utf8");

  const rows = results
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(
      (item) =>
        `| ${item.name} | ${item.version} | ${item.license ?? "UNKNOWN"} | ${item.classification} |`,
    );
  const md = [
    "# OffPDF — Cargo.lock licence audit",
    "",
    `Generated: ${report.generatedAt}`,
    "",
    "Source: `acquisitions/offpdf/src-tauri/Cargo.lock` (596 entries) plus",
    "crates.io version metadata. Cargo is not installed on this machine, so this",
    "is a metadata audit, not a build-time `cargo license` run.",
    "",
    "## Summary",
    "",
    `- Cargo.lock entries: **${packages.length}**`,
    `- Unique crates: **${unique.length}**`,
    ...Object.entries(counts).map(([key, value]) => `- ${key}: **${value}**`),
    `- Licences not resolved: **${missing.length}**`,
    "",
    "## Flagged crates",
    "",
    "| Crate | Version | Licence | Classification |",
    "| --- | --- | --- | --- |",
    ...flagged.map(
      (item) => `| ${item.name} | ${item.version} | ${item.license ?? "UNKNOWN"} | ${item.classification} |`,
    ),
    "",
    "## Native tools bundled by OffPDF",
    "",
    "- qpdf — Apache-2.0",
    "- Poppler (`pdftoppm`, `pdftotext`) — GPL-2.0-or-later",
    "- Tesseract — Apache-2.0 (check tessdata language data separately)",
    "- LibreOffice — MPL-2.0 / LGPL-3.0 (optional)",
    "- libheif via vendored `heif-rs` — LGPL-3.0 (verify the vendored build)",
    "- PDF.js / standard fonts — Apache-2.0 / OFL / Foxit licences as shipped",
    "",
    "**Poppler is GPL. A distributable APOS build must not bundle Poppler without",
    "GPL compliance (source offer, notices, and compatible distribution terms).**",
    "",
    "## Full table",
    "",
    "| Crate | Version | Licence | Classification |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
    "Raw data: `docs/licenses/offpdf-rust-crates.json`",
    "",
  ].join("\n");
  writeFileSync(MD, md, "utf8");

  console.log(`wrote ${path.relative(ROOT, OUT)}`);
  console.log(`wrote ${path.relative(ROOT, MD)}`);
  console.log(JSON.stringify(counts, null, 2));
  console.log(`missing licences: ${missing.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
