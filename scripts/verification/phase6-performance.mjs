#!/usr/bin/env node
/**
 * Phase 6 performance measurements.
 *
 * Records real end-to-end timings and output sizes for the local security
 * service and browser-local OCR. No estimate is written as a measurement.
 */

import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase6", "performance");
const REPORT = path.join(ROOT, "docs", "verification", "phase6-performance.json");
const API = "http://127.0.0.1:8000";
const BASE = "http://127.0.0.1:5173";
const results = [];
mkdirSync(OUT, { recursive: true });

function fixture(name) {
  return path.join(FIXTURES, name);
}

async function apiOperation({
  id,
  endpoint,
  file,
  options = {},
  certificate,
}) {
  const started = performance.now();
  const form = new FormData();
  form.append(
    "file",
    new Blob([readFileSync(file)]),
    path.basename(file),
  );
  if (certificate) {
    form.append(
      "certificate",
      new Blob([readFileSync(certificate)]),
      path.basename(certificate),
    );
  }
  form.append("options", JSON.stringify(options));
  const response = await fetch(`${API}/api/security/${endpoint}`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw new Error(`${id} failed: ${response.status} ${await response.text()}`);
  }
  const payload = await response.json();
  const download = await fetch(`${API}${payload.downloadUrl}`);
  if (!download.ok) throw new Error(`${id} download failed: ${download.status}`);
  const bytes = Buffer.from(await download.arrayBuffer());
  const outputPath = path.join(OUT, `${id}.pdf`);
  writeFileSync(outputPath, bytes);
  const durationMs = Math.round(performance.now() - started);
  results.push({
    id,
    mode: "local-service",
    inputBytes: statSync(file).size,
    outputBytes: bytes.length,
    durationMs,
    serverDurationMs: payload.durationMs,
    pages: payload.summary?.pages ?? payload.summary?.pagesAfter ?? null,
    warnings: payload.warnings?.length ?? 0,
  });
  console.log(`[local-service] ${id}: ${durationMs} ms, ${bytes.length} bytes`);
  return bytes;
}

async function ocrOperation({ id, file, waitFor = 300_000 }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/ocr-pdf`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').first().setInputFiles(file);
    const started = performance.now();
    await page.getByRole("button", { name: "Start OCR", exact: true }).click();
    await page
      .getByText("Searchable PDF is ready", { exact: true })
      .waitFor({ timeout: waitFor });
    const link = page.getByRole("link", { name: "Download file", exact: true });
    const promise = page.waitForEvent("download");
    await link.click();
    const download = await promise;
    const destination = path.join(OUT, `${id}.pdf`);
    await download.saveAs(destination);
    const durationMs = Math.round(performance.now() - started);
    results.push({
      id,
      mode: "browser-local",
      inputBytes: statSync(file).size,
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
  const protectedBytes = await apiOperation({
    id: "protect-3page",
    endpoint: "protect",
    file: fixture("phase4-report.pdf"),
    options: {
      user_password: "performance-pass",
      owner_password: "performance-owner",
      allow_print: true,
      allow_copy: false,
      allow_modify: false,
    },
  });
  const protectedPath = path.join(OUT, "perf-protected.pdf");
  writeFileSync(protectedPath, protectedBytes);
  await apiOperation({
    id: "unlock-3page",
    endpoint: "unlock",
    file: protectedPath,
    options: { password: "performance-pass" },
  });
  await apiOperation({
    id: "repair-damaged",
    endpoint: "repair",
    file: fixture("phase6-damaged-xref.pdf"),
  });
  await apiOperation({
    id: "optimize-3page",
    endpoint: "optimize",
    file: fixture("phase4-report.pdf"),
    options: { profile: "compact" },
  });
  await apiOperation({
    id: "flatten-form",
    endpoint: "flatten",
    file: fixture("phase6-form.pdf"),
  });
  await apiOperation({
    id: "sign-3page",
    endpoint: "sign",
    file: fixture("phase4-report.pdf"),
    certificate: fixture("phase6-test.pfx"),
    options: {
      certificate_password: "testpass",
      page: 0,
      box: { x: 40, y: 40, width: 220, height: 80 },
      signer_name: "APOS Performance QA",
    },
  });

  browser = await chromium.launch({ channel: "msedge", headless: true });
  await ocrOperation({
    id: "ocr-image-1page",
    file: fixture("phase6-scan.png"),
  });
  await ocrOperation({
    id: "ocr-pdf-2page",
    file: fixture("phase6-scan-2page.pdf"),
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
