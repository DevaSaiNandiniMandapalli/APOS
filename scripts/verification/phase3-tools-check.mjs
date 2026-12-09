#!/usr/bin/env node
/**
 * Phase 3 end-to-end verification for the six APOS browser-local tools.
 * This uses the real APOS UI, generated PDF fixtures and reopens every output.
 */

import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { unzipSync } from "fflate";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase3");
const REPORT = path.join(ROOT, "docs", "verification", "phase3-tools-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const results = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function fixture(name) {
  return path.join(FIXTURES, name);
}

async function upload(page, files) {
  await page.locator('input[type="file"]').first().setInputFiles(files);
}

async function saveDownload(download, name) {
  mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name);
  await download.saveAs(file);
  return file;
}

async function clickDownload(page, buttonName, fileName) {
  const button = page.getByRole("button", { name: buttonName, exact: true });
  await button.waitFor({ timeout: 60_000 });
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await button.click();
  return saveDownload(await downloadPromise, fileName);
}

async function pdfPageCount(file) {
  return (await PDFDocument.load(readFileSync(file))).getPageCount();
}

async function pdfRotations(file) {
  const doc = await PDFDocument.load(readFileSync(file));
  return doc.getPages().map((page) => page.getRotation().angle);
}

async function pdfSizes(file) {
  const doc = await PDFDocument.load(readFileSync(file));
  return doc.getPages().map((page) => {
    const size = page.getSize();
    return `${Math.round(size.width)}x${Math.round(size.height)}`;
  });
}

function hashFile(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

async function expectNoConsoleErrors(errors) {
  return errors.length === 0;
}

async function testMerge(page, errors) {
  const sourceA = fixture("sample-3page.pdf");
  const sourceB = fixture("sample-2page.pdf");
  const beforeA = hashFile(sourceA);
  const beforeB = hashFile(sourceB);
  await page.goto(`${BASE}/tools/merge-pdf`, { waitUntil: "networkidle" });
  await upload(page, [sourceA, sourceB]);
  await page.getByRole("button", { name: /Merge 2 PDFs/i }).waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: /Merge 2 PDFs/i }).click();
  const file = await clickDownload(page, "Download PDF", "merged.pdf");
  const count = await pdfPageCount(file);
  record("Merge PDF", count === 5 ? "pass" : "fail", `${count} pages in output`);
  record(
    "Merge PDF source untouched",
    hashFile(sourceA) === beforeA && hashFile(sourceB) === beforeB ? "pass" : "fail",
    "source hashes compared before/after",
  );
  if (await expectNoConsoleErrors(errors)) {
    record("Merge PDF no console errors", "pass", "no page/console errors");
  } else {
    record("Merge PDF no console errors", "fail", errors.slice(0, 2).join(" | "));
  }
}

