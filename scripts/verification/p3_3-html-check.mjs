#!/usr/bin/env node
/**
 * P3.3 PDF to HTML browser verification.
 * Runs against the local Docker production build by default.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "p3_3");
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:8080";
const results = [];
mkdirSync(OUT, { recursive: true });
mkdirSync(path.join(ROOT, "docs", "verification"), { recursive: true });

function record(name, status, detail) {
  const normalized =
    typeof status === "boolean" ? (status ? "pass" : "fail") : status;
  results.push({ name, status: normalized, detail });
  console.log(`  [${normalized.toUpperCase()}] ${name} - ${detail}`);
}

function sha(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

async function newPage(browser) {
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  return { context, page };
}

async function convert(page, fixture) {
  await page.goto(`${BASE}/tools/pdf-to-html`, { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').first().setInputFiles(fixture);
  await page.getByRole("button", { name: "Convert to HTML" }).click();
  await page.getByText("HTML is ready").waitFor({ timeout: 120000 });
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("Download file", { exact: true }).click();
  const download = await downloadPromise;
  const target = path.join(OUT, `${path.basename(fixture, ".pdf")}.html`);
  await download.saveAs(target);
  return target;
}

async function main() {
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
  }).catch(() => chromium.launch({ headless: true }));
  try {
    {
      const { context, page } = await newPage(browser);
      const requests = [];
      page.on("request", (request) => requests.push(request.url()));
      await page.goto(`${BASE}/tools/pdf-to-html`, { waitUntil: "networkidle" });
      record(
        "Route and availability",
        (await page.locator("h1").first().innerText()) === "PDF to HTML" &&
          (await page.getByText("Available", { exact: true }).count()) > 0
          ? "pass"
          : "fail",
        "PDF to HTML route loads with Available status",
      );
      record(
        "Browser-local disclosure",
        (await page.locator("body").innerText()).includes("Everything runs in this browser tab"),
        "browser-local disclosure visible",
      );
      await context.close();
    }

    {
      const { context, page } = await newPage(browser);
      const requests = [];
      page.on("request", (request) => requests.push(request.url()));
      const source = path.join(FIXTURES, "phase4-report.pdf");
      const before = sha(source);
      const target = await convert(page, source);
      const html = readFileSync(target, "utf8");
      const after = sha(source);
      record(
        "Report conversion",
        html.startsWith("<!doctype html>") && html.includes('id="page-1"'),
        `${html.length} bytes; page section present`,
      );
      record(
        "Semantic structure",
        html.includes("<table>") &&
          html.includes("<h1>") &&
          html.includes('class="page"'),
        "heading, table and page section present",
      );
      record(
        "Safe output",
        !/<script|<iframe|<object|<embed|\bon\w+\s*=/i.test(html) &&
          !/href="(?:javascript|data|file|vbscript):/i.test(html),
        "no active content or unsafe links",
      );
      record(
        "UTF-8 output",
        !html.includes("\ufffd") && html.includes("APOS Quarterly Report"),
        "valid readable UTF-8 content",
      );
      record(
        "Source preservation",
        before === after,
        "source SHA-256 unchanged",
      );
      const external = requests.filter(
        (url) =>
          !url.startsWith(BASE) &&
          !url.startsWith("data:") &&
          !url.startsWith("blob:") &&
          !url.startsWith("about:"),
      );
      record(
        "Network privacy",
        external.length === 0,
        `${external.length} external request(s)`,
      );
      writeFileSync(
        path.join(OUT, "report-summary.json"),
        JSON.stringify({ bytes: html.length, hash: after, external }, null, 2),
      );
      await context.close();
    }

    {
      const { context, page } = await newPage(browser);
      const source = path.join(FIXTURES, "p3_2-injection.pdf");
      const target = await convert(page, source);
      const html = readFileSync(target, "utf8");
      record(
        "Injection escaping",
        !/<script|<iframe|<object|<embed/i.test(html) &&
          !/href="(?:javascript|data|file|vbscript):/i.test(html),
        "HTML/script injection escaped or removed",
      );
      await context.close();
    }

    {
      const { context, page } = await newPage(browser);
      const source = path.join(FIXTURES, "phase4-scanned.pdf");
      await page.goto(`${BASE}/tools/pdf-to-html`, { waitUntil: "networkidle" });
      await page.locator('input[type="file"]').first().setInputFiles(source);
      await page.getByRole("button", { name: "Convert to HTML" }).click();
      await page.getByText(/No selectable text/i).waitFor({ timeout: 60000 });
      record("Scanned PDF rejection", "pass", "No selectable text guidance shown");
      await context.close();
    }

    {
      const { context, page } = await newPage(browser);
      const source = path.join(FIXTURES, "sample-protected.pdf");
      await page.goto(`${BASE}/tools/pdf-to-html`, { waitUntil: "networkidle" });
      await page.locator('input[type="file"]').first().setInputFiles(source);
      await page.getByText(/password-protected/i).waitFor({ timeout: 60000 });
      record("Encrypted PDF rejection", "pass", "password-protected error shown");
      await context.close();
    }

    {
      const { context, page } = await newPage(browser);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${BASE}/tools/pdf-to-html`, { waitUntil: "networkidle" });
      await page.locator('input[type="file"]').first().setInputFiles(
        path.join(FIXTURES, "sample-2page.pdf"),
      );
      await page.getByRole("button", { name: "Convert to HTML" }).click();
      await page.getByText("HTML is ready").waitFor({ timeout: 120000 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      record("Mobile layout", overflow <= 3, `overflow=${overflow}px`);
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const passed = results.filter((item) => item.status === "pass").length;
  const report = {
    date: new Date().toISOString(),
    base: BASE,
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
  writeFileSync(
    path.join(ROOT, "docs", "verification", "p3_3-html-results.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(`\n${passed}/${results.length} checks passed; ${results.length - passed} failed.`);
  console.log("Report: docs/verification/p3_3-html-results.json");
  if (passed !== results.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
