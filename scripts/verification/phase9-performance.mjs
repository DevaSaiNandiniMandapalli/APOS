#!/usr/bin/env node
/**
 * Phase 9 performance and stress measurements.
 *
 * Runs real product operations through the local browser UI (and the local API
 * for concurrency) against bounded Phase 9 fixtures. Every scenario records
 * wall-clock duration, input/output sizes, browser JS heap usage, and output
 * validity. It does not raise APOS product limits.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const webRequire = createRequire(path.join(process.cwd(), "apps", "apos-web", "package.json"));
const { unzipSync } = webRequire("fflate");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase9", "performance");
const REPORT = path.join(ROOT, "docs", "verification", "phase9-performance.json");
const BASE = "http://127.0.0.1:5173";
const API = "http://127.0.0.1:8000";
const TEMP = process.env.TEMP || process.env.TMP || "";
mkdirSync(OUT, { recursive: true });

const results = [];
const sourceHashes = new Map();
let browser;

function fixture(name) {
  return path.join(FIXTURES, name);
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function bytesOf(file) {
  return statSync(file).size;
}

function listAposOutputDirs() {
  if (!TEMP || !existsSync(TEMP)) return [];
  return readdirSync(TEMP, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        (entry.name.startsWith("apos-conv-out-") || entry.name.startsWith("apos-sec-out-")),
    )
    .map((entry) => entry.name);
}

function apiMemoryMb() {
  try {
    const pid = execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        "(Get-NetTCPConnection -LocalPort 8000 -State Listen | Select-Object -First 1).OwningProcess",
      ],
      { encoding: "utf8" },
    ).trim();
    if (!pid) return null;
    const workingSet = execFileSync(
      "powershell",
      ["-NoProfile", "-Command", `(Get-Process -Id ${pid} -ErrorAction Stop).WorkingSet64`],
      { encoding: "utf8" },
    ).trim();
    const value = Number(workingSet);
    return Number.isFinite(value) ? Math.round((value / (1024 * 1024)) * 10) / 10 : null;
  } catch {
    return null;
  }
}

function record(entry) {
  results.push(entry);
  const status = entry.status.toUpperCase();
  console.log(
    `[${status}] ${entry.id}: ${entry.durationMs ?? "-"} ms, ` +
      `${entry.inputBytes ?? 0} -> ${entry.outputBytes ?? 0} bytes` +
      (entry.error ? ` (${entry.error})` : ""),
  );
}

async function instrument(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const state = { peakHeap: 0, sampling: false, timer: null };
  const readMetrics = async () => {
    const { metrics } = await session.send("Performance.getMetrics");
    const heap = metrics.find((metric) => metric.name === "JSHeapUsedSize")?.value ?? 0;
    state.peakHeap = Math.max(state.peakHeap, heap);
  };
  await readMetrics();
  state.timer = setInterval(() => {
    if (state.sampling) return;
    state.sampling = true;
    readMetrics()
      .catch(() => undefined)
      .finally(() => {
        state.sampling = false;
      });
  }, 250);
  return {
    async stop() {
      clearInterval(state.timer);
      await readMetrics().catch(() => undefined);
      return {
        peakHeapMb: Math.round((state.peakHeap / (1024 * 1024)) * 10) / 10,
      };
    },
  };
}

async function downloadFile(page, locator, destination) {
  const promise = page.waitForEvent("download", { timeout: 300_000 });
  await locator.click();
  const download = await promise;
  await download.saveAs(destination);
  return statSync(destination).size;
}

async function downloadLink(page, destination, name = "Download file") {
  return downloadFile(page, page.getByRole("link", { name, exact: true }), destination);
}

async function downloadButton(page, destination, name = "Download ZIP") {
  return downloadFile(page, page.getByRole("button", { name, exact: true }), destination);
}

async function browserScenario({
  id,
  tool,
  files,
  prepare,
  button,
  ready,
  download,
  downloadName,
  validate,
  inputBytes: providedInputBytes,
  timeout = 300_000,
}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const started = performance.now();
  const inputBytes = providedInputBytes ??
    (Array.isArray(files)
      ? files.reduce((sum, file) => sum + bytesOf(file), 0)
      : files
        ? bytesOf(files)
        : 0);
  const beforeDirs = listAposOutputDirs().length;
  let memory = { peakHeapMb: null };
  let destination = null;
  try {
    await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
    if (files) {
      const inputs = page.locator('input[type="file"]');
      if (Array.isArray(files)) {
        await inputs.first().setInputFiles(files);
      } else {
        await inputs.first().setInputFiles(files);
      }
    }
    if (prepare) await prepare(page);
    const meter = await instrument(page);
    await page.getByRole("button", { name: button, exact: true }).click();
    if (ready instanceof RegExp) {
      await page.getByText(ready).waitFor({ timeout });
    } else {
      await page.getByText(ready, { exact: true }).waitFor({ timeout });
    }
    memory = await meter.stop();
    let outputBytes = 0;
    if (download === "zip") {
      destination = path.join(OUT, downloadName);
      outputBytes = await downloadButton(page, destination);
    } else if (download !== false) {
      destination = path.join(OUT, downloadName);
      outputBytes = await downloadLink(page, destination);
    }
    const durationMs = Math.round(performance.now() - started);
    let validation = null;
    if (validate) validation = await validate(destination);
    const afterDirs = listAposOutputDirs().length;
    record({
      id,
      mode: "browser-local",
      status: errors.length === 0 && validation?.ok !== false ? "pass" : "fail",
      inputBytes,
      outputBytes,
      durationMs,
      peakHeapMb: memory.peakHeapMb,
      tempOutputDirsBefore: beforeDirs,
      tempOutputDirsAfter: afterDirs,
      validation,
      pageErrors: errors,
    });
  } catch (error) {
    memory = await Promise.resolve(memory).catch(() => memory);
    record({
      id,
      mode: "browser-local",
      status: "fail",
      inputBytes,
      outputBytes: destination && existsSync(destination) ? statSync(destination).size : 0,
      durationMs: Math.round(performance.now() - started),
      peakHeapMb: memory.peakHeapMb,
      tempOutputDirsBefore: beforeDirs,
      tempOutputDirsAfter: listAposOutputDirs().length,
      error: error instanceof Error ? error.message : String(error),
      pageErrors: errors,
    });
  } finally {
    await context.close();
  }
}

async function concurrentApiScenario() {
  const source = fixture("phase7-sample.docx");
  const concurrency = 6;
  const beforeMemory = apiMemoryMb();
  const beforeDirs = listAposOutputDirs().length;
  const started = performance.now();
  const details = [];
  const healthLatencies = [];
  let healthRunning = true;
  const healthLoop = (async () => {
    while (healthRunning) {
      const healthStart = performance.now();
      try {
        const response = await fetch(`${API}/api/health`, { signal: AbortSignal.timeout(5_000) });
        healthLatencies.push({
          ms: Math.round(performance.now() - healthStart),
          status: response.status,
        });
      } catch (error) {
        healthLatencies.push({
          ms: Math.round(performance.now() - healthStart),
          status: 0,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  })();

  await Promise.all(
    Array.from({ length: concurrency }, async (_, index) => {
      const requestStart = performance.now();
      try {
        const form = new FormData();
        form.append("file", new Blob([readFileSync(source)]), path.basename(source));
        form.append("options", JSON.stringify({ include_images: true, include_tables: true }));
        const response = await fetch(`${API}/api/convert/word-to-pdf`, {
          method: "POST",
          body: form,
          signal: AbortSignal.timeout(150_000),
        });
        const payload = await response.json().catch(() => null);
        let outputBytes = 0;
        let outputValid = false;
        if (response.ok && payload?.downloadUrl) {
          const download = await fetch(`${API}${payload.downloadUrl}`, {
            signal: AbortSignal.timeout(30_000),
          });
          const bytes = Buffer.from(await download.arrayBuffer());
          outputBytes = bytes.length;
          outputValid = bytes.subarray(0, 5).toString() === "%PDF-";
        }
        details.push({
          request: index + 1,
          status: response.status,
          durationMs: Math.round(performance.now() - requestStart),
          outputBytes,
          outputValid,
          code: payload?.detail?.code ?? null,
        });
      } catch (error) {
        details.push({
          request: index + 1,
          status: 0,
          durationMs: Math.round(performance.now() - requestStart),
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );
  healthRunning = false;
  await healthLoop;
  const aborted = healthLatencies.filter((item) => item.status !== 200);
  const afterMemory = apiMemoryMb();
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  const allSucceeded = details.every(
    (item) => item.status === 200 && item.outputValid === true,
  );
  record({
    id: "concurrent-api-word-to-pdf-6",
    mode: "local-service",
    status: allSucceeded && aborted.length === 0 ? "pass" : "fail",
    inputBytes: bytesOf(source) * concurrency,
    outputBytes: details.reduce((sum, item) => sum + (item.outputBytes ?? 0), 0),
    durationMs: Math.round(performance.now() - started),
    concurrency,
    details,
    healthLatencies,
    apiMemoryMbBefore: beforeMemory,
    apiMemoryMbAfter: afterMemory,
    tempOutputDirsBefore: beforeDirs,
    tempOutputDirsAfter: listAposOutputDirs().length,
  });
}

async function main() {
  const usedFixtures = [
    fixture("phase9-compare-100-a.pdf"),
    fixture("phase9-compare-100-b.pdf"),
    fixture("phase9-json-300.pdf"),
    fixture("phase9-ocr-25.pdf"),
    fixture("phase9-large.docx"),
    fixture("phase9-large.xlsx"),
    fixture("phase9-large.pptx"),
    fixture("phase7-sample.docx"),
    ...Array.from({ length: 20 }, (_, index) =>
      fixture(`phase9-batch-${String(index + 1).padStart(2, "0")}.png`),
    ),
  ];
  for (const file of usedFixtures) sourceHashes.set(file, sha256(file));

  browser = await chromium.launch({ channel: "msedge", headless: true });

  const batchFiles = usedFixtures.slice(-20);
  await browserScenario({
    id: "batch-convert-20-images",
    tool: "batch-convert",
    files: batchFiles,
    prepare: async (page) => {
      await page.getByText("20 file(s)", { exact: false }).waitFor({ timeout: 60_000 });
    },
    button: "Convert batch",
    ready: /20 converted PDFs ready/,
    download: "zip",
    downloadName: "batch-20.zip",
    validate: async (file) => {
      const entries = Object.keys(unzipSync(new Uint8Array(readFileSync(file))));
      return {
        ok: entries.length === 20 && entries.every((name) => name.toLowerCase().endsWith(".pdf")),
        zipEntries: entries.length,
        sample: entries.slice(0, 3),
      };
    },
  });

  await browserScenario({
    id: "compare-100-page",
    tool: "verify-compare",
    files: null,
    prepare: async (page) => {
      await page
        .locator('input[aria-label^="Choose PDF A"]')
        .setInputFiles(fixture("phase9-compare-100-a.pdf"));
      await page
        .locator('input[aria-label^="Choose PDF B"]')
        .setInputFiles(fixture("phase9-compare-100-b.pdf"));
      await page.getByText("phase9-compare-100-a.pdf", { exact: true }).waitFor({
        timeout: 60_000,
      });
      await page.getByText("phase9-compare-100-b.pdf", { exact: true }).waitFor({
        timeout: 60_000,
      });
    },
    inputBytes:
      bytesOf(fixture("phase9-compare-100-a.pdf")) +
      bytesOf(fixture("phase9-compare-100-b.pdf")),
    button: "Compare PDFs",
    ready: "Comparison report is ready",
    downloadName: "compare-100-report.pdf",
    timeout: 600_000,
    validate: async (file) => ({
      ok: statSync(file).size > 1_000 && readFileSync(file).subarray(0, 5).toString() === "%PDF-",
      bytes: statSync(file).size,
      pdfHeader: true,
    }),
  });

  await browserScenario({
    id: "pdf-to-json-300-page",
    tool: "pdf-to-json",
    files: fixture("phase9-json-300.pdf"),
    button: "Export JSON",
    ready: "PDF JSON is ready",
    downloadName: "json-300.json",
    timeout: 600_000,
    validate: async (file) => {
      const parsed = JSON.parse(readFileSync(file, "utf8"));
      const pages = Array.isArray(parsed.pages) ? parsed.pages.length : null;
      return {
        ok: pages === 300,
        pages,
        bytes: statSync(file).size,
      };
    },
  });

  await browserScenario({
    id: "ocr-25-page",
    tool: "ocr-pdf",
    files: fixture("phase9-ocr-25.pdf"),
    prepare: async (page) => {
      await page.getByText("25 of 25 selected", { exact: false }).waitFor({ timeout: 120_000 });
    },
    button: "Start OCR",
    ready: "Searchable PDF is ready",
    downloadName: "ocr-25.pdf",
    timeout: 900_000,
    validate: async (file) => ({
      ok: statSync(file).size > 10_000 && readFileSync(file).subarray(0, 5).toString() === "%PDF-",
      bytes: statSync(file).size,
    }),
  });

  await browserScenario({
    id: "word-to-pdf-large-docx",
    tool: "word-to-pdf",
    files: fixture("phase9-large.docx"),
    button: "Render PDF",
    ready: "Word content PDF is ready",
    downloadName: "large-docx.pdf",
    timeout: 300_000,
  });

  await browserScenario({
    id: "excel-to-pdf-large-xlsx",
    tool: "excel-to-pdf",
    files: fixture("phase9-large.xlsx"),
    button: "Render PDF",
    ready: "Workbook PDF is ready",
    downloadName: "large-xlsx.pdf",
    timeout: 300_000,
  });

  await browserScenario({
    id: "powerpoint-to-pdf-large-pptx",
    tool: "powerpoint-to-pdf",
    files: fixture("phase9-large.pptx"),
    button: "Render PDF",
    ready: "Slide PDF is ready",
    downloadName: "large-pptx.pdf",
    timeout: 300_000,
  });

  await concurrentApiScenario();

  let sourceIntegrity = true;
  const integrity = [];
  for (const [file, hash] of sourceHashes) {
    const current = sha256(file);
    const unchanged = current === hash;
    sourceIntegrity &&= unchanged;
    integrity.push({ file: path.basename(file), unchanged, sha256: current });
  }
  record({
    id: "source-fixture-integrity",
    mode: "filesystem",
    status: sourceIntegrity ? "pass" : "fail",
    durationMs: 0,
    fixtures: integrity.length,
    details: integrity,
  });

  const summary = {
    date: new Date().toISOString(),
    environment: {
      platform: process.platform,
      node: process.version,
      browser: "Microsoft Edge (Playwright, headless)",
      cpu: process.env.PROCESSOR_IDENTIFIER ?? null,
      tempRoot: TEMP,
    },
    results,
    totals: {
      scenarios: results.length,
      passed: results.filter((item) => item.status === "pass").length,
      failed: results.filter((item) => item.status === "fail").length,
    },
  };
  writeFileSync(REPORT, JSON.stringify(summary, null, 2));
  console.log(`\n${summary.totals.passed}/${summary.totals.scenarios} scenarios passed`);
  console.log(`Report: ${REPORT}`);
  if (summary.totals.failed > 0) process.exitCode = 1;
}

try {
  await main();
} finally {
  await browser?.close();
}