async function testSplit(page, errors) {
  await page.goto(`${BASE}/tools/split-pdf`, { waitUntil: "networkidle" });
  await upload(page, [fixture("sample-3page.pdf")]);
  await page.getByRole("button", { name: /Custom ranges/i }).click();
  const range = page.locator('input[placeholder="1-3, 4-6, 7"]');
  await range.fill("1-2,3");
  await page.getByRole("button", { name: "Split PDF", exact: true }).waitFor({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Split PDF", exact: true }).click();
  const file = await clickDownload(page, "Download all as ZIP", "split.zip");
  const entries = unzipSync(readFileSync(file));
  const names = Object.keys(entries);
  const counts = await Promise.all(
    Object.values(entries).map(async (bytes) => {
      const doc = await PDFDocument.load(bytes);
      return doc.getPageCount();
    }),
  );
  record(
    "Split PDF",
    names.length === 2 && counts.join(",") === "2,1" ? "pass" : "fail",
    `${names.length} ZIP entries, page counts ${counts.join(",")}`,
  );
  record(
    "Split PDF no console errors",
    (await expectNoConsoleErrors(errors)) ? "pass" : "fail",
    errors.slice(0, 2).join(" | ") || "no page/console errors",
  );
}

async function testRotate(page, errors) {
  await page.goto(`${BASE}/tools/rotate-pdf`, { waitUntil: "networkidle" });
  await upload(page, [fixture("phase3-order.pdf")]);
  await page.locator('button[aria-label="Page 1"]').waitFor({ timeout: 25_000 });
  await page.locator('button[aria-label="Page 1"]').click();
  await page.getByRole("button", { name: "Selected +90°", exact: true }).click();
  await page.getByRole("button", { name: "Rotate PDF", exact: true }).waitFor({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Rotate PDF", exact: true }).click();
  const file = await clickDownload(page, "Download PDF", "rotated.pdf");
  const rotations = await pdfRotations(file);
  record(
    "Rotate PDF",
    rotations[0] === 90 && rotations[1] === 0
      ? "pass"
      : "fail",
    `page rotations ${rotations.join(",")}`,
  );
  record(
    "Rotate PDF no console errors",
    (await expectNoConsoleErrors(errors)) ? "pass" : "fail",
    errors.slice(0, 2).join(" | ") || "no page/console errors",
  );
}

async function testExtract(page, errors) {
  await page.goto(`${BASE}/tools/extract-pages`, { waitUntil: "networkidle" });
  await upload(page, [fixture("phase3-order.pdf")]);
  await page.locator('button[aria-label="Page 3"]').waitFor({ timeout: 25_000 });
  await page.locator('button[aria-label="Page 3"]').click();
  await page.locator('button[aria-label="Page 1"]').click();
  await page.getByRole("button", { name: "Extract 2 pages", exact: true }).waitFor({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Extract 2 pages", exact: true }).click();
  const file = await clickDownload(page, "Download PDF", "extracted.pdf");
  const sizes = await pdfSizes(file);
  record(
    "Extract Pages",
    sizes.join(",") === "320x420,300x400" ? "pass" : "fail",
    `output sizes ${sizes.join(",")} (expected selected page 3 then 1)`,
  );
  record(
    "Extract Pages no console errors",
    (await expectNoConsoleErrors(errors)) ? "pass" : "fail",
    errors.slice(0, 2).join(" | ") || "no page/console errors",
  );
}

async function testPageCounter(page, errors) {
  await page.goto(`${BASE}/tools/page-counter`, { waitUntil: "networkidle" });
  await upload(page, [fixture("sample-3page.pdf"), fixture("sample-2page.pdf")]);
  await page.getByText(/5 pages/).first().waitFor({ timeout: 20_000 });
  const body = await page.locator("body").innerText();
  record(
    "Page Counter",
    body.includes("5 pages") && body.includes("sample-3page.pdf") && body.includes("sample-2page.pdf")
      ? "pass"
      : "fail",
    "reported 5 total pages for two files",
  );
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await upload(page, [fixture("sample-protected.pdf")]);
  await page.getByText(/password-protected|Could not read/i).first().waitFor({ timeout: 20_000 });
  const protectedBody = await page.locator("body").innerText();
  record(
    "Page Counter encrypted handling",
    /password-protected|Could not read/i.test(protectedBody) ? "pass" : "fail",
    "encrypted fixture did not produce a fabricated page count",
  );
  record(
    "Page Counter no console errors",
    (await expectNoConsoleErrors(errors)) ? "pass" : "fail",
    errors.slice(0, 2).join(" | ") || "no page/console errors",
  );
}

async function testMetadata(page, errors) {
  await page.goto(`${BASE}/tools/pdf-metadata`, { waitUntil: "networkidle" });
  await upload(page, [fixture("phase3-metadata.pdf")]);
  await page.getByText("APOS Phase 3 Fixture", { exact: true }).waitFor({
    timeout: 20_000,
  });
  const body = await page.locator("body").innerText();
  record(
    "PDF Metadata",
    body.includes("APOS Phase 3 Fixture") &&
      body.includes("APOS QA") &&
      body.includes("2 pages") &&
      body.includes("Creation date")
      ? "pass"
      : "fail",
    "title, author, page count and date fields visible",
  );
  record(
    "PDF Metadata no console errors",
    (await expectNoConsoleErrors(errors)) ? "pass" : "fail",
    errors.slice(0, 2).join(" | ") || "no page/console errors",
  );
}

async function testMergeReorder(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1200 } });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/merge-pdf`, { waitUntil: "networkidle" });
    await upload(page, [fixture("sample-3page.pdf"), fixture("sample-2page.pdf")]);
    await page.getByRole("button", { name: /Merge 2 PDFs/i }).waitFor({ timeout: 20_000 });
    const items = page.locator("ol > li");
    await items.nth(0).dragTo(items.nth(1));
    await page.waitForTimeout(400);
    const first = await items.nth(0).innerText();
    record(
      "Merge drag reorder",
      first.includes("sample-2page.pdf") ? "pass" : "fail",
      "dragged the first PDF below the second",
    );
  } catch (error) {
    record("Merge drag reorder", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testInvalidFile(page, errors) {
  await page.goto(`${BASE}/tools/merge-pdf`, { waitUntil: "networkidle" });
  await upload(page, [fixture("sample.png")]);
  await page.getByText(/not a PDF file/i).waitFor({ timeout: 15_000 });
  record("Invalid file rejection", "pass", "non-PDF was rejected in the merge UI");
  record(
    "Invalid file no console errors",
    (await expectNoConsoleErrors(errors)) ? "pass" : "fail",
    errors.slice(0, 2).join(" | ") || "no page/console errors",
  );
}

async function testThemes(browser) {
  const tools = [
    "merge-pdf",
    "split-pdf",
    "rotate-pdf",
    "extract-pages",
    "page-counter",
    "pdf-metadata",
  ];
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    await page.addInitScript((value) => {
      window.localStorage.setItem("apos.theme", value);
    }, theme);
    for (const tool of tools) {
      try {
        await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
        await page.locator("h1").first().waitFor({ timeout: 20_000 });
        const state = await page.evaluate(() => ({
          dark: document.documentElement.classList.contains("dark"),
          mode: document.documentElement.dataset.theme,
        }));
        record(
          `${theme} theme ${tool}`,
          state.dark === (theme === "dark") ? "pass" : "fail",
          `html.dark=${state.dark}, mode=${state.mode}`,
          { theme, tool },
        );
      } catch (error) {
        record(`${theme} theme ${tool}`, "fail", error.message, { theme, tool });
      }
    }
    await context.close();
  }
}

async function testMobileMerge(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/merge-pdf`, { waitUntil: "networkidle" });
    await upload(page, [fixture("sample-3page.pdf"), fixture("sample-2page.pdf")]);
    await page.getByRole("button", { name: /Merge 2 PDFs/i }).waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: /Merge 2 PDFs/i }).click();
    const file = await clickDownload(page, "Download PDF", "mobile-merged.pdf");
    const count = await pdfPageCount(file);
    record("Mobile merge 390px", count === 5 ? "pass" : "fail", `${count} pages in output`);
  } catch (error) {
    record("Mobile merge 390px", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function responsiveChecks(browser) {
  const tools = [
    "merge-pdf",
    "split-pdf",
    "rotate-pdf",
    "extract-pages",
    "page-counter",
    "pdf-metadata",
  ];
  for (const width of [360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    const context = await browser.newContext({
      viewport: { width, height: width < 768 ? 844 : 1000 },
      isMobile: width < 768,
      hasTouch: width < 768,
    });
    const page = await context.newPage();
    for (const tool of tools) {
      try {
        await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
        const metrics = await page.evaluate(() => ({
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
        }));
        const overflow = Math.max(metrics.scrollWidth, metrics.bodyWidth) - metrics.innerWidth;
        record(
          `Responsive ${tool} ${width}px`,
          overflow <= 1 ? "pass" : "fail",
          overflow <= 1 ? "no horizontal overflow" : `${overflow}px overflow`,
          { width, tool, metrics },
        );
        const fileInputs = await page.locator('input[type="file"]').count();
        record(
          `File picker ${tool} ${width}px`,
          fileInputs > 0 ? "pass" : "fail",
          `${fileInputs} file input(s)`,
          { width, tool },
        );
      } catch (error) {
        record(`Responsive ${tool} ${width}px`, "fail", error.message, { width, tool });
      }
    }
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const errors = [];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));

  try {
    await testMerge(page, errors);
    errors.length = 0;
    await testSplit(page, errors);
    errors.length = 0;
    await testRotate(page, errors);
    errors.length = 0;
    await testExtract(page, errors);
    errors.length = 0;
    await testPageCounter(page, errors);
    errors.length = 0;
    await testMetadata(page, errors);
    errors.length = 0;
    await testInvalidFile(page, errors);
  } catch (error) {
    record("Phase 3 tool suite", "fail", error.message);
  } finally {
    await context.close();
    await testMergeReorder(browser);
    await testThemes(browser);
    await testMobileMerge(browser);
    await responsiveChecks(browser);
    await browser.close();
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((result) => result.status === "pass").length,
    failed: results.filter((result) => result.status === "fail").length,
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
