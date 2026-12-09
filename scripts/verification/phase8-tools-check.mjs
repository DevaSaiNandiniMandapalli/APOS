#!/usr/bin/env node
/**
 * Phase 8 end-to-end verification for AI, Automation, Utility and Developer.
 * Runs real browser operations, downloads outputs and reopens them with Python.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { unzipSync } = require("fflate");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase8");
const REPORT = path.join(ROOT, "docs", "verification", "phase8-tools-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "phase8-inspect.py");

const results = [];
mkdirSync(OUT, { recursive: true });
const tools = [
  "summarize-document",
  "batch-convert",
  "workflow-builder",
  "verify-compare",
  "pdf-to-json",
  "pdf-inspector",
  "api-playground",
];
const viewports = [
  { label: "360x800", width: 360, height: 800 },
  { label: "375x812", width: 375, height: 812 },
  { label: "390x844", width: 390, height: 844 },
  { label: "430x932", width: 430, height: 932 },
  { label: "768x1024", width: 768, height: 1024 },
  { label: "1024x768", width: 1024, height: 768 },
  { label: "1280x800", width: 1280, height: 800 },
  { label: "1440x900", width: 1440, height: 900 },
  { label: "1920x1080", width: 1920, height: 1080 },
];
const sourceHashes = new Map();

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}
function fixture(name) {
  return path.join(FIXTURES, name);
}
function output(name) {
  return path.join(OUT, name);
}
function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
function inspectPdf(file) {
  const raw = execFileSync(PYTHON, [INSPECTOR, file], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}
async function launchBrowser() {
  for (const options of [{ channel: "msedge", headless: true }, { headless: true }]) {
    try {
      return { browser: await chromium.launch(options), mode: options.channel ?? "chromium" };
    } catch (error) {
      console.log(`browser launch failed: ${error.message}`);
    }
  }
  throw new Error("No usable Chromium browser.");
}
async function newToolPage(browser, tool, viewport) {
  const context = await browser.newContext({
    viewport: viewport ?? { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
  return { context, page, errors, requests };
}
function externalRequests(requests) {
  return requests.filter((url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      return parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost";
    } catch {
      return false;
    }
  });
}
function consoleFailure(errors) {
  return errors.filter(
    (message) =>
      !/Failed to load resource: the server responded with a status of \d+/.test(message),
  );
}
async function noOverflow(page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1,
  );
}
async function downloadLink(page, destination) {
  const link = page.getByRole("link", { name: "Download file", exact: true });
  await link.waitFor({ timeout: 180_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await link.click();
  const download = await promise;
  await download.saveAs(destination);
  return destination;
}
async function downloadButton(page, name, destination) {
  const button = page.getByRole("button", { name, exact: true });
  await button.waitFor({ timeout: 180_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await button.click();
  const download = await promise;
  await download.saveAs(destination);
  return destination;
}

async function summarizeOnce(browser, fixtureName, extension, expected) {
  const source = fixture(fixtureName);
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "summarize-document");
  try {
    await page.locator('input[type="file"]').first().setInputFiles(source);
    await page.getByRole("button", { name: "Generate summary", exact: true }).click();
    await page.getByText("Extractive summary is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output(`summary-${extension}.md`);
    await downloadLink(page, destination);
    const text = readFileSync(destination, "utf8");
    record(
      `Summarize Document ${extension}`,
      /Extractive summary/.test(text) &&
        /Generated locally/.test(text) &&
        expected.test(text) &&
        /Selected:\*\* \d+|Selected: \d+/.test(text)
        ? "pass"
        : "fail",
      `${text.length} characters; source sentences and labels present`,
    );
    record(
      `Summarize Document ${extension} source unchanged`,
      hash(source) === before ? "pass" : "fail",
      "SHA-256 unchanged",
    );
    record(
      `Summarize Document ${extension} is browser-local`,
      externalRequests(requests).length === 0 &&
        !requests.some((url) => /\/api\/(convert|security|inspect)\//.test(url))
        ? "pass"
        : "fail",
      "no upload or external request",
    );
    record(
      `Summarize Document ${extension} has no console errors`,
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testSummarize(browser) {
  await summarizeOnce(browser, "phase8-summary.txt", "txt", /privacy-first/i);
  await summarizeOnce(browser, "phase4-report.pdf", "pdf", /APOS/i);
  await summarizeOnce(browser, "phase7-sample.docx", "docx", /Bold introduction|APOS Phase 7/i);

  const { context, page } = await newToolPage(browser, "summarize-document");
  try {
    await page.locator('input[type="file"]').first().setInputFiles(fixture("phase8-oversize.txt"));
    await page.getByText(/exceeds .*characters/i).waitFor({ timeout: 30_000 });
    record(
      "Summarize Document rejects oversized text",
      true ? "pass" : "fail",
      "600,000-character fixture rejected",
    );
    await page.goto(`${BASE}/tools/summarize-document`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').first().setInputFiles(fixture("phase7-encrypted.pdf"));
    await page.getByText(/encrypted/i).first().waitFor({ timeout: 30_000 });
    record(
      "Summarize Document rejects encrypted PDFs",
      true ? "pass" : "fail",
      "unlock-first error shown",
    );
  } finally {
    await context.close();
  }
}

async function testBatch(browser) {
  const sourcePaths = [
    fixture("phase7-alpha.png"),
    fixture("phase8-summary.txt"),
    fixture("phase7-sample.docx"),
    fixture("phase8-bad.docx"),
    fixture("phase8-compare-a.pdf"),
  ];
  const before = sourcePaths.map(hash);
  const { context, page, errors, requests } = await newToolPage(browser, "batch-convert");
  try {
    await page.locator('input[type="file"]').first().setInputFiles(sourcePaths);
    await page.getByRole("button", { name: "Convert batch", exact: true }).click();
    await page.getByText(/3 converted PDFs ready/).waitFor({ timeout: 240_000 });
    const body = await page.locator("body").innerText();
    record(
      "Batch Convert isolates failures and skips PDFs",
      body.includes("3 converted") && body.includes("1 failed") && body.includes("1 skipped")
        ? "pass"
        : "fail",
      "3 converted, 1 failed, 1 skipped",
    );
    const retry = page.getByRole("button", { name: /Retry failed/ });
    await retry.waitFor({ timeout: 30_000 });
    await retry.click();
    await page.waitForTimeout(1200);
    record(
      "Batch Convert retries failed files without discarding successes",
      (await page.locator("body").innerText()).includes("3 converted")
        ? "pass"
        : "fail",
      "successful outputs remain after retry",
    );
    const archivePath = output("batch.zip");
    await downloadButton(page, "Download ZIP", archivePath);
    const entries = unzipSync(new Uint8Array(readFileSync(archivePath)));
    record(
      "Batch Convert ZIP contains successful PDFs only",
      Object.keys(entries).length === 3 &&
        Object.keys(entries).every((name) => name.endsWith(".pdf"))
        ? "pass"
        : "fail",
      `${Object.keys(entries).length} PDF entries`,
    );
    record(
      "Batch Convert source files unchanged",
      sourcePaths.every((file, index) => hash(file) === before[index])
        ? "pass"
        : "fail",
      "all source SHA-256 values unchanged",
    );
    record(
      "Batch Convert has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Batch Convert has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testBatchCancel(browser) {
  const { context, page, errors } = await newToolPage(browser, "batch-convert");
  try {
    const files = Array(20).fill(fixture("phase7-photo.png"));
    await page.locator('input[type="file"]').first().setInputFiles(files);
    await page.getByText("20 file(s)", { exact: false }).waitFor({ timeout: 60_000 });
    await page.getByRole("button", { name: "Convert batch", exact: true }).click();
    const cancel = page.getByRole("button", { name: "Cancel", exact: true });
    await cancel.waitFor({ timeout: 10_000 });
    await cancel.click();
    await page
      .getByText(/Batch conversion (was )?cancelled/i)
      .first()
      .waitFor({ timeout: 10_000 });
    const pending = await page.getByText("pending", { exact: true }).count();
    const processing = await page.getByText("processing", { exact: true }).count();
    const convert = page.getByRole("button", { name: "Convert batch", exact: true });
    record(
      "Batch Convert cancellation restores retryable state",
      pending > 0 && processing === 0 && (await convert.isEnabled())
        ? "pass"
        : "fail",
      `${pending} pending, ${processing} processing, convert enabled=${await convert.isEnabled()}`,
    );
    await convert.click();
    await page.getByText(/20 converted PDFs ready/).waitFor({ timeout: 300_000 });
    record(
      "Batch Convert retries a cancelled queue",
      (await page.locator("body").innerText()).includes("20 converted")
        ? "pass"
        : "fail",
      "20 converted after cancellation and re-run",
    );
    record(
      "Batch Convert cancellation has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testWorkflow(browser) {
  const source = fixture("phase8-compare-a.pdf");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "workflow-builder");
  try {
    await page.locator('input[type="file"]').first().setInputFiles(source);
    await page.getByRole("button", { name: "Rotate", exact: true }).click();
    await page.getByRole("button", { name: "Watermark", exact: true }).click();
    await page.getByRole("button", { name: "Page numbers", exact: true }).click();
    await page.getByRole("button", { name: "Crop margins", exact: true }).click();
    await page.getByRole("button", { name: "Run workflow", exact: true }).click();
    await page.getByText("Workflow PDF is ready", { exact: true }).waitFor({ timeout: 180_000 });
    const destination = output("workflow.pdf");
    await downloadLink(page, destination);
    const info = inspectPdf(destination);
    const first = info.pages[0];
    record(
      "Workflow Builder executes ordered PDF steps",
      info.pageCount === 2 &&
        info.text.includes("APOS") &&
        info.text.includes("1 / 2") &&
        first.rotation === 90 &&
        first.cropBox.width < first.mediaBox.width
        ? "pass"
        : "fail",
      `pages=${info.pageCount} rotation=${first.rotation} crop=${first.cropBox.width}/${first.mediaBox.width}`,
    );
    record(
      "Workflow Builder source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Workflow Builder is browser-local",
      !requests.some((url) => /\/api\/(convert|security|inspect)\//.test(url)) &&
        externalRequests(requests).length === 0
        ? "pass"
        : "fail",
      "no upload or external request",
    );
    record(
      "Workflow Builder has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testCompare(browser) {
  const before = hash(fixture("phase8-compare-a.pdf"));
  const { context, page, errors, requests } = await newToolPage(browser, "verify-compare");
  try {
    await page.getByLabel("Choose PDF A — earlier version").setInputFiles(fixture("phase8-compare-a.pdf"));
    await page.getByLabel("Choose PDF B — later version").setInputFiles(fixture("phase8-compare-b.pdf"));
    await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
    await page.getByText("Comparison report is ready", { exact: true }).waitFor({ timeout: 180_000 });
    const destination = output("comparison.pdf");
    await downloadLink(page, destination);
    const info = inspectPdf(destination);
    record(
      "Verify & Compare creates a 3-page report",
      info.pageCount === 3 && /Page 2:/.test(info.text)
        ? "pass"
        : "fail",
      `${info.pageCount} report pages; changed page stated`,
    );
    record(
      "Verify & Compare highlights changed pixels",
      /[1-9][0-9]*\.[0-9]+% changed/.test(info.text)
        ? "pass"
        : "fail",
      "page 2 has a nonzero changed percentage",
    );
    record(
      "Verify & Compare source unchanged",
      hash(fixture("phase8-compare-a.pdf")) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Verify & Compare is browser-local",
      !requests.some((url) => /\/api\/(convert|security|inspect)\//.test(url)) &&
        externalRequests(requests).length === 0
        ? "pass"
        : "fail",
      "no upload or external request",
    );
    record(
      "Verify & Compare has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testPdfToJson(browser) {
  const before = hash(fixture("phase4-report.pdf"));
  const { context, page, errors, requests } = await newToolPage(browser, "pdf-to-json");
  try {
    await page.locator('input[type="file"]').first().setInputFiles(fixture("phase4-report.pdf"));
    await page.getByRole("button", { name: "Export JSON", exact: true }).click();
    await page.getByText("PDF JSON is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("structure.json");
    await downloadLink(page, destination);
    const parsed = JSON.parse(readFileSync(destination, "utf8"));
    record(
      "PDF to JSON exports a versioned schema",
      parsed.schemaVersion === 1 && parsed.pages.length === 3
        ? "pass"
        : "fail",
      `schema v${parsed.schemaVersion}, ${parsed.pages.length} pages`,
    );
    record(
      "PDF to JSON includes positioned text items",
      parsed.pages[0].textItems.length > 0 &&
        typeof parsed.pages[0].textItems[0].x === "number" &&
        typeof parsed.pages[0].textItems[0].font === "string"
        ? "pass"
        : "fail",
      `${parsed.pages[0].textItems.length} items on page 1`,
    );
    record(
      "PDF to JSON source unchanged",
      hash(fixture("phase4-report.pdf")) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "PDF to JSON is browser-local",
      !requests.some((url) => /\/api\/(convert|security|inspect)\//.test(url)) &&
        externalRequests(requests).length === 0
        ? "pass"
        : "fail",
      "no upload or external request",
    );
    record(
      "PDF to JSON has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testInspector(browser) {
  const before = hash(fixture("phase6-form.pdf"));
  const { context, page, errors, requests } = await newToolPage(browser, "pdf-inspector");
  try {
    await page.locator('input[type="file"]').first().setInputFiles(fixture("phase6-form.pdf"));
    await page.getByRole("button", { name: "Inspect PDF", exact: true }).click();
    await page.getByText("Inspection JSON is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("inspection.json");
    await downloadLink(page, destination);
    const parsed = JSON.parse(readFileSync(destination, "utf8"));
    record(
      "PDF Inspector reports forms and structure",
      parsed.inspection.formFields === 2 && parsed.inspection.pages === 1
        ? "pass"
        : "fail",
      `pages=${parsed.inspection.pages} forms=${parsed.inspection.formFields}`,
    );
    record(
      "PDF Inspector does not return document text",
      !JSON.stringify(parsed).includes("Alice Example") &&
        !JSON.stringify(parsed).includes("APOS")
        ? "pass"
        : "fail",
      "no fixture text in response",
    );
    record(
      "PDF Inspector source unchanged",
      hash(fixture("phase6-form.pdf")) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "PDF Inspector uses the local service only",
      requests.some((url) => /\/api\/inspect\/pdf/.test(url)) &&
        externalRequests(requests).length === 0
        ? "pass"
        : "fail",
      "local inspection endpoint only",
    );
    record(
      "PDF Inspector has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testPlayground(browser) {
  const { context, page, errors } = await newToolPage(browser, "api-playground");
  try {
    await page.getByRole("button", { name: "Send request", exact: true }).click();
    await page.getByText("Response", { exact: true }).waitFor({ timeout: 30_000 });
    const getBody = await page.locator("pre").first().innerText();
    record(
      "API Playground performs an allowlisted GET",
      getBody.includes('"status":"ok"') ? "pass" : "fail",
      "health endpoint returned status ok",
    );
    await page.locator("select").first().selectOption({ index: 4 });
    await page.getByRole("button", { name: "Send request", exact: true }).click();
    await page.getByText("Response", { exact: true }).waitFor({ timeout: 30_000 });
    const postBody = await page.locator("pre").first().innerText();
    record(
      "API Playground performs a bounded JSON echo",
      postBody.includes('"received"') && postBody.includes('"hello APOS"')
        ? "pass"
        : "fail",
      "echo returned the submitted JSON",
    );
    await page.locator("textarea").fill("{not valid json");
    await page.getByRole("button", { name: "Send request", exact: true }).click();
    await page.getByText("The request body is not valid JSON.", { exact: true }).waitFor({ timeout: 30_000 });
    record(
      "API Playground rejects invalid JSON",
      true ? "pass" : "fail",
      "invalid JSON is rejected before transmission",
    );
    record(
      "API Playground has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testThemes(browser) {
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
        const dark = await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        );
        record(
          `${theme} theme ${tool}`,
          dark === (theme === "dark") ? "pass" : "fail",
          `html.dark=${dark}`,
        );
      } catch (error) {
        record(`${theme} theme ${tool}`, "fail", error.message);
      }
    }
    await context.close();
  }
}

async function testResponsive(browser) {
  for (const tool of tools) {
    for (const viewport of viewports) {
      const { context, page } = await newToolPage(browser, tool, viewport);
      try {
        const body = await page.locator("body").innerText();
        const inputs = await page.locator('input[type="file"]').count();
        const pickerExpected = tool !== "api-playground";
        const ok =
          (await noOverflow(page)) &&
          body.includes("Available") &&
          body.length > 200 &&
          (viewport.width > 430 || !pickerExpected || inputs > 0);
        const detail =
          viewport.width <= 430 && !pickerExpected
            ? "no horizontal overflow; API explorer uses form controls"
            : "no horizontal overflow; mobile file picker present";
        record(
          `${tool} responsive ${viewport.label}`,
          ok ? "pass" : "fail",
          ok ? detail : "overflow, missing content or file picker",
        );
      } finally {
        await context.close();
      }
    }
  }
}

async function main() {
  console.log("APOS Phase 8 browser verification");
  const { browser, mode } = await launchBrowser();
  console.log(`Browser: ${mode}`);
  try {
    await testSummarize(browser);
    await testBatch(browser);
    await testBatchCancel(browser);
    await testWorkflow(browser);
    await testCompare(browser);
    await testPdfToJson(browser);
    await testInspector(browser);
    await testPlayground(browser);
    await testThemes(browser);
    await testResponsive(browser);
  } finally {
    await browser.close();
  }
  const failed = results.filter((item) => item.status === "fail");
  const passed = results.filter((item) => item.status === "pass");
  writeFileSync(
    REPORT,
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: mode,
        passed: passed.length,
        failed: failed.length,
        results,
      },
      null,
      2,
    ),
  );
  console.log(`\n${passed.length} passed, ${failed.length} failed`);
  console.log(`Report: ${REPORT}`);
  if (failed.length > 0) process.exitCode = 1;
}

await main();
