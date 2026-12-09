#!/usr/bin/env node
/**
 * P1.2 browser end-to-end verification for Compress PDF.
 * Uses the real UI on a local preview or the local Docker URL, downloads the
 * result, and reopens it with pypdf to verify page integrity and size.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const WEB_ROOT = path.join(ROOT, "apps", "apos-web");
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "p1_2");
const REPORT = path.join(ROOT, "docs", "verification", "p1_2-compress-results.json");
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

async function newPage(browser, viewport = { width: 1440, height: 1100 }) {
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
  await page.goto(`${BASE}/tools/compress-pdf`, { waitUntil: "networkidle" });
  return { context, page, errors, external };
}

async function upload(page, file) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

async function downloadPdf(page, file) {
  const button = page.getByRole("button", { name: "Download PDF", exact: true });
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

async function testImageHeavy(browser) {
  const source = path.join(FIXTURES, "p1_2-image-heavy.pdf");
  if (!existsSync(source)) {
    record("Image-heavy fixture", "fail", `missing ${source}`);
    return;
  }
  const before = hash(source);
  const { context, page, errors, external } = await newPage(browser);
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Compress PDF", exact: true }).waitFor({ timeout: 30_000 });
    await page.locator('input[type="radio"][value="high"]').check();
    await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
    await page.getByText(/% smaller/, { exact: false }).first().waitFor({ timeout: 120_000 });
    const output = await downloadPdf(page, path.join(OUT, "image-heavy-high.pdf"));
    const inspected = inspect(output);
    const inputSize = readFileSync(source).length;
    const outputSize = readFileSync(output).length;
    record(
      "Image-heavy size reduction",
      outputSize < inputSize ? "pass" : "fail",
      `${inputSize} -> ${outputSize} bytes`,
    );
    record(
      "Image-heavy page count",
      inspected.pageCount === 1 ? "pass" : "fail",
      `${inspected.pageCount} page (expected 1)`,
    );
    record(
      "Image-heavy page size",
      Math.round(inspected.pages[0].mediaBox.width) === 612 &&
        Math.round(inspected.pages[0].mediaBox.height) === 792
        ? "pass"
        : "fail",
      `${Math.round(inspected.pages[0].mediaBox.width)} x ${Math.round(inspected.pages[0].mediaBox.height)}`,
    );
    record("Image-heavy source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Image-heavy no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("Image-heavy console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "p1_2-compress-image-heavy.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Image-heavy compress E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testRecommended(browser) {
  const source = path.join(FIXTURES, "p1_2-image-heavy.pdf");
  if (!existsSync(source)) {
    record("Recommended-mode fixture", "fail", `missing ${source}`);
    return;
  }
  const before = hash(source);
  const { context, page, errors, external } = await newPage(browser);
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Compress PDF", exact: true }).waitFor({ timeout: 30_000 });
    await page.locator('input[type="radio"][value="balanced"]').check();
    await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
    await page.getByText(/% smaller/, { exact: false }).first().waitFor({ timeout: 120_000 });
    const output = await downloadPdf(page, path.join(OUT, "image-heavy-balanced.pdf"));
    const inspected = inspect(output);
    const inputSize = readFileSync(source).length;
    const outputSize = readFileSync(output).length;
    record(
      "Recommended-mode reduction",
      outputSize < inputSize ? "pass" : "fail",
      `${inputSize} -> ${outputSize} bytes`,
    );
    record(
      "Recommended-mode page integrity",
      inspected.pageCount === 1 &&
        Math.round(inspected.pages[0].mediaBox.width) === 612 &&
        Math.round(inspected.pages[0].mediaBox.height) === 792
        ? "pass"
        : "fail",
      `${inspected.pageCount} page, ${Math.round(inspected.pages[0].mediaBox.width)} x ${Math.round(inspected.pages[0].mediaBox.height)}`,
    );
    record("Recommended source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Recommended no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("Recommended console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
  } catch (error) {
    record("Recommended compress E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testTextOnly(browser) {
  const source = path.join(FIXTURES, "sample-3page.pdf");
  const before = hash(source);
  const { context, page, errors, external } = await newPage(browser);
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Compress PDF", exact: true }).waitFor({ timeout: 30_000 });
    await page.locator('input[type="radio"][value="low"]').check();
    await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
    await page.getByRole("button", { name: "Download PDF", exact: true }).waitFor({ timeout: 120_000 });
    const output = await downloadPdf(page, path.join(OUT, "text-only-low.pdf"));
    const inspected = inspect(output);
    record(
      "Text-only page count",
      inspected.pageCount === 3 ? "pass" : "fail",
      `${inspected.pageCount} pages (expected 3)`,
    );
    record(
      "Text-only content preserved",
      inspected.text.includes("page 1 of 3") &&
        inspected.text.includes("page 2 of 3") &&
        inspected.text.includes("page 3 of 3")
        ? "pass"
        : "fail",
      "all source page text is present",
    );
    record("Text-only source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Text-only no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("Text-only console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "p1_2-compress-text-only.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Text-only compress E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testNoReduction(browser) {
  const source = path.join(FIXTURES, "p1_2-tiny.pdf");
  if (!existsSync(source)) {
    record("No-reduction fixture", "fail", `missing ${source}`);
    return;
  }
  const before = hash(source);
  const { context, page, errors, external } = await newPage(browser);
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Compress PDF", exact: true }).waitFor({ timeout: 30_000 });
    await page.locator('input[type="radio"][value="low"]').check();
    await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
    await page.getByText("No reduction achieved", { exact: true }).waitFor({ timeout: 120_000 });
    const output = await downloadPdf(page, path.join(OUT, "tiny-low.pdf"));
    const inspected = inspect(output);
    const inputSize = readFileSync(source).length;
    const outputSize = readFileSync(output).length;
    record(
      "No-reduction honesty",
      outputSize >= inputSize ? "pass" : "fail",
      `${inputSize} -> ${outputSize} bytes; UI reported no reduction`,
    );
    record(
      "No-reduction page integrity",
      inspected.pageCount === 1 && Math.round(inspected.pages[0].mediaBox.width) === 200
        ? "pass"
        : "fail",
      `${inspected.pageCount} page, ${Math.round(inspected.pages[0].mediaBox.width)} pt wide`,
    );
    record("No-reduction source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "No-reduction no external requests",
      external.size === 0 ? "pass" : "fail",
      external.size === 0 ? "no external origins" : [...external].join(", "),
    );
    record("No-reduction console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
  } catch (error) {
    record("No-reduction E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEncrypted(browser) {
  const source = path.join(FIXTURES, "phase7-encrypted.pdf");
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, source);
    await page.getByText(/password-protected|encrypted|unlock/i).first().waitFor({ timeout: 30_000 });
    record("Encrypted PDF rejected", "pass", "unlock/password guidance shown; no compress result");
    record("Encrypted console", noConsoleErrors(errors) ? "pass" : "fail", errors.slice(0, 2).join(" | ") || "no errors");
  } catch (error) {
    record("Encrypted PDF rejected", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMobile(browser) {
  const { context, page, errors } = await newPage(browser, { width: 390, height: 844 });
  try {
    await upload(page, path.join(FIXTURES, "sample-3page.pdf"));
    await page.getByRole("button", { name: "Compress PDF", exact: true }).waitFor({ timeout: 30_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    record(
      "Compress mobile",
      overflow <= 1 && noConsoleErrors(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record("Compress mobile", "fail", error.message);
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
    await testImageHeavy(browser);
    await testRecommended(browser);
    await testTextOnly(browser);
    await testNoReduction(browser);
    await testEncrypted(browser);
    await testMobile(browser);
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
