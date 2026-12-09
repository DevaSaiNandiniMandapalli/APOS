#!/usr/bin/env node
/**
 * P1.1 browser end-to-end verification for Delete, Duplicate and Add Blank
 * page tools. Starts a local Vite preview server, drives Edge/Chromium, saves
 * downloads, and reopens each output with pypdf.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const WEB_ROOT = path.join(ROOT, "apps", "apos-web");
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "p1_1");
const REPORT = path.join(ROOT, "docs", "verification", "p1_1-page-ops-results.json");
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "phase5-inspect.py");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:4173";
const START_PREVIEW = !process.env.APOS_BASE_URL;
const results = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function inspect(file) {
  const raw = execFileSync(PYTHON, [INSPECTOR, file], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}

async function newToolPage(browser, tool, viewport = { width: 1440, height: 1100 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const external = new Set();
  page.on("request", (request) => {
    try {
      const url = new URL(request.url());
      if ((url.protocol === "http:" || url.protocol === "https:") && url.origin !== BASE) {
        external.add(url.origin);
      }
    } catch {
      // Ignore non-URL requests.
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));
  await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
  return { context, page, errors, external };
}

async function upload(page, file) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

async function downloadPdf(page, file, buttonName = "Download PDF") {
  const button = page.getByRole("button", { name: buttonName, exact: true });
  await button.waitFor({ timeout: 120_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await button.click();
  const download = await promise;
  await download.saveAs(file);
  return file;
}

function noConsoleErrors(errors) {
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(message),
  );
}

async function testDelete(browser) {
  const source = path.join(FIXTURES, "sample-3page.pdf");
  const before = hash(source);
  const { context, page, errors, external } = await newToolPage(browser, "delete-pages");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: /^Page 2/ }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Select all", exact: true }).click();
    const deleteButton = page.getByRole("button", { name: "Delete selected pages", exact: true });
    record(
      "Delete all is disabled",
      (await deleteButton.isDisabled()) ? "pass" : "fail",
      "deleting every page is blocked in the UI",
    );
    await page.getByRole("button", { name: "Clear selection", exact: true }).click();
    await page.getByRole("button", { name: /^Page 2/ }).click();
    await deleteButton.click();

    const outputFile = path.join(OUT, "delete-pages.pdf");
    await downloadPdf(page, outputFile);
    const inspected = inspect(outputFile);
    const texts = inspected.pages.map((item) => item.text);
    record(
      "Delete page count",
      inspected.pageCount === 2 ? "pass" : "fail",
      `${inspected.pageCount} pages (expected 2)`,
    );
    record(
      "Delete order and content",
      texts[0]?.includes("page 1 of 3") && texts[1]?.includes("page 3 of 3") && !texts.some((text) => text.includes("page 2 of 3"))
        ? "pass"
        : "fail",
      "page 2 removed; pages 1 and 3 remain in order",
    );
    record("Delete source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Delete no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("Delete console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "p1_1-delete-pages.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Delete E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testDuplicate(browser) {
  const source = path.join(FIXTURES, "sample-3page.pdf");
  const before = hash(source);
  const { context, page, errors, external } = await newToolPage(browser, "duplicate-pages");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: /^Page 2/ }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /^Page 2/ }).click();
    await page.getByLabel("Insertion position").selectOption("at-end");
    await page.getByText("4 output pages", { exact: true }).waitFor({ timeout: 15_000 });
    record("Duplicate preview", "pass", "preview reports 4 output pages");
    await page.getByRole("button", { name: "Duplicate selected pages", exact: true }).click();

    const outputFile = path.join(OUT, "duplicate-pages.pdf");
    await downloadPdf(page, outputFile);
    const inspected = inspect(outputFile);
    const texts = inspected.pages.map((item) => item.text);
    record(
      "Duplicate page count",
      inspected.pageCount === 4 ? "pass" : "fail",
      `${inspected.pageCount} pages (expected 4)`,
    );
    record(
      "Duplicate order",
      texts[0]?.includes("page 1 of 3") &&
        texts[1]?.includes("page 2 of 3") &&
        texts[2]?.includes("page 3 of 3") &&
        texts[3]?.includes("page 2 of 3")
        ? "pass"
        : "fail",
      "order is 1, 2, 3, 2 (copy at end)",
    );
    record("Duplicate source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Duplicate no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("Duplicate console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "p1_1-duplicate-pages.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Duplicate E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testAddBlank(browser) {
  const source = path.join(FIXTURES, "sample-3page.pdf");
  const before = hash(source);
  const { context, page, errors, external } = await newToolPage(browser, "add-blank-pages");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: /^Page 1/ }).waitFor({ timeout: 30_000 });
    await page.getByLabel("Number of blank pages").fill("2");
    await page.getByLabel("Insert position").selectOption("start");
    await page.getByLabel("Blank page size").selectOption("A4");
    await page.getByLabel("Blank page orientation").selectOption("landscape");
    await page.getByText("5 page", { exact: false }).first().waitFor({ timeout: 15_000 });
    record("Blank preview", "pass", "5-page result and A4 landscape preview shown");
    await page.getByRole("button", { name: "Add blank pages", exact: true }).click();

    const outputFile = path.join(OUT, "add-blank-pages.pdf");
    await downloadPdf(page, outputFile);
    const inspected = inspect(outputFile);
    record(
      "Blank page count",
      inspected.pageCount === 5 ? "pass" : "fail",
      `${inspected.pageCount} pages (expected 5)`,
    );
    const first = inspected.pages[0];
    record(
      "Blank page dimensions",
      Math.round(first.mediaBox.width) === 842 && Math.round(first.mediaBox.height) === 595
        ? "pass"
        : "fail",
      `${Math.round(first.mediaBox.width)} x ${Math.round(first.mediaBox.height)} pt`,
    );
    record(
      "Blank pages are empty",
      !first.text.trim() && !inspected.pages[1].text.trim() ? "pass" : "fail",
      "first two pages contain no text/content text",
    );
    record(
      "Original pages remain",
      inspected.pages[2].text.includes("page 1 of 3") &&
        inspected.pages[3].text.includes("page 2 of 3") &&
        inspected.pages[4].text.includes("page 3 of 3")
        ? "pass"
        : "fail",
      "original pages follow the inserted blanks in order",
    );
    record("Blank source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Blank no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("Blank console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "p1_1-add-blank-pages.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Add blank E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMobile(browser, tool) {
  const { context, page, errors } = await newToolPage(browser, tool, { width: 390, height: 844 });
  try {
    await page.locator('input[type="file"]').first().setInputFiles(path.join(FIXTURES, "sample-3page.pdf"));
    await page.getByRole("button", { name: /^Page 1/ }).waitFor({ timeout: 30_000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    record(
      `Mobile ${tool}`,
      overflow <= 1 && noConsoleErrors(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record(`Mobile ${tool}`, "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(path.dirname(REPORT), { recursive: true });
  mkdirSync(path.join(ROOT, "docs", "verification", "screenshots"), { recursive: true });
  const server = START_PREVIEW
    ? await preview({
        root: WEB_ROOT,
        configFile: path.join(WEB_ROOT, "vite.config.ts"),
        preview: { host: "127.0.0.1", port: 4173, strictPort: true },
      })
    : null;
  let browser;
  try {
    for (const options of [{ channel: "msedge", headless: true }, { headless: true }]) {
      try {
        browser = await chromium.launch(options);
        break;
      } catch (error) {
        console.log(`browser launch failed (${options.channel ?? "bundled"}): ${error.message}`);
      }
    }
    if (!browser) throw new Error("No usable Chromium browser.");
    await testDelete(browser);
    await testDuplicate(browser);
    await testAddBlank(browser);
    await testMobile(browser, "delete-pages");
    await testMobile(browser, "duplicate-pages");
    await testMobile(browser, "add-blank-pages");
  } finally {
    await browser?.close();
    await server?.close();
  }

  const failed = results.filter((item) => item.status !== "pass");
  const report = {
    date: new Date().toISOString(),
    base: BASE,
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: failed.length,
    results,
  };
  writeFileSync(REPORT, JSON.stringify(report, null, 2));
  console.log(`\n${report.passed}/${report.total} checks passed; ${report.failed} failed.`);
  if (failed.length > 0) process.exitCode = 1;
}

await main();
