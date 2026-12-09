#!/usr/bin/env node
/** Phase 10 production-stack baseline measurements. */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:8080";
const REPORT = path.join(ROOT, "docs", "verification", "phase10-production-performance.json");
const FIXTURE = path.join(ROOT, ".apos", "fixtures", "phase7-sample.docx");
const COMPOSE = path.join(ROOT, "deploy", "compose", "docker-compose.production.yml");
const ENV_FILE = path.join(ROOT, "deploy", "env", ".env.production");

const results = {};

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1);
  return sorted[index];
}

function compose(args) {
  return execFileSync("docker", ["compose", "-f", COMPOSE, "--env-file", ENV_FILE, ...args], {
    cwd: ROOT,
    encoding: "utf8",
  }).trim();
}

function tempOutputDirs() {
  try {
    return Number(
      compose([
        "exec",
        "-T",
        "api",
        "sh",
        "-c",
        "find /var/lib/apos/tmp -maxdepth 1 -type d -name 'apos-*-out-*' | wc -l",
      ]),
    );
  } catch {
    return null;
  }
}

function containerStats() {
  try {
    const output = execFileSync(
      "docker",
      ["stats", "--no-stream", "--format", "{{.Name}}|{{.MemUsage}}|{{.CPUPerc}}", "apos-api-1", "apos-web-1"],
      { encoding: "utf8" },
    ).trim();
    return output.split(/\r?\n/).filter(Boolean).map((line) => {
      const [name, memory, cpu] = line.split("|");
      return { name, memory, cpu };
    });
  } catch {
    return [];
  }
}

async function frontendTiming() {
  const started = performance.now();
  const response = await fetch(`${BASE}/`);
  const html = await response.text();
  const firstByte = performance.now() - started;
  const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
  let asset = null;
  if (match) {
    const assetStarted = performance.now();
    const assetResponse = await fetch(`${BASE}${match[1]}`);
    const bytes = (await assetResponse.arrayBuffer()).byteLength;
    asset = {
      path: match[1],
      status: assetResponse.status,
      bytes,
      durationMs: Math.round(performance.now() - assetStarted),
    };
  }
  return {
    status: response.status,
    htmlBytes: Buffer.byteLength(html),
    firstByteMs: Math.round(firstByte),
    asset,
  };
}

async function healthLatency(count = 50) {
  const durations = [];
  const statuses = [];
  for (let index = 0; index < count; index += 1) {
    const started = performance.now();
    const response = await fetch(`${BASE}/api/health`);
    statuses.push(response.status);
    durations.push(performance.now() - started);
  }
  return {
    count,
    statuses: [...new Set(statuses)],
    minMs: Math.round(Math.min(...durations)),
    p50Ms: Math.round(percentile(durations, 0.5)),
    p95Ms: Math.round(percentile(durations, 0.95)),
    maxMs: Math.round(Math.max(...durations)),
  };
}

async function convert() {
  const started = performance.now();
  const form = new FormData();
  form.append("file", new Blob([readFileSync(FIXTURE)]), "phase7-sample.docx");
  form.append("options", JSON.stringify({ include_images: true, include_tables: true }));
  const response = await fetch(`${BASE}/api/convert/word-to-pdf`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(150_000),
  });
  const payload = await response.json().catch(() => null);
  let bytes = 0;
  let valid = false;
  if (response.ok && payload?.downloadUrl) {
    const download = await fetch(`${BASE}${payload.downloadUrl}`);
    const buffer = Buffer.from(await download.arrayBuffer());
    bytes = buffer.length;
    valid = buffer.subarray(0, 5).toString() === "%PDF-";
  }
  return {
    status: response.status,
    durationMs: Math.round(performance.now() - started),
    outputBytes: bytes,
    valid,
    code: payload?.detail?.code ?? null,
  };
}

async function main() {
  const tempBefore = tempOutputDirs();
  const memoryBefore = containerStats();
  results.frontend = await frontendTiming();
  results.health = await healthLatency();

  const sequential = [];
  for (let index = 0; index < 3; index += 1) sequential.push(await convert());
  results.sequentialConversions = sequential;

  const concurrentStarted = performance.now();
  results.concurrentConversions = await Promise.all(
    Array.from({ length: 4 }, () => convert()),
  );
  results.concurrentWallMs = Math.round(performance.now() - concurrentStarted);

  const readiness = await fetch(`${BASE}/api/health/ready`).then((response) => response.json());
  results.readiness = readiness;
  results.containerStats = containerStats();
  results.tempOutputDirs = {
    before: tempBefore,
    after: tempOutputDirs(),
  };
  results.memoryBefore = memoryBefore;
  results.summary = {
    frontendFirstByteMs: results.frontend.firstByteMs,
    healthP50Ms: results.health.p50Ms,
    healthP95Ms: results.health.p95Ms,
    sequentialConversionMs: sequential.map((item) => item.durationMs),
    concurrentWallMs: results.concurrentWallMs,
    allConversionsValid:
      sequential.every((item) => item.status === 200 && item.valid) &&
      results.concurrentConversions.every((item) => item.status === 200 && item.valid),
  };
  writeFileSync(REPORT, JSON.stringify({ date: new Date().toISOString(), base: BASE, ...results }, null, 2));
  console.log(JSON.stringify(results.summary, null, 2));
  console.log(`Report: ${REPORT}`);
  if (!results.summary.allConversionsValid) process.exitCode = 1;
}

await main();
