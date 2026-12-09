#!/usr/bin/env node
/** Phase 7 performance measurements for browser and local-service tools. */

import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase7", "performance");
const REPORT = path.join(ROOT, "docs", "verification", "phase7-performance.json");
const API = "http://127.0.0.1:8000";
const BASE = "http://127.0.0.1:5173";
const results = [];
mkdirSync(OUT, { recursive: true });
function fixture(name) {
  return path.join(FIXTURES, name);
}

async function apiOperation({ id, endpoint, file }) {
  const started = performance.now();
  const form = new FormData();
  form.append("file", new Blob([readFileSync(file)]), path.basename(file));
  form.append("options", JSON.stringify({}));
  const response = await fetch(`${API}/api/convert/${endpoint}`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) throw new Error(`${id}: ${response.status} ${await response.text()}`);
  const payload = await response.json();
  const download = await fetch(`${API}${payload.downloadUrl}`);
  const bytes = Buffer.from(await download.arrayBuffer());
  writeFileSync(path.join(OUT, `${id}.pdf`), bytes);
  const durationMs = Math.round(performance.now() - started);
  results.push({
    id,
    mode: "local-service",
    inputBytes: statSync(file).size,
    outputBytes: bytes.length,
    durationMs,
    serverDurationMs: payload.durationMs,
    pages: payload.summary?.pages ?? null,
  });
  console.log(`[local-service] ${id}: ${durationMs} ms`);
}

async function browserOperation({ id, tool, files, options, button, ready, downloadName, outputDownload }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').first().setInputFiles(files);
    if (options) await options(page);
    const started = performance.now();
    await page.getByRole("button", { name: button, exact: true }).click();
    if (typeof ready === "string") await page.getByText(ready, { exact: true }).waitFor({ timeout: 300_000 });
    else await page.getByText(ready).waitFor({ timeout: 300_000 });
    let destination;
    if (outputDownload === "zip") {
      destination = path.join(OUT, downloadName);
      const promise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download ZIP", exact: true }).click();
      const download = await promise;
      await download.saveAs(destination);
    } else {
      destination = path.join(OUT, downloadName);
      const promise = page.waitForEvent("download");
      await page.getByRole("link", { name: "Download file", exact: true }).click();
      const download = await promise;
      await download.saveAs(destination);
    }
    const durationMs = Math.round(performance.now() - started);
    const inputBytes = Array.isArray(files)
      ? files.reduce((sum, file) => sum + statSync(file).size, 0)
      : statSync(files).size;
    results.push({
      id,
      mode: "browser-local",
      inputBytes,
      outputBytes: statSync(destination).size,
      durationMs,
      pages: null,
    });
    console.log(`[browser-local] ${id}: ${durationMs} ms`);
  } finally {
    await context.close();
  }
}

let browser;
try {
  await apiOperation({ id: "word-to-pdf", endpoint: "word-to-pdf", file: fixture("phase7-sample.docx") });
  await apiOperation({ id: "excel-to-pdf", endpoint: "excel-to-pdf", file: fixture("phase7-sample.xlsx") });
  await apiOperation({ id: "powerpoint-to-pdf", endpoint: "powerpoint-to-pdf", file: fixture("phase7-sample.pptx") });

  browser = await chromium.launch({ channel: "msedge", headless: true });
  await browserOperation({
    id: "image-convert",
    tool: "image-convert",
    files: fixture("phase7-alpha.png"),
    button: "Convert images",
    ready: "1 image ready",
    downloadName: "image-convert.png",
  });
  await browserOperation({
    id: "image-compress",
    tool: "image-compress",
    files: fixture("phase7-photo.png"),
    options: async (page) => {
      await page.getByRole("group", { name: "Output format" }).getByRole("button", { name: "JPEG" }).click();
      await page.getByRole("slider", { name: "Image quality" }).fill("60");
    },
    button: "Compress images",
    ready: "1 image ready",
    downloadName: "image-compress.jpg",
  });
  await browserOperation({
    id: "image-resize",
    tool: "image-resize",
    files: fixture("phase7-photo.png"),
    options: async (page) => {
      await page.getByLabel("Resize width").fill("600");
      await page.getByLabel("Resize height").fill("400");
    },
    button: "Resize images",
    ready: "1 image ready",
    downloadName: "image-resize.png",
  });
  await browserOperation({
    id: "extract-text",
    tool: "extract-text",
    files: fixture("phase4-report.pdf"),
    button: "Extract text",
    ready: "Extracted text is ready",
    downloadName: "extract-text.txt",
  });
  await browserOperation({
    id: "csv-to-pdf",
    tool: "csv-to-pdf",
    files: fixture("phase7-long.csv"),
    button: "Generate PDF",
    ready: "CSV table PDF is ready",
    downloadName: "csv-to-pdf.pdf",
  });
} finally {
  await browser?.close();
}

writeFileSync(
  REPORT,
  JSON.stringify(
    {
      date: new Date().toISOString(),
      environment: {
        platform: process.platform,
        node: process.version,
        browser: "Microsoft Edge (Playwright)",
      },
      results,
    },
    null,
    2,
  ),
);
console.log(`Report: ${REPORT}`);
