#!/usr/bin/env node
/**
 * Mobile/browser compatibility checks for the five acquired UIs.
 * This is analysis only: it reads pages and performs one Parchment merge.
 */

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const REPORT = path.join(ROOT, "docs", "verification", "upstream-mobile-results.json");
const OUT = path.join(ROOT, ".apos", "output", "browser");
const results = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

async function overflow(page) {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body ? document.body.scrollWidth : 0,
  }));
}

async function homeChecks(browser, app) {
  for (const viewport of [
    { label: "360x800", width: 360, height: 800 },
    { label: "390x844", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    try {
      await page.goto(app.url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForTimeout(1200);
      const m = await overflow(page);
      const over = Math.max(m.docScrollWidth, m.bodyScrollWidth) - m.innerWidth;
      record(
        `${app.name} ${viewport.label} no horizontal overflow`,
        over <= 1 ? "pass" : "fail",
        over <= 1 ? `scrollWidth ${m.docScrollWidth}/${m.bodyScrollWidth}px` : `${over}px overflow`,
        { app: app.id, viewport: viewport.label, metrics: m },
      );
      const fileInputs = await page.locator('input[type="file"]').count();
      record(
        `${app.name} ${viewport.label} file input present`,
        fileInputs > 0 ? "pass" : "skip",
        fileInputs > 0 ? `${fileInputs} file input(s)` : "home page has no file input (tool pages may)",
        { app: app.id, viewport: viewport.label },
      );
    } catch (error) {
      record(`${app.name} ${viewport.label} loads`, "fail", error.message, {
        app: app.id,
        viewport: viewport.label,
      });
    }
    await context.close();
  }
}

async function parchmentPages(browser) {
  const pages = [
    "index.html", "merge.html", "split.html", "compress.html", "rotate.html",
    "reorder.html", "extract.html", "flatten.html", "image-to-pdf.html",
    "pdf-to-image.html", "pdf-to-text.html", "page-numbers.html", "watermark.html",
    "protect.html", "unlock.html", "sign.html", "overlay.html",
  ];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  for (const file of pages) {
    try {
      await page.goto(`http://127.0.0.1:5175/${file}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForTimeout(500);
      const m = await overflow(page);
      const over = Math.max(m.docScrollWidth, m.bodyScrollWidth) - m.innerWidth;
      record(
        `Parchment ${file} 390px no overflow`,
        over <= 1 ? "pass" : "fail",
        over <= 1 ? "fits 390px" : `${over}px overflow`,
        { page: file, metrics: m },
      );
    } catch (error) {
      record(`Parchment ${file} 390px loads`, "fail", error.message, { page: file });
    }
  }

  try {
    await page.goto("http://127.0.0.1:5175/merge.html", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.locator("#dropZone input[type=file]").setInputFiles([
      path.join(ROOT, ".apos", "fixtures", "sample-3page.pdf"),
      path.join(ROOT, ".apos", "fixtures", "sample-2page.pdf"),
    ]);
    await page.locator("#mergeBtn:not([disabled])").waitFor({ timeout: 15_000 });
    const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
    await page.locator("#mergeBtn").click();
    const download = await downloadPromise;
    mkdirSync(OUT, { recursive: true });
    const target = path.join(OUT, "parchment-mobile-merged.pdf");
    await download.saveAs(target);
    const buffer = readFileSync(target);
    const isPdf = buffer.subarray(0, 5).toString("latin1").startsWith("%PDF");
    record(
      "Parchment mobile merge",
      isPdf ? "pass" : "fail",
      isPdf ? `downloaded ${buffer.length} bytes at 390px` : "download was not a PDF",
    );
  } catch (error) {
    record("Parchment mobile merge", "fail", error.message);
  }
  await context.close();
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const apps = [
    { id: "s-pdf", name: "S-PDF", url: "http://127.0.0.1:5174/" },
    { id: "parchment", name: "Parchment", url: "http://127.0.0.1:5175/" },
    { id: "pdf-master", name: "PDF Master", url: "http://127.0.0.1:5176/" },
    { id: "pdf-toolkit", name: "PDF Toolkit", url: "http://127.0.0.1:5177/" },
    { id: "offpdf", name: "OffPDF", url: "http://127.0.0.1:1420/" },
  ];
  for (const app of apps) await homeChecks(browser, app);
  await parchmentPages(browser);
  await browser.close();
  const summary = {
    generatedAt: new Date().toISOString(),
    browser: "msedge",
    total: results.length,
    passed: results.filter((r) => r.status === "pass").length,
    failed: results.filter((r) => r.status === "fail").length,
    skipped: results.filter((r) => r.status === "skip").length,
    results,
  };
  mkdirSync(path.dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(summary, null, 2), "utf8");
  console.log(`\n${summary.passed}/${summary.total} passed, ${summary.failed} failed, ${summary.skipped} skipped`);
  console.log(`report: ${path.relative(ROOT, REPORT)}`);
  process.exit(summary.failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
