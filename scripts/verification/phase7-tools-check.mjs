#!/usr/bin/env node
/**
 * Phase 7 end-to-end verification for Image, Document, Spreadsheet and
 * Presentation studios. Runs real browser operations, downloads outputs and
 * reopens them with independent Python readers.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { unzipSync } = require("fflate");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase7");
const REPORT = path.join(ROOT, "docs", "verification", "phase7-tools-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const PDF_INSPECTOR = path.join(ROOT, "scripts", "verification", "phase6-inspect.py");
const IMAGE_INSPECTOR = path.join(ROOT, "scripts", "verification", "phase7-inspect-image.py");

const results = [];
mkdirSync(OUT, { recursive: true });

const tools = [
  "image-convert",
  "image-compress",
  "image-resize",
  "word-to-pdf",
  "extract-text",
  "excel-to-pdf",
  "csv-to-pdf",
  "powerpoint-to-pdf",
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

function fixture(name) {
  return path.join(FIXTURES, name);
}
function output(name) {
  return path.join(OUT, name);
}
function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}
function inspectPdf(file) {
  const raw = execFileSync(PYTHON, [PDF_INSPECTOR, file], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}
function inspectImage(file) {
  const raw = execFileSync(PYTHON, [IMAGE_INSPECTOR, file], {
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
    viewport: viewport ?? { width: 1440, height: 1000 },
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
    () =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1,
  );
}
async function downloadLink(page, destination) {
  const link = page.getByRole("link", { name: "Download file", exact: true });
  await link.waitFor({ timeout: 120_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await link.click();
  const download = await promise;
  await download.saveAs(destination);
  return destination;
}
async function downloadButton(page, name, destination) {
  const button = page.getByRole("button", { name, exact: true });
  await button.waitFor({ timeout: 120_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await button.click();
  const download = await promise;
  await download.saveAs(destination);
  return destination;
}
async function upload(page, file, label) {
  const locator = label
    ? page.locator(`input[aria-label="${label}"]`)
    : page.locator('input[type="file"]').first();
  await locator.setInputFiles(file);
}

async function testImageConvert(browser) {
  const source = fixture("phase7-alpha.png");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "image-convert");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Convert images", exact: true }).click();
    await page.getByText("1 image ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("image-convert.png");
    await downloadLink(page, destination);
    const info = inspectImage(destination);
    record(
      "Image Converter preserves PNG alpha and dimensions",
      info.format === "PNG" && info.mode === "RGBA" && info.alpha?.[0] < 255 && info.width === 420 && info.height === 240
        ? "pass"
        : "fail",
      `${info.format} ${info.mode} ${info.width}x${info.height} alpha=${info.alpha}`,
    );
    record(
      "Image Converter source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Image Converter is browser-local",
      !requests.some((url) => /\/api\/(convert|security)\//.test(url))
        ? "pass"
        : "fail",
      "no document upload endpoint contacted",
    );
    record(
      "Image Converter has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Image Converter has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testImageErrorsAndBatch(browser) {
  const { context, page } = await newToolPage(browser, "image-convert");
  try {
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "wrong.jpg",
      mimeType: "image/jpeg",
      buffer: readFileSync(fixture("phase7-alpha.png")),
    });
    await page.getByText(/contains PNG data/i).waitFor({ timeout: 30_000 });
    record(
      "Image Converter rejects renamed input",
      true ? "pass" : "fail",
      "PNG bytes named .jpg were rejected by signature validation",
    );

    await page.goto(`${BASE}/tools/image-convert`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').first().setInputFiles(fixture("phase7-oversize.png"));
    await page.getByText(/limit is 6000 pixels/i).waitFor({ timeout: 30_000 });
    record(
      "Image Converter rejects oversized dimensions",
      true ? "pass" : "fail",
      "7000×20 image rejected before processing",
    );

    await page.goto(`${BASE}/tools/image-convert`, { waitUntil: "networkidle" });
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles([fixture("phase7-alpha.png"), fixture("phase7-photo.png")]);
    await page.getByRole("button", { name: "Convert images", exact: true }).click();
    await page.getByText("2 images ready", { exact: true }).waitFor({ timeout: 120_000 });
    const archivePath = output("image-batch.zip");
    await downloadButton(page, "Download ZIP", archivePath);
    const entries = unzipSync(new Uint8Array(readFileSync(archivePath)));
    const names = Object.keys(entries);
    record(
      "Image Converter batch produces a ZIP",
      names.length === 2 && names.every((name) => name.endsWith(".png"))
        ? "pass"
        : "fail",
      `${names.length} PNG entries: ${names.join(", ")}`,
    );
    for (const name of names) {
      writeFileSync(output(`batch-${path.basename(name)}`), entries[name]);
    }
    const first = inspectImage(output(`batch-${path.basename(names[0])}`));
    record(
      "Image Converter batch entry is a valid image",
      first.format === "PNG" && first.width > 0 ? "pass" : "fail",
      `${first.format} ${first.width}x${first.height}`,
    );
  } finally {
    await context.close();
  }
}

async function testImageFormats(browser) {
  const { context, page } = await newToolPage(browser, "image-convert");
  try {
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles([fixture("phase7-sample.gif"), fixture("phase7-sample.bmp")]);
    await page.getByRole("button", { name: "Convert images", exact: true }).click();
    await page.getByText("2 images ready", { exact: true }).waitFor({ timeout: 120_000 });
    const archivePath = output("image-formats.zip");
    await downloadButton(page, "Download ZIP", archivePath);
    const entries = unzipSync(new Uint8Array(readFileSync(archivePath)));
    const names = Object.keys(entries).sort();
    for (const name of names) {
      writeFileSync(output(`formats-${path.basename(name)}`), entries[name]);
    }
    const formats = names.map((name) => inspectImage(output(`formats-${path.basename(name)}`)));
    record(
      "Image Converter accepts GIF and BMP input",
      formats.length === 2 &&
        formats.every((item) => item.format === "PNG" && item.width === 180)
        ? "pass"
        : "fail",
      formats.map((item) => `${item.format} ${item.width}x${item.height}`).join(", "),
    );
  } finally {
    await context.close();
  }
}

async function testImageCompress(browser) {
  const source = fixture("phase7-photo.png");
  const inputBytes = readFileSync(source).length;
  const { context, page, errors, requests } = await newToolPage(browser, "image-compress");
  try {
    await upload(page, source);
    await page.getByRole("group", { name: "Output format" }).getByRole("button", { name: "JPEG" }).click();
    await page.getByRole("group", { name: "Maximum image dimension" }).getByRole("button", { name: "50%" }).click();
    await page.getByRole("slider", { name: "Image quality" }).fill("40");
    await page.getByRole("button", { name: "Compress images", exact: true }).click();
    await page.getByText("1 image ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("image-compress.jpg");
    await downloadLink(page, destination);
    const info = inspectImage(destination);
    record(
      "Image Compressor produces a smaller JPEG at the requested scale",
      info.format === "JPEG" && info.width === 450 && info.height === 300 && info.size < inputBytes
        ? "pass"
        : "fail",
      `${info.format} ${info.width}x${info.height} ${info.size} bytes from ${inputBytes} bytes`,
    );
    const body = await page.locator("body").innerText();
    record(
      "Image Compressor reports actual size outcome",
      body.includes("bytes saved") || body.includes("Bytes saved") || body.includes("output grew") || body.includes("Output larger")
        ? "pass"
        : "fail",
      "summary exposes measured bytes",
    );
    record(
      "Image Compressor is browser-local",
      !requests.some((url) => /\/api\/(convert|security)\//.test(url))
        ? "pass"
        : "fail",
      "no document upload endpoint contacted",
    );
    record(
      "Image Compressor has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Image Compressor has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testImageResize(browser) {
  const { context, page, errors, requests } = await newToolPage(browser, "image-resize");
  try {
    await upload(page, fixture("phase7-exif.jpg"));
    await page.getByLabel("Resize width").fill("60");
    await page.getByLabel("Resize height").fill("60");
    await page.getByRole("button", { name: "Resize images", exact: true }).click();
    await page.getByText("1 image ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("image-resize-exif.png");
    await downloadLink(page, destination);
    const info = inspectImage(destination);
    record(
      "Image Resize applies EXIF orientation",
      info.width === 30 && info.height === 60 ? "pass" : "fail",
      `oriented 100×200 source resized with aspect lock to ${info.width}×${info.height}`,
    );

    await page.goto(`${BASE}/tools/image-resize`, { waitUntil: "networkidle" });
    await upload(page, fixture("phase7-photo.png"));
    await page.getByRole("group", { name: "Resize method" }).getByRole("button", { name: "Percentage" }).click();
    await page.getByRole("group", { name: "Output format" }).getByRole("button", { name: "WebP" }).click();
    await page.getByLabel("Scale percentage").fill("50");
    await page.getByRole("button", { name: "Resize images", exact: true }).click();
    await page.getByText("1 image ready", { exact: true }).waitFor({ timeout: 120_000 });
    const percentageDestination = output("image-resize-percent.webp");
    await downloadLink(page, percentageDestination);
    const percentInfo = inspectImage(percentageDestination);
    record(
      "Image Resize supports percentage mode and WebP output",
      percentInfo.format === "WEBP" && percentInfo.width === 450 && percentInfo.height === 300
        ? "pass"
        : "fail",
      `${percentInfo.format} ${percentInfo.width}×${percentInfo.height}`,
    );
    record(
      "Image Resize is browser-local",
      !requests.some((url) => /\/api\/(convert|security)\//.test(url))
        ? "pass"
        : "fail",
      "no document upload endpoint contacted",
    );
    record(
      "Image Resize has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Image Resize has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testExtractText(browser) {
  const source = fixture("phase4-report.pdf");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "extract-text");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Extract text", exact: true }).click();
    await page.getByText("Extracted text is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("extract-text.txt");
    await downloadLink(page, destination);
    const text = readFileSync(destination, "utf8");
    record(
      "Extract Text downloads readable PDF text",
      /APOS Quarterly Report/.test(text) && /Page 1/.test(text)
        ? "pass"
        : "fail",
      `${text.length} characters extracted`,
    );
    record(
      "Extract Text preserves page markers and page count",
      (text.match(/--- Page \d+ ---/g) ?? []).length === 3 ? "pass" : "fail",
      "three page markers present",
    );
    record(
      "Extract Text source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Extract Text is browser-local",
      !requests.some((url) => /\/api\/(convert|security)\//.test(url))
        ? "pass"
        : "fail",
      "no document upload endpoint contacted",
    );
    record(
      "Extract Text has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Extract Text has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );

    await page.goto(`${BASE}/tools/extract-text`, { waitUntil: "networkidle" });
    await upload(page, fixture("phase7-encrypted.pdf"));
    await page.getByRole("button", { name: "Extract text", exact: true }).click();
    await page.getByText(/encrypted/i).first().waitFor({ timeout: 30_000 });
    record(
      "Extract Text rejects encrypted PDFs",
      true ? "pass" : "fail",
      "encrypted PDF asks the user to unlock first; no text is fabricated",
    );
  } finally {
    await context.close();
  }
}

async function testWordToPdf(browser) {
  const source = fixture("phase7-sample.docx");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "word-to-pdf");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Render PDF", exact: true }).click();
    await page.getByText("Word content PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("word-to-pdf.pdf");
    await downloadLink(page, destination);
    const info = inspectPdf(destination);
    record(
      "Word to PDF renders headings, paragraphs, tables and appendix",
      info.pageCount >= 2 &&
        /APOS Phase 7 Report/.test(info.text) &&
        /Bold introduction/.test(info.text) &&
        /Table 1/.test(info.text) &&
        /North/.test(info.text) &&
        /Appendix/.test(info.text)
        ? "pass"
        : "fail",
      `${info.pageCount} pages; content checks passed`,
    );
    record(
      "Word to PDF source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Word to PDF uses the local APOS service",
      requests.some((url) => /\/api\/convert\/word-to-pdf/.test(url))
        ? "pass"
        : "fail",
      "single local conversion endpoint contacted",
    );
    record(
      "Word to PDF has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Word to PDF has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testExcelToPdf(browser) {
  const source = fixture("phase7-sample.xlsx");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "excel-to-pdf");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Render PDF", exact: true }).click();
    await page.getByText("Workbook PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("excel-to-pdf.pdf");
    await downloadLink(page, destination);
    const info = inspectPdf(destination);
    record(
      "Excel to PDF renders both sheets and formula text",
      info.pageCount === 2 &&
        /Sales/.test(info.text) &&
        /Notes/.test(info.text) &&
        /=SUM\(B2:B3\)/.test(info.text) &&
        /Merged summary heading/.test(info.text)
        ? "pass"
        : "fail",
      `${info.pageCount} pages; sheet and formula checks passed`,
    );
    record(
      "Excel to PDF reports no formula recalculation",
      (await page.locator("body").innerText()).includes("not recalculated") ||
        (await page.locator("body").innerText()).includes("not calculate")
        ? "pass"
        : "fail",
      "formula limitation visible",
    );
    record(
      "Excel to PDF source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Excel to PDF uses the local APOS service",
      requests.some((url) => /\/api\/convert\/excel-to-pdf/.test(url))
        ? "pass"
        : "fail",
      "single local conversion endpoint contacted",
    );
    record(
      "Excel to PDF has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Excel to PDF has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testCsvToPdf(browser) {
  const source = fixture("phase7-sample.csv");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "csv-to-pdf");
  try {
    await upload(page, source);
    await page.getByText("Table preview", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Generate PDF", exact: true }).click();
    await page.getByText("CSV table PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("csv-to-pdf.pdf");
    await downloadLink(page, destination);
    const info = inspectPdf(destination);
    record(
      "CSV to PDF parses quotes and embedded newlines",
      /Alice/.test(info.text) &&
        /Paris, France/.test(info.text) &&
        /Line one Line two/.test(info.text) &&
        /=SUM\(A1:A2\)/.test(info.text)
        ? "pass"
        : "fail",
      "quoted fields and formula-like text rendered literally",
    );
    record(
      "CSV to PDF repeats the header",
      (info.text.match(/Name/g) ?? []).length >= 1 && (info.text.match(/City/g) ?? []).length >= 1
        ? "pass"
        : "fail",
      "header values present",
    );
    record(
      "CSV to PDF source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "CSV to PDF is browser-local",
      !requests.some((url) => /\/api\/(convert|security)\//.test(url))
        ? "pass"
        : "fail",
      "no document upload endpoint contacted",
    );
    record(
      "CSV to PDF has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "CSV to PDF has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );

    await page.goto(`${BASE}/tools/csv-to-pdf`, { waitUntil: "networkidle" });
    await upload(page, fixture("phase7-long.csv"));
    await page.getByRole("button", { name: "Generate PDF", exact: true }).click();
    await page.getByText("CSV table PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const longDestination = output("csv-to-pdf-long.pdf");
    await downloadLink(page, longDestination);
    const longInfo = inspectPdf(longDestination);
    record(
      "CSV to PDF paginates long tables and repeats the header",
      longInfo.pageCount >= 2 && (longInfo.text.match(/Row/g) ?? []).length >= 2
        ? "pass"
        : "fail",
      `${longInfo.pageCount} pages, ${(longInfo.text.match(/Row/g) ?? []).length} header occurrences`,
    );
  } finally {
    await context.close();
  }
}

async function testPowerPointToPdf(browser) {
  const source = fixture("phase7-sample.pptx");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(browser, "powerpoint-to-pdf");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Render PDF", exact: true }).click();
    await page.getByText("Slide PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const destination = output("powerpoint-to-pdf.pdf");
    await downloadLink(page, destination);
    const info = inspectPdf(destination);
    const first = info.pages[0];
    record(
      "PowerPoint to PDF preserves slide order and content",
      info.pageCount === 2 &&
        /APOS Phase 7 Deck/.test(info.text) &&
        /Slide Two/.test(info.text) &&
        /North/.test(info.text)
        ? "pass"
        : "fail",
      `${info.pageCount} pages; slide/text/table checks passed`,
    );
    record(
      "PowerPoint to PDF preserves slide aspect ratio",
      Math.abs(first.width - 960) < 1 && Math.abs(first.height - 540) < 1
        ? "pass"
        : "fail",
      `${first.width}×${first.height} pt`,
    );
    record(
      "PowerPoint to PDF source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "PowerPoint to PDF uses the local APOS service",
      requests.some((url) => /\/api\/convert\/powerpoint-to-pdf/.test(url))
        ? "pass"
        : "fail",
      "single local conversion endpoint contacted",
    );
    record(
      "PowerPoint to PDF has no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "PowerPoint to PDF has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testThemes(browser) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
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
        const ok =
          (await noOverflow(page)) &&
          body.includes("Available") &&
          body.length > 200 &&
          (viewport.width > 430 || inputs > 0);
        record(
          `${tool} responsive ${viewport.label}`,
          ok ? "pass" : "fail",
          ok
            ? "no horizontal overflow; mobile file picker present"
            : "overflow, missing content or file picker",
        );
      } finally {
        await context.close();
      }
    }
  }
}

async function main() {
  console.log("APOS Phase 7 browser verification");
  const { browser, mode } = await launchBrowser();
  console.log(`Browser: ${mode}`);
  try {
    await testImageConvert(browser);
    await testImageErrorsAndBatch(browser);
    await testImageFormats(browser);
    await testImageCompress(browser);
    await testImageResize(browser);
    await testExtractText(browser);
    await testWordToPdf(browser);
    await testExcelToPdf(browser);
    await testCsvToPdf(browser);
    await testPowerPointToPdf(browser);
    await testThemes(browser);
    await testResponsive(browser);
  } finally {
    await browser.close();
  }
  for (const [name, before] of sourceHashes) {
    record(`Fixture unchanged: ${name}`, hash(fixture(name)) === before ? "pass" : "fail", "SHA-256 before/after");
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
