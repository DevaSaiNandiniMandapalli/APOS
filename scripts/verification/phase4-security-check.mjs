#!/usr/bin/env node
/**
 * Phase 4 browser security verification.
 *
 * Proves that browser-local tools never POST a document to /api/convert, that
 * server tools use only the local APOS origin, and that no external conversion
 * service or hidden upload is contacted.
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const REPORT = path.join(ROOT, "docs", "verification", "phase4-security-results.json");
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:5173";
const results = [];
mkdirSync(path.join(ROOT, ".apos", "output", "phase4"), { recursive: true });

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

async function newPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const requests = [];
  const dialogs = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  return { context, page, requests, dialogs };
}

function external(requests) {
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

function conversionRequests(requests) {
  return requests.filter((url) => url.includes("/api/convert/"));
}

async function downloadFrom(page, role, name, file) {
  const locator = page.getByRole(role, { name });
  await locator.waitFor({ timeout: 120_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await locator.click();
  const download = await promise;
  await download.saveAs(file);
}

async function browserPdfToImages(browser) {
  const { context, page, requests, dialogs } = await newPage(browser);
  try {
    await page.goto(`${BASE}/tools/pdf-to-images`, { waitUntil: "networkidle" });
    await page
      .locator('input[type="file"]')
      .setInputFiles(path.join(FIXTURES, "phase4-report.pdf"));
    await page.getByRole("button", { name: /Export 3 images/i }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /Export 3 images/i }).click();
    await downloadFrom(
      page,
      "button",
      /Download ZIP/i,
      path.join(ROOT, ".apos", "output", "phase4", "security-images.zip"),
    );
    const calls = conversionRequests(requests);
    record(
      "PDF to Images is browser-local",
      calls.length === 0 ? "pass" : "fail",
      calls.length === 0
        ? "no /api/convert request during rendering and ZIP download"
        : calls.slice(0, 3).join(", "),
    );
    record(
      "PDF to Images contacts no external origin",
      external(requests).length === 0 ? "pass" : "fail",
      `${requests.length} request(s), ${external(requests).length} external`,
    );
    record(
      "PDF to Images executes no scripts from content",
      dialogs.length === 0 ? "pass" : "fail",
      "no dialog/script execution observed",
    );
  } catch (error) {
    record("PDF to Images security", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function browserImagesToPdf(browser) {
  const { context, page, requests, dialogs } = await newPage(browser);
  try {
    await page.goto(`${BASE}/tools/images-to-pdf`, { waitUntil: "networkidle" });
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        path.join(FIXTURES, "sample.png"),
        path.join(FIXTURES, "sample.jpg"),
        path.join(FIXTURES, "sample.webp"),
      ]);
    await page.getByRole("button", { name: "Create PDF", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Create PDF", exact: true }).click();
    await downloadFrom(
      page,
      "button",
      /Download file/i,
      path.join(ROOT, ".apos", "output", "phase4", "security-images.pdf"),
    );
    const calls = conversionRequests(requests);
    record(
      "Images to PDF is browser-local",
      calls.length === 0 ? "pass" : "fail",
      calls.length === 0
        ? "no /api/convert request while decoding images and writing the PDF"
        : calls.slice(0, 3).join(", "),
    );
    record(
      "Images to PDF contacts no external origin",
      external(requests).length === 0 ? "pass" : "fail",
      `${requests.length} request(s), ${external(requests).length} external`,
    );
    record(
      "Images to PDF executes no embedded scripts",
      dialogs.length === 0 ? "pass" : "fail",
      "no dialog/script execution observed",
    );
  } catch (error) {
    record("Images to PDF security", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function browserMarkdown(browser) {
  const { context, page, requests, dialogs } = await newPage(browser);
  try {
    await page.goto(`${BASE}/tools/markdown-to-pdf`, { waitUntil: "networkidle" });
    await page
      .locator("textarea")
      .fill(
        [
          "# Safe heading",
          "",
          "<script>alert('xss')</script>",
          "",
          "![remote](https://example.com/tracker.png)",
          "",
          "[link](https://example.com)",
          "",
          "| A | B |",
          "| --- | --- |",
          "| 1 | 2 |",
        ].join("\n"),
      );
    await page.getByRole("button", { name: "Generate PDF", exact: true }).click();
    await downloadFrom(
      page,
      "button",
      /Download file/i,
      path.join(ROOT, ".apos", "output", "phase4", "security-markdown.pdf"),
    );
    const calls = conversionRequests(requests);
    const externalRequests = external(requests);
    record(
      "Markdown to PDF is browser-local",
      calls.length === 0 ? "pass" : "fail",
      calls.length === 0
        ? "no /api/convert request during Markdown rendering"
        : calls.slice(0, 3).join(", "),
    );
    record(
      "Markdown does not fetch remote images",
      externalRequests.length === 0 ? "pass" : "fail",
      `${requests.length} request(s), ${externalRequests.length} external`,
    );
    record(
      "Markdown raw HTML does not execute",
      dialogs.length === 0 ? "pass" : "fail",
      "no alert/dialog from embedded script",
    );
  } catch (error) {
    record("Markdown to PDF security", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function serverWord(browser) {
  const { context, page, requests } = await newPage(browser);
  try {
    await page.goto(`${BASE}/tools/pdf-to-word`, { waitUntil: "networkidle" });
    const body = await page.locator("body").innerText();
    record(
      "PDF to Word discloses local service",
      body.includes("Local APOS service") &&
        body.includes("127.0.0.1") &&
        body.includes("not uploaded to the internet")
        ? "pass"
        : "fail",
      "mode badge and disclosure are visible before upload",
    );
    await page
      .locator('input[type="file"]')
      .setInputFiles(path.join(FIXTURES, "phase4-report.pdf"));
    await page
      .getByLabel(/I understand this conversion uses the local APOS service/i)
      .check();
    await page.getByRole("button", { name: "Convert to Word", exact: true }).click();
    await downloadFrom(
      page,
      "link",
      /Download file/i,
      path.join(ROOT, ".apos", "output", "phase4", "security-word.docx"),
    );
    const calls = conversionRequests(requests);
    const uploads = calls.filter((url) => url.includes("/api/convert/pdf-to-word"));
    const downloads = calls.filter((url) => url.includes("/api/convert/download/"));
    record(
      "PDF to Word uses only local conversion endpoints",
      uploads.length === 1 && downloads.length >= 1
        ? "pass"
        : "fail",
      `${uploads.length} upload, ${downloads.length} download endpoint request(s)`,
    );
    record(
      "PDF to Word contacts no external origin",
      external(requests).length === 0 ? "pass" : "fail",
      `${requests.length} request(s), ${external(requests).length} external`,
    );
    record(
      "PDF to Word download token is path-scoped",
      downloads.every((url) => /\/api\/convert\/download\/[a-f0-9]{32}\//.test(url))
        ? "pass"
        : "fail",
      "download uses a job UUID and unguessable token, not a filesystem path",
    );
  } catch (error) {
    record("PDF to Word security", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    await browserPdfToImages(browser);
    await browserImagesToPdf(browser);
    await browserMarkdown(browser);
    await serverWord(browser);
  } finally {
    await browser.close();
  }
  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: results.filter((item) => item.status === "fail").length,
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
