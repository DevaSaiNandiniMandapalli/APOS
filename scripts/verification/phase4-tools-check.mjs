#!/usr/bin/env node
/**
 * Phase 4 end-to-end verification.
 *
 * Runs the real APOS UI in Edge, downloads every generated file, then reopens
 * DOCX/XLSX/PPTX/PDF/images with independent parsers. Also verifies responsive
 * widths, themes, conditional Office state and Phase 3 source preservation.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase4");
const REPORT = path.join(ROOT, "docs", "verification", "phase4-tools-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "phase4-inspect.py");
const results = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function fixture(name) {
  return path.join(FIXTURES, name);
}

function output(name) {
  mkdirSync(OUT, { recursive: true });
  return path.join(OUT, name);
}

function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function inspect(kind, file) {
  const raw = execFileSync(PYTHON, [INSPECTOR, kind, file], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}

async function upload(page, files) {
  await page.locator('input[type="file"]').first().setInputFiles(files);
}

async function waitDownloadAndSave(page, role, name, outPath, timeout = 120_000) {
  const locator = page.getByRole(role, { name });
  await locator.waitFor({ timeout });
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await locator.click();
  const download = await downloadPromise;
  await download.saveAs(outPath);
  return outPath;
}

function pngSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function jpegSize(buffer) {
  let index = 2;
  while (index < buffer.length) {
    if (buffer[index] !== 0xff) {
      index += 1;
      continue;
    }
    const marker = buffer[index + 1];
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: buffer.readUInt16BE(index + 5),
        width: buffer.readUInt16BE(index + 7),
      };
    }
    const length = buffer.readUInt16BE(index + 2);
    index += 2 + length;
  }
  return null;
}

function noConsoleErrors(errors) {
  // An expected API 4xx (for example no-tables) is logged by Chromium as a
  // resource failure. It is a deliberate, handled result, not an unhandled
  // application error; keep it out of the console-error assertion.
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(
      message,
    ),
  );
}

async function newToolPage(browser, tool, viewport = { width: 1440, height: 1100 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));
  await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
  return { context, page, errors };
}

async function testPdfToImages(browser) {
  const source = fixture("phase4-report.pdf");
  const before = hash(source);
  const { context, page, errors } = await newToolPage(browser, "pdf-to-images");
  try {
    await upload(page, [source]);
    await page.getByRole("button", { name: /Export 3 images/i }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /Export 3 images/i }).click();
    const zipPath = await waitDownloadAndSave(
      page,
      "button",
      /Download ZIP/i,
      output("pdf-images.zip"),
    );
    const entries = unzipSync(readFileSync(zipPath));
    const names = Object.keys(entries).sort();
    const first = Buffer.from(entries[names[0]]);
    const dimensions = pngSize(first);
    record(
      "PDF to Images PNG",
      names.length === 3 &&
        names.every((name) => name.endsWith(".png")) &&
        dimensions.width === 1240 &&
        dimensions.height === 1753
        ? "pass"
        : "fail",
      `${names.length} PNG files; first ${dimensions.width}x${dimensions.height}`,
      { names },
    );

    await page.getByRole("button", { name: "Convert another", exact: true }).click();
    await upload(page, [fixture("phase4-mixed.pdf")]);
    await page.getByRole("button", { name: /Export 3 images/i }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /^JPEG/ }).click();
    await page.getByRole("button", { name: /^96 DPI/ }).click();
    await page.getByLabel(/^Page range$/).fill("1");
    await page.getByRole("button", { name: "Apply range", exact: true }).click();
    await page.getByRole("button", { name: /Export 1 image/i }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /Export 1 image/i }).click();
    const jpegZip = await waitDownloadAndSave(
      page,
      "button",
      /Download ZIP/i,
      output("pdf-images-jpeg.zip"),
    );
    const jpegEntries = unzipSync(readFileSync(jpegZip));
    const jpegName = Object.keys(jpegEntries)[0];
    const jpegBuffer = Buffer.from(jpegEntries[jpegName]);
    const jpegDimensions = jpegSize(jpegBuffer);
    record(
      "PDF to Images JPEG",
      jpegBuffer[0] === 0xff &&
        jpegBuffer[1] === 0xd8 &&
        Boolean(jpegDimensions) &&
        jpegDimensions.width > 0
        ? "pass"
        : "fail",
      `${jpegName}; ${jpegDimensions?.width}x${jpegDimensions?.height}`,
    );
    record(
      "PDF to Images source untouched",
      hash(source) === before ? "pass" : "fail",
      "source fixture hash unchanged",
    );
    record(
      "PDF to Images no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase4-pdf-to-images.png"),
      fullPage: true,
    });
  } catch (error) {
    record("PDF to Images", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testImagesToPdf(browser) {
  const sourceFiles = ["sample.png", "sample.jpg", "sample.webp"].map(fixture);
  const before = sourceFiles.map(hash);
  const { context, page, errors } = await newToolPage(browser, "images-to-pdf");
  try {
    await upload(page, sourceFiles);
    await page.getByRole("button", { name: "Create PDF", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Move sample.jpg up", exact: true }).click();
    await page.getByRole("button", { name: "Rotate sample.jpg 90 degrees", exact: true }).click();
    await page.getByRole("button", { name: "Letter", exact: true }).click();
    await page.getByRole("button", { name: "Landscape", exact: true }).click();
    await page.getByRole("button", { name: "Cover / fill", exact: true }).click();
    await page.getByRole("button", { name: "Small", exact: true }).click();
    await page.getByRole("button", { name: "Create PDF", exact: true }).click();
    const pdfPath = await waitDownloadAndSave(
      page,
      "button",
      /Download file/i,
      output("images-to-pdf.pdf"),
    );
    const inspected = inspect("pdf", pdfPath);
    const sizes = inspected.pageDetails.map((detail) => `${detail.width}x${detail.height}`);
    record(
      "Images to PDF",
      inspected.pages === 3 &&
        inspected.pageDetails.every((detail) => detail.images >= 1) &&
        sizes.every((size) => size === "792x612")
        ? "pass"
        : "fail",
      `${inspected.pages} pages; sizes ${sizes.join(", ")}; images ${inspected.pageDetails
        .map((detail) => detail.images)
        .join(",")}`,
    );
    record(
      "Images to PDF source untouched",
      sourceFiles.every((file, index) => hash(file) === before[index])
        ? "pass"
        : "fail",
      "PNG/JPEG/WebP fixture hashes unchanged",
    );
    record(
      "Images to PDF no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase4-images-to-pdf.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Images to PDF", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMarkdownToPdf(browser) {
  const { context, page, errors } = await newToolPage(browser, "markdown-to-pdf");
  try {
    await upload(page, [fixture("phase4-markdown.md")]);
    await page.waitForTimeout(500);
    const sourceValue = await page.locator("textarea").inputValue();
    record(
      "Markdown file upload",
      sourceValue.includes("APOS Phase 4 Markdown Fixture") ? "pass" : "fail",
      "Markdown source loaded into the editor",
    );
    await page.getByLabel("Header text").fill("APOS Phase 4");
    await page.getByLabel("PDF document name").fill("phase4-markdown");
    await page.getByRole("button", { name: "Generate PDF", exact: true }).click();
    const pdfPath = await waitDownloadAndSave(
      page,
      "button",
      /Download file/i,
      output("markdown.pdf"),
    );
    const inspected = inspect("pdf", pdfPath);
    const text = inspected.text;
    const required = [
      "APOS Phase 4 Markdown Fixture",
      "Table",
      "Browser",
      "const result = await renderMarkdownToPdf",
      "APOS keeps this document local",
      "First item",
      "End of document",
      "APOS Phase 4",
    ];
    record(
      "Markdown to PDF",
      inspected.pages >= 1 && required.every((needle) => text.includes(needle))
        ? "pass"
        : "fail",
      `${inspected.pages} page(s); text/tables/code/footer checked`,
      { missing: required.filter((needle) => !text.includes(needle)) },
    );
    record(
      "Markdown to PDF no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase4-markdown-to-pdf.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Markdown to PDF", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function acknowledge(page) {
  await page
    .getByLabel(/I understand this conversion uses the local APOS service/i)
    .check();
}

async function testPdfToWord(browser) {
  const source = fixture("phase4-report.pdf");
  const before = hash(source);
  const { context, page, errors } = await newToolPage(browser, "pdf-to-word");
  try {
    await upload(page, [source]);
    const convert = page.getByRole("button", { name: "Convert to Word", exact: true });
    await convert.waitFor({ timeout: 30_000 });
    record(
      "PDF to Word disclosure gate",
      (await convert.isDisabled()) ? "pass" : "fail",
      "convert button is disabled before acknowledging the local service",
    );
    await acknowledge(page);
    await convert.click();
    const docxPath = await waitDownloadAndSave(
      page,
      "link",
      /Download file/i,
      output("pdf-to-word.docx"),
    );
    const inspected = inspect("docx", docxPath);
    record(
      "PDF to Word editable DOCX",
      inspected.paragraphs > 0 &&
        inspected.tables >= 2 &&
        inspected.images >= 1 &&
        inspected.text.includes("APOS Quarterly Report") &&
        inspected.text.includes("Summary")
        ? "pass"
        : "fail",
      `${inspected.paragraphs} paragraphs, ${inspected.tables} tables, ${inspected.images} images`,
    );
    record(
      "PDF to Word source untouched",
      hash(source) === before ? "pass" : "fail",
      "source fixture hash unchanged",
    );
    record(
      "PDF to Word no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase4-pdf-to-word.png"),
      fullPage: true,
    });
  } catch (error) {
    record("PDF to Word", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testPdfToExcel(browser) {
  const { context, page, errors } = await newToolPage(browser, "pdf-to-excel");
  try {
    await upload(page, [fixture("phase4-table.pdf")]);
    await page
      .getByRole("button", { name: "Convert to Excel", exact: true })
      .waitFor({ timeout: 30_000 });
    await acknowledge(page);
    await page.getByRole("button", { name: "Convert to Excel", exact: true }).click();
    const xlsxPath = await waitDownloadAndSave(
      page,
      "link",
      /Download file/i,
      output("pdf-to-excel.xlsx"),
    );
    const inspected = inspect("xlsx", xlsxPath);
    const first = inspected.data["P1 T1"];
    const sample = first.sample;
    record(
      "PDF to Excel editable XLSX",
      inspected.sheetCount === 3 &&
        inspected.sheets.includes("Summary") &&
        sample[1][0] === "North" &&
        sample[1][1] === 120 &&
        sample[1][2] === 1240.5 &&
        sample[1][3] === 0.185 &&
        sample[1][4] === "00123" &&
        first.numberFormats[2] === "$#,##0.00"
        ? "pass"
        : "fail",
      `sheets ${inspected.sheets.join(", ")}; row ${JSON.stringify(sample[1])}`,
    );

    await page.getByRole("button", { name: "Convert another", exact: true }).click();
    await upload(page, [fixture("sample-3page.pdf")]);
    await acknowledge(page);
    await page.getByRole("button", { name: "Convert to Excel", exact: true }).click();
    const noTables = page.getByText(/No extractable tables/i).first();
    await noTables.waitFor({ timeout: 60_000 });
    record(
      "PDF to Excel no-tables handling",
      "pass",
      "reported no tables instead of producing a misleading workbook",
    );
    record(
      "PDF to Excel no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
  } catch (error) {
    record("PDF to Excel", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testPdfToPowerPoint(browser) {
  const { context, page, errors } = await newToolPage(browser, "pdf-to-powerpoint");
  try {
    await upload(page, [fixture("phase4-report.pdf")]);
    await page
      .getByRole("button", { name: "Convert to PowerPoint", exact: true })
      .waitFor({ timeout: 30_000 });
    await acknowledge(page);
    await page.getByRole("button", { name: "Convert to PowerPoint", exact: true }).click();
    const pptxPath = await waitDownloadAndSave(
      page,
      "link",
      /Download file/i,
      output("pdf-to-powerpoint.pptx"),
    );
    const inspected = inspect("pptx", pptxPath);
    record(
      "PDF to PowerPoint editable PPTX",
      inspected.slides === 3 &&
        inspected.textShapes >= 10 &&
        inspected.pictures >= 1 &&
        inspected.text.includes("APOS Quarterly Report") &&
        inspected.text.includes("Two-column notes")
        ? "pass"
        : "fail",
      `${inspected.slides} slides, ${inspected.textShapes} text shapes, ${inspected.pictures} pictures`,
    );
    record(
      "PDF to PowerPoint no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase4-pdf-to-powerpoint.png"),
      fullPage: true,
    });
  } catch (error) {
    record("PDF to PowerPoint", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testOfficeConditional(browser, officeFixture) {
  const { context, page, errors } = await newToolPage(browser, "office-to-pdf");
  try {
    const body = await page.locator("body").innerText();
    record(
      "Office to PDF conditional state",
      body.includes("Conditional") &&
        /LibreOffice \(soffice\) was not found|LibreOffice is not installed/i.test(body)
        ? "pass"
        : "fail",
      "tool reports the missing LibreOffice prerequisite",
    );
    await upload(page, [officeFixture]);
    const button = page.getByRole("button", { name: "LibreOffice required", exact: true });
    await button.waitFor({ timeout: 30_000 });
    record(
      "Office to PDF no fake conversion",
      (await button.isDisabled()) ? "pass" : "fail",
      "convert control remains disabled with LibreOffice absent",
    );
    record(
      "Office to PDF no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
  } catch (error) {
    record("Office to PDF conditional state", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testInvalidInputs(browser) {
  const { context, page } = await newToolPage(browser, "images-to-pdf");
  try {
    await upload(page, [fixture("sample-3page.pdf")]);
    await page.getByText(/not a supported PNG, JPEG or WebP image/i).waitFor({ timeout: 15_000 });
    record(
      "Images to PDF rejects unsupported input",
      "pass",
      "PDF selected in the image tool produced a clear error",
    );
  } catch (error) {
    record("Images to PDF rejects unsupported input", "fail", error.message);
  } finally {
    await context.close();
  }

  const word = await newToolPage(browser, "pdf-to-word");
  try {
    await upload(word.page, [fixture("phase4-malformed.pdf")]);
    await word.page
      .getByText(/could not be read as a valid PDF|does not contain a valid PDF/i)
      .first()
      .waitFor({ timeout: 15_000 });
    record(
      "Malformed PDF rejected in UI",
      "pass",
      "malformed PDF blocked before local-service upload",
    );
  } catch (error) {
    record("Malformed PDF rejected in UI", "fail", error.message);
  } finally {
    await word.context.close();
  }
}

async function testThemes(browser) {
  const tools = [
    "pdf-to-word",
    "pdf-to-excel",
    "pdf-to-powerpoint",
    "pdf-to-images",
    "images-to-pdf",
    "office-to-pdf",
    "markdown-to-pdf",
  ];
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
          { theme, tool },
        );
      } catch (error) {
        record(`${theme} theme ${tool}`, "fail", error.message, { theme, tool });
      }
    }
    await context.close();
  }
}

async function testResponsive(browser) {
  const tools = [
    "pdf-to-word",
    "pdf-to-excel",
    "pdf-to-powerpoint",
    "pdf-to-images",
    "images-to-pdf",
    "office-to-pdf",
    "markdown-to-pdf",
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
        await page.locator("h1").first().waitFor({ timeout: 20_000 });
        const metrics = await page.evaluate(() => ({
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
        }));
        const overflow =
          Math.max(metrics.scrollWidth, metrics.bodyWidth) - metrics.innerWidth;
        record(
          `Responsive ${tool} ${width}px`,
          overflow <= 1 ? "pass" : "fail",
          overflow <= 1 ? "no horizontal overflow" : `${overflow}px overflow`,
          { width, tool },
        );
        const fileInputs = await page.locator('input[type="file"]').count();
        record(
          `File picker ${tool} ${width}px`,
          fileInputs > 0 ? "pass" : "fail",
          `${fileInputs} file input(s)`,
          { width, tool },
        );
      } catch (error) {
        record(`Responsive ${tool} ${width}px`, "fail", error.message, {
          width,
          tool,
        });
      }
    }
    await context.close();
  }
}

async function testMobileMarkdown(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/markdown-to-pdf`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await page.getByRole("button", { name: "Editor", exact: true }).click();
    await page.getByRole("button", { name: "Generate PDF", exact: true }).click();
    const pdfPath = await waitDownloadAndSave(
      page,
      "button",
      /Download file/i,
      output("mobile-markdown.pdf"),
    );
    const inspected = inspect("pdf", pdfPath);
    record(
      "Mobile Markdown to PDF 390px",
      inspected.pages >= 1 ? "pass" : "fail",
      `${inspected.pages} page(s) generated and downloaded on a mobile viewport`,
    );
  } catch (error) {
    record("Mobile Markdown to PDF 390px", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  if (!existsSync(fixture("phase4-report.pdf"))) {
    execFileSync("node", [path.join(ROOT, "scripts", "verification", "create-phase4-fixtures.mjs")], {
      cwd: ROOT,
      stdio: "inherit",
    });
  }
  if (!existsSync(fixture("phase4-markdown.md"))) {
    writeFileSync(
      fixture("phase4-markdown.md"),
      [
        "# APOS Phase 4 Markdown Fixture",
        "",
        "This fixture tests **bold**, *italic*, `inline code`, lists, tables and fenced code.",
        "",
        "## Table",
        "",
        "| Page | Mode | Tested |",
        "| --- | --- | --- |",
        "| 1 | Browser | Yes |",
        "| 2 | Local service | Yes |",
        "",
        "## Code",
        "",
        "```ts",
        "const result = await renderMarkdownToPdf(source, options);",
        "```",
        "",
        "> APOS keeps this document local.",
        "",
        "1. First item",
        "2. Second item",
        "",
        "---",
        "",
        "End of document.",
      ].join("\n"),
      "utf8",
    );
  }
  if (!existsSync(fixture("sample.jpg")) || !existsSync(fixture("sample.webp"))) {
    execFileSync(
      PYTHON,
      [
        "-c",
        [
          "from PIL import Image",
          "import sys, pathlib",
          "base=pathlib.Path(sys.argv[1])",
          "im=Image.open(base/'sample.png').convert('RGB')",
          "im.save(base/'sample.jpg','JPEG',quality=90)",
          "im.save(base/'sample.webp','WEBP',quality=90)",
        ].join("; "),
        FIXTURES,
      ],
      { cwd: ROOT, stdio: "inherit" },
    );
  }
  let officeFixture = fixture("phase4-office.docx");
  if (!existsSync(officeFixture)) {
    execFileSync(
      PYTHON,
      [
        "-c",
        [
          "from docx import Document",
          "import sys",
          "d=Document()",
          "d.add_heading('APOS Office fixture', level=1)",
          "d.add_paragraph('Conditional Office to PDF test fixture.')",
          "d.save(sys.argv[1])",
        ].join("; "),
        officeFixture,
      ],
      { cwd: ROOT, stdio: "inherit" },
    );
  }

  const sourceHashes = new Map(
    [
      "phase4-report.pdf",
      "phase4-table.pdf",
      "phase4-unicode.pdf",
      "phase4-scanned.pdf",
      "phase4-mixed.pdf",
      "sample.png",
      "sample.jpg",
      "sample.webp",
      "phase4-markdown.md",
      "phase4-office.docx",
    ].map((name) => [name, hash(fixture(name))]),
  );

  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    await testPdfToImages(browser);
    await testImagesToPdf(browser);
    await testMarkdownToPdf(browser);
    await testPdfToWord(browser);
    await testPdfToExcel(browser);
    await testPdfToPowerPoint(browser);
    await testOfficeConditional(browser, officeFixture);
    await testInvalidInputs(browser);
    await testThemes(browser);
    await testMobileMarkdown(browser);
    await testResponsive(browser);
  } finally {
    await browser.close();
  }

  for (const [name, before] of sourceHashes) {
    record(
      `Fixture unchanged: ${name}`,
      hash(fixture(name)) === before ? "pass" : "fail",
      "SHA-256 before/after all conversions",
    );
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
