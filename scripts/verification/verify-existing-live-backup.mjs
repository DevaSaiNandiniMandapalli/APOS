#!/usr/bin/env node
/**
 * Read-only verification of the authoritative existing-live APOS backup.
 * Checks every artifact checksum in meta/backup-manifest.json, the published
 * SOURCE-SHA256SUMS file, and required/forbidden archive entries.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BACKUP = path.join(ROOT, "backups", "existing-live-apos", "20261123T073821Z");
const MANIFEST = path.join(BACKUP, "meta", "backup-manifest.json");

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const failures = [];
const checks = [];

function check(name, ok, detail = "") {
  checks.push({ name, ok, detail });
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
}

check("manifest exists", existsSync(MANIFEST), MANIFEST);
if (!existsSync(MANIFEST)) {
  console.error(failures.join("\n"));
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
const groups = ["public", "source", "meta"];
let checked = 0;

for (const group of groups) {
  for (const item of manifest.artifacts[group] ?? []) {
    const file = path.join(BACKUP, item.backupFilename);
    const present = existsSync(file);
    check(`${group} artifact present: ${item.backupFilename}`, present);
    if (!present) continue;
    const actual = sha256(file);
    check(`${group} checksum: ${item.backupFilename}`, actual === item.sha256, actual);
    checked += 1;
  }
}

const sumsFile = path.join(BACKUP, "source", "SOURCE-SHA256SUMS");
check("SOURCE-SHA256SUMS exists", existsSync(sumsFile));
if (existsSync(sumsFile)) {
  for (const line of readFileSync(sumsFile, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    check(`SOURCE-SHA256SUMS line: ${line}`, Boolean(match));
    if (!match) continue;
    const file = path.join(BACKUP, "source", match[2]);
    check(`source sums file present: ${match[2]}`, existsSync(file));
    if (existsSync(file)) check(`source sums checksum: ${match[2]}`, sha256(file) === match[1].toLowerCase());
  }
}

const exactArchive = path.join(
  BACKUP,
  "source",
  "APOS-live-source-1c42d965-20261123T073821Z.tar.gz",
);
check("exact live-source archive exists", existsSync(exactArchive));
if (existsSync(exactArchive)) {
  const listing = execFileSync("tar", ["-tzf", exactArchive], { encoding: "utf8" });
  const entries = listing
    .split(/\r?\n/)
    .map((line) => line.replace(/^\.\//, "").trim())
    .filter(Boolean);
  const entrySet = new Set(entries);
  check("archive contains package.json", entrySet.has("package.json"));
  check("archive contains worker/index.ts", entrySet.has("worker/index.ts"));
  check("archive contains out/llms.txt", entrySet.has("out/llms.txt"));
  check("archive contains .env.example", entrySet.has(".env.example"));
  check("archive contains no .env secret", !entrySet.has(".env"));
  check("archive contains no .dev.vars", !entrySet.has(".dev.vars"));
  check(
    "archive contains no private key",
    !entries.some((entry) => /\.(pem|key|pfx|p12)$/i.test(entry)),
  );
}

const llms = path.join(BACKUP, "public", "llms.txt");
check("public llms.txt exists", existsSync(llms));
if (existsSync(llms)) {
  check(
    "public llms.txt hash",
    sha256(llms) === "efc6082bf5ea92bd060ef43fc5a3f7218489a77d0ff2437c68456987b168e2e5",
    sha256(llms),
  );
}

const robots = path.join(BACKUP, "public", "robots.txt");
check("public robots.txt exists", existsSync(robots));
if (existsSync(robots)) {
  check(
    "public robots.txt hash",
    sha256(robots) === "174f48529238b9210dc86e4817d732e4fb98204a914526b202a057d3539dbe2c",
    sha256(robots),
  );
}

const summary = {
  backupId: manifest.backupId,
  checkedArtifacts: checked,
  checks: checks.length,
  failures: failures.length,
  status: failures.length === 0 ? "PASS" : "FAIL",
  checkedAt: new Date().toISOString(),
};
console.log(JSON.stringify(summary, null, 2));
if (failures.length > 0) {
  console.error("\nFailures:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
