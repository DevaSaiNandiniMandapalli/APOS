#!/usr/bin/env node
/**
 * Phase 3 security smoke check.
 *
 * Processes a real merge through the UI and records every network request.
 * APOS browser tools must not send documents to an external origin or the
 * local pdfcpu service in this phase.
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const REPORT = path.join(ROOT, "docs", "verification", "phase3-security-results.json");
const BASE = "http://127.0.0.1:5173";
const results = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const requests = [];
  const failed = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("requestfailed", (request) =>
    failed.push({ url: request.url(), error: request.failure()?.errorText }),
  );

  try {
    await page.goto(`${BASE}/tools/merge-pdf`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').setInputFiles([
      path.join(FIXTURES, "sample-3page.pdf"),
      path.join(FIXTURES, "sample-2page.pdf"),
    ]);
    await page.getByRole("button", { name: /Merge 2 PDFs/i }).waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: /Merge 2 PDFs/i }).click();
    await page.getByRole("button", { name: "Download PDF", exact: true }).waitFor({
      timeout: 45_000,
    });

    const external = requests.filter((url) => {
      try {
        const parsed = new URL(url);
        return parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost";
      } catch {
        return false;
      }
    });
    const enginePorts = requests.filter((url) =>
      /:(5177|8000|8001|4000)\b/.test(url),
    );

    record(
      "No external document/network request",
      external.length === 0 ? "pass" : "fail",
      external.length === 0
        ? `${requests.length} request(s), all loopback`
        : external.slice(0, 3).join(", "),
      { external },
    );
    record(
      "No local engine/server fallback",
      enginePorts.length === 0 ? "pass" : "fail",
      enginePorts.length === 0
        ? "no request to pdfcpu/S-PDF/PDF Master ports"
        : enginePorts.slice(0, 3).join(", "),
      { enginePorts },
    );
    record(
      "Expected local dev status request only",
      requests.every((url) => url.startsWith(BASE) || url.startsWith("http://127.0.0.1:5173")) ? "pass" : "fail",
      "all requests are APOS dev-origin assets/API",
    );
  } catch (error) {
    record("Phase 3 security smoke", "fail", error.message);
  } finally {
    await context.close();
    await browser.close();
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: results.filter((item) => item.status === "fail").length,
    requestCount: requests.length,
    failedRequests: failed,
    results,
  };
  mkdirSync(path.dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(summary, null, 2), "utf8");
  console.log(`\n${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
  console.log(`report: ${path.relative(ROOT, REPORT)}`);
  process.exit(summary.failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
