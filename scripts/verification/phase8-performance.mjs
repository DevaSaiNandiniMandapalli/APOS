#!/usr/bin/env node
/** Phase 8 performance measurements. */

import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase8", "performance");
const REPORT = path.join(ROOT, "docs", "verification", "phase8-performance.json");
const BASE = "http://127.0.0.1:5173";
const results = [];
mkdirSync(OUT, { recursive: true });
const fixture = (name) => path.join(FIXTURES, name);

async function measure({ id, tool, files, prepare, button, ready, download = true, downloadName, mode = "browser-local", inputBytes }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
    if (files) {
      await page.locator('input[type="file"]').first().setInputFiles(files);
    }
    if (prepare) await prepare(page);
    const started = performance.now();
    await page.getByRole("button", { name: button, exact: true }).click();
    if (typeof ready === "string") {
      await page.getByText(ready, { exact: true }).waitFor({ timeout: 300_000 });
    } else {
      await page.getByText(ready).waitFor({ timeout: 300_000 });
    }
    let outputBytes = 0;
    if (download) {
      const destination = path.join(OUT, downloadName);
      const promise = page.waitForEvent("download");
      await page.getByRole("link", { name: "Download file", exact: true }).click();
      const item = await promise;
      await item.saveAs(destination);
      outputBytes = statSync(destination).size;
    }
    const durationMs = Math.round(performance.now() - started);
    results.push({
      id,
      mode,
      inputBytes: inputBytes ?? (Array.isArray(files)
        ? files.reduce((sum, file) => sum + statSync(file).size, 0)
        : files
          ? statSync(files).size
          : 0),
      outputBytes,
      durationMs,
    });
    console.log(`[browser-local] ${id}: ${durationMs} ms`);
  } finally {
    await context.close();
  }
}

let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  await measure({
    id: "summarize-txt",
    tool: "summarize-document",
    files: fixture("phase8-summary.txt"),
    button: "Generate summary",
    ready: "Extractive summary is ready",
    downloadName: "summary.md",
  });
  await measure({
    id: "batch-3-files",
    mode: "hybrid",
    tool: "batch-convert",
    files: [fixture("phase7-alpha.png"), fixture("phase8-summary.txt"), fixture("phase7-sample.docx")],
    button: "Convert batch",
    ready: /3 converted PDFs ready/,
    download: false,
  });
  await measure({
    id: "workflow-3-steps",
    tool: "workflow-builder",
    files: fixture("phase8-compare-a.pdf"),
    prepare: async (page) => {
      await page.getByRole("button", { name: "Rotate", exact: true }).click();
      await page.getByRole("button", { name: "Watermark", exact: true }).click();
      await page.getByRole("button", { name: "Page numbers", exact: true }).click();
    },
    button: "Run workflow",
    ready: "Workflow PDF is ready",
    downloadName: "workflow.pdf",
  });
  await measure({
    id: "compare-2-page",
    inputBytes: 4995,
    tool: "verify-compare",
    prepare: async (page) => {
      await page.getByLabel("Choose PDF A — earlier version").setInputFiles(fixture("phase8-compare-a.pdf"));
      await page.getByLabel("Choose PDF B — later version").setInputFiles(fixture("phase8-compare-b.pdf"));
    },
    button: "Compare PDFs",
    ready: "Comparison report is ready",
    downloadName: "comparison.pdf",
  });
  await measure({
    id: "pdf-to-json-3-page",
    tool: "pdf-to-json",
    files: fixture("phase4-report.pdf"),
    button: "Export JSON",
    ready: "PDF JSON is ready",
    downloadName: "structure.json",
  });
  await measure({
    id: "pdf-inspector",
    mode: "local-service",
    tool: "pdf-inspector",
    files: fixture("phase6-form.pdf"),
    button: "Inspect PDF",
    ready: "Inspection JSON is ready",
    downloadName: "inspection.json",
  });
  await measure({
    id: "api-playground-health",
    mode: "local-service",
    tool: "api-playground",
    button: "Send request",
    ready: "Response",
    download: false,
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
