#!/usr/bin/env node
/**
 * Phase 5 end-to-end verification.
 *
 * Runs the real APOS editor/organizer UI in Edge, downloads every output and
 * reopens it with pypdf/python. Also covers responsive widths, themes, mobile
 * editing and source-file preservation.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase5");
const REPORT = path.join(ROOT, "docs", "verification", "phase5-tools-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "phase5-inspect.py");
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
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));
  await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
  return { context, page, errors };
}

async function upload(page, file) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

async function downloadPdf(page, file, timeout = 120_000) {
  const button = page.getByRole("button", { name: "Download PDF", exact: true });
  await button.waitFor({ timeout });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await button.click();
  const download = await promise;
  await download.saveAs(file);
  return file;
}

function noConsoleErrors(errors) {
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(
      message,
    ),
  );
}

async function testTextEditor(browser) {
  const source = fixture("phase5-rotated.pdf");
  const before = hash(source);
  const { context, page, errors } = await newToolPage(browser, "edit-pdf-text");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Add text", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Add text", exact: true }).click();
    const overlay = page.locator('[aria-label^="Text overlay"]');
    await overlay.waitFor({ timeout: 15_000 });
    await page.getByRole("textbox", { name: "Overlay text", exact: true }).fill("APOS overlay test");
    const beforeBox = await overlay.boundingBox();
    if (beforeBox) {
      await page.mouse.move(beforeBox.x + beforeBox.width / 2, beforeBox.y + beforeBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(beforeBox.x + beforeBox.width / 2 + 36, beforeBox.y + beforeBox.height / 2 + 28);
      await page.mouse.up();
    }
    const afterBox = await overlay.boundingBox();
    record(
      "Text overlay drag",
      beforeBox && afterBox && Math.abs(afterBox.x - beforeBox.x) > 15 && Math.abs(afterBox.y - beforeBox.y) > 10
        ? "pass"
        : "fail",
      `moved (${Math.round((afterBox?.x ?? 0) - (beforeBox?.x ?? 0))}, ${Math.round((afterBox?.y ?? 0) - (beforeBox?.y ?? 0))}) px`,
    );

    const widthBefore = afterBox?.width ?? 0;
    const handle = page.locator('[aria-label="Resize text overlay"]');
    const handleBox = await handle.boundingBox();
    if (handleBox) {
      await page.mouse.move(handleBox.x + 4, handleBox.y + 4);
      await page.mouse.down();
      await page.mouse.move(handleBox.x + 40, handleBox.y + 30);
      await page.mouse.up();
    }
    const resizedBox = await overlay.boundingBox();
    record(
      "Text overlay resize",
      resizedBox && resizedBox.width > widthBefore + 10 ? "pass" : "fail",
      `width ${Math.round(widthBefore)} → ${Math.round(resizedBox?.width ?? 0)} px`,
    );

    await page.getByRole("button", { name: "Delete", exact: true }).click();
    record("Text overlay delete", (await overlay.count()) === 0 ? "pass" : "fail", "overlay removed from the page");
    await page.getByLabel("Undo").click();
    record("Text overlay undo", (await overlay.count()) === 1 ? "pass" : "fail", "undo restored the overlay");
    await page.getByLabel("Redo").click();
    record("Text overlay redo", (await overlay.count()) === 0 ? "pass" : "fail", "redo removed it again");
    await page.getByLabel("Undo").click();

    await page.getByRole("button", { name: "Export edited PDF", exact: true }).click();
    const pdf = await downloadPdf(page, output("text-editor.pdf"));
    const inspected = inspect(pdf);
    record(
      "Text editor export",
      inspected.pageCount === 3 && inspected.text.includes("APOS overlay test") ? "pass" : "fail",
      `${inspected.pageCount} pages; overlay text found`,
    );
    record("Text editor source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Text editor no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase5-text-editor.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Text editor", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testWatermark(browser) {
  const { context, page, errors } = await newToolPage(browser, "watermark-pdf");
  try {
    await upload(page, fixture("phase4-report.pdf"));
    await page.getByRole("textbox", { name: "Watermark text", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("textbox", { name: "Watermark text", exact: true }).fill("DRAFT COPY");
    await page.getByRole("button", { name: "Export watermarked PDF", exact: true }).click();
    const textPdf = await downloadPdf(page, output("watermark-text.pdf"));
    const textInspected = inspect(textPdf);
    const counts = textInspected.pages.map((item) => (item.text.match(/DRAFT COPY/g) ?? []).length);
    record(
      "Watermark text all pages",
      textInspected.pageCount === 3 && counts.every((count) => count >= 1) ? "pass" : "fail",
      `${textInspected.pageCount} pages; counts ${counts.join(",")}`,
    );

    await page.getByRole("button", { name: "Process another", exact: true }).click();
    await upload(page, fixture("phase4-report.pdf"));
    await page.getByRole("button", { name: "Image", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Image", exact: true }).click();
    await page.locator('input[type="file"]').setInputFiles(fixture("sample.png"));
    await page.getByText("sample.png").first().waitFor({ timeout: 15_000 });
    await page.getByRole("button", { name: "First page", exact: true }).click();
    await page.getByRole("button", { name: "Export watermarked PDF", exact: true }).click();
    const imagePdf = await downloadPdf(page, output("watermark-image.pdf"));
    const imageInspected = inspect(imagePdf);
    record(
      "Watermark image first page",
      imageInspected.pageCount === 3 &&
        imageInspected.pages[0].images >= 2 &&
        imageInspected.pages[1].images === 0
        ? "pass"
        : "fail",
      `image counts ${imageInspected.pages.map((item) => item.images).join(",")}`,
    );
    record(
      "Watermark no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase5-watermark.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Watermark", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testPageNumbers(browser) {
  const { context, page, errors } = await newToolPage(browser, "page-numbers");
  try {
    await upload(page, fixture("phase5-rotated.pdf"));
    await page.getByLabel("Starting number").waitFor({ timeout: 30_000 });
    await page.getByLabel("Starting number").fill("10");
    await page.locator('input[placeholder="Page "]').fill("Page ");
    await page.getByRole("button", { name: "Export numbered PDF", exact: true }).click();
    const pdf = await downloadPdf(page, output("page-numbers.pdf"));
    const inspected = inspect(pdf);
    const tails = inspected.pages.map((item) => item.text.split("\n").filter(Boolean).at(-1));
    record(
      "Page numbers selected start and rotation",
      inspected.pageCount === 3 &&
        tails.join("|") === "Page 10|Page 11|Page 12" &&
        inspected.pages.map((item) => item.rotation).join(",") === "90,180,270"
        ? "pass"
        : "fail",
      `last lines ${tails.join(" | ")}; rotations ${inspected.pages.map((item) => item.rotation).join(",")}`,
    );
    record(
      "Page numbers no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );

    await page.getByRole("button", { name: "Process another", exact: true }).click();
    await upload(page, fixture("phase5-rotated.pdf"));
    await page.getByLabel("Starting number").waitFor({ timeout: 30_000 });
    await page.getByLabel("Starting number").fill("1");
    await page.locator('input[placeholder="Page "]').fill("");
    await page.getByRole("button", { name: "Custom", exact: true }).click();
    await page.locator('input[placeholder="{n} of {total}"]').fill("P{n}/{total}");
    await page.getByLabel(/Skip cover page/i).check();
    await page.getByRole("button", { name: "Export numbered PDF", exact: true }).click();
    const selected = await downloadPdf(page, output("page-numbers-selected.pdf"));
    const selectedInspected = inspect(selected);
    record(
      "Page numbers custom format and skip cover",
      !selectedInspected.pages[0].text.includes("P1/3") &&
        selectedInspected.pages[1].text.includes("P1/3") &&
        selectedInspected.pages[2].text.includes("P2/3")
        ? "pass"
        : "fail",
      `page 1 has no number; pages 2–3 contain P1/3 and P2/3`,
    );
  } catch (error) {
    record("Page numbers", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testReorder(browser) {
  const { context, page, errors } = await newToolPage(browser, "reorder-pages");
  try {
    await upload(page, fixture("phase4-mixed.pdf"));
    const cards = page.getByTestId("reorder-page-card");
    await cards.first().waitFor({ timeout: 30_000 });
    await cards.first().click();
    await page.getByRole("button", { name: "Move down", exact: true }).click();
    const movedFirst = await cards.first().innerText();
    await page.getByLabel("Undo").click();
    const undoSame = (await cards.first().innerText()).includes("Source 1");
    await page.getByLabel("Redo").click();
    const redoMoved = !(await cards.first().innerText()).includes("Source 1");
    record(
      "Reorder move and undo/redo",
      !movedFirst.includes("Source 1") && undoSame && redoMoved ? "pass" : "fail",
      "move down followed by undo and redo",
    );

    await page.getByRole("button", { name: "Duplicate", exact: true }).click();
    const duplicated = (await cards.count()) === 4;
    await page.getByLabel("Undo").click();
    const undoDuplicated = (await cards.count()) === 3;
    record(
      "Reorder duplicate and undo",
      duplicated && undoDuplicated ? "pass" : "fail",
      `card count 3 → 4 → ${await cards.count()}`,
    );

    await page.getByRole("button", { name: "Clear selection", exact: true }).click();
    await cards.first().click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    const deleted = (await cards.count()) === 2;
    await page.getByLabel("Undo").click();
    record(
      "Reorder delete and undo",
      deleted && (await cards.count()) === 3 ? "pass" : "fail",
      "delete one page, then undo",
    );

    await page.getByRole("button", { name: "Clear selection", exact: true }).click();
    await cards.first().click();
    await page.getByRole("button", { name: "Rotate 90°", exact: true }).click();
    await page.getByRole("button", { name: "Export reordered PDF", exact: true }).click();
    const pdf = await downloadPdf(page, output("reordered.pdf"));
    const inspected = inspect(pdf);
    const sizes = inspected.pages.map((item) => `${Math.round(item.mediaBox.width)}x${Math.round(item.mediaBox.height)}`);
    record(
      "Reorder export order and rotation",
      inspected.pageCount === 3 &&
        sizes.join(",") === "700x400,400x600,300x500" &&
        inspected.pages[0].rotation === 90
        ? "pass"
        : "fail",
      `sizes ${sizes.join(",")}; first rotation ${inspected.pages[0].rotation}`,
    );
    record(
      "Reorder no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
  } catch (error) {
    record("Reorder", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testNup(browser) {
  const { context, page, errors } = await newToolPage(browser, "nup-layout");
  try {
    await upload(page, fixture("phase5-long.pdf"));
    await page.getByRole("button", { name: "4-up", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "4-up", exact: true }).click();
    await page.getByRole("button", { name: "Export N-up PDF", exact: true }).click();
    const four = await downloadPdf(page, output("nup-4.pdf"));
    const fourInspected = inspect(four);
    record(
      "N-up 4 pages per sheet",
      fourInspected.pageCount === 5 &&
        Math.round(fourInspected.pages[0].mediaBox.width) === 842 &&
        Math.round(fourInspected.pages[0].mediaBox.height) === 595
        ? "pass"
        : "fail",
      `${fourInspected.pageCount} sheets, ${Math.round(fourInspected.pages[0].mediaBox.width)}×${Math.round(fourInspected.pages[0].mediaBox.height)}`,
    );

    await page.getByRole("button", { name: "Process another", exact: true }).click();
    await upload(page, fixture("phase5-long.pdf"));
    await page.getByRole("button", { name: "16-up", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "16-up", exact: true }).click();
    await page.getByRole("button", { name: "Export N-up PDF", exact: true }).click();
    const sixteen = await downloadPdf(page, output("nup-16.pdf"));
    const sixteenInspected = inspect(sixteen);
    record(
      "N-up 16-up partial final sheet",
      sixteenInspected.pageCount === 2 &&
        sixteenInspected.pages[0].text.includes("page 1") &&
        sixteenInspected.pages[1].text.includes("page 17")
        ? "pass"
        : "fail",
      `${sixteenInspected.pageCount} sheets; second sheet starts at source page 17`,
    );
    record(
      "N-up no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
    await page.screenshot({
      path: path.join(ROOT, "docs", "verification", "screenshots", "phase5-nup.png"),
      fullPage: true,
    });
  } catch (error) {
    record("N-up", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCrop(browser) {
  const source = fixture("phase5-rotated.pdf");
  const before = hash(source);
  const { context, page, errors } = await newToolPage(browser, "crop-pdf");
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "24 pt", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "24 pt", exact: true }).click();
    await page.getByRole("button", { name: "Export cropped PDF", exact: true }).click();
    const pdf = await downloadPdf(page, output("cropped.pdf"));
    const inspected = inspect(pdf);
    const cropSizes = inspected.pages.map(
      (item) => `${Math.round(item.cropBox.width)}x${Math.round(item.cropBox.height)}`,
    );
    const mediaSizes = inspected.pages.map(
      (item) => `${Math.round(item.mediaBox.width)}x${Math.round(item.mediaBox.height)}`,
    );
    record(
      "Crop rotated pages and preserve MediaBox",
      cropSizes.join(",") === "352x552,552x352,252x452" &&
        mediaSizes.join(",") === "400x600,600x400,300x500"
        ? "pass"
        : "fail",
      `CropBox ${cropSizes.join(",")}; MediaBox ${mediaSizes.join(",")}`,
    );
    record("Crop source untouched", hash(source) === before ? "pass" : "fail", "source SHA-256 unchanged");
    record(
      "Crop no console errors",
      noConsoleErrors(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no console/page errors",
    );
  } catch (error) {
    record("Crop", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testThemes(browser) {
  const tools = [
    "edit-pdf-text",
    "watermark-pdf",
    "page-numbers",
    "reorder-pages",
    "nup-layout",
    "crop-pdf",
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
    "edit-pdf-text",
    "watermark-pdf",
    "page-numbers",
    "reorder-pages",
    "nup-layout",
    "crop-pdf",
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
        record(`Responsive ${tool} ${width}px`, "fail", error.message, { width, tool });
      }
    }
    await context.close();
  }
}

async function testMobileEditor(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/edit-pdf-text`, { waitUntil: "networkidle" });
    await upload(page, fixture("phase3-order.pdf"));
    await page.getByRole("button", { name: "Add text", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Add text", exact: true }).click();
    await page.getByRole("textbox", { name: "Overlay text", exact: true }).fill("Mobile overlay");
    await page.getByRole("button", { name: "Export edited PDF", exact: true }).click();
    const pdf = await downloadPdf(page, output("mobile-editor.pdf"));
    const inspected = inspect(pdf);
    record(
      "Mobile text editor 390px",
      inspected.pageCount === 3 && inspected.text.includes("Mobile overlay")
        ? "pass"
        : "fail",
      `${inspected.pageCount} pages with mobile overlay`,
    );
  } catch (error) {
    record("Mobile text editor 390px", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  if (!existsSync(fixture("phase5-rotated.pdf"))) {
    execFileSync(
      "node",
      [path.join(ROOT, "scripts", "verification", "create-phase5-fixtures.mjs")],
      { cwd: ROOT, stdio: "inherit" },
    );
  }
  const sources = [
    "phase4-report.pdf",
    "phase4-mixed.pdf",
    "phase5-rotated.pdf",
    "phase5-long.pdf",
    "phase3-order.pdf",
    "sample.png",
  ];
  const sourceHashes = new Map(sources.map((name) => [name, hash(fixture(name))]));

  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    await testTextEditor(browser);
    await testWatermark(browser);
    await testPageNumbers(browser);
    await testReorder(browser);
    await testNup(browser);
    await testCrop(browser);
    await testThemes(browser);
    await testMobileEditor(browser);
    await testResponsive(browser);
  } finally {
    await browser.close();
  }

  for (const [name, before] of sourceHashes) {
    record(
      `Fixture unchanged: ${name}`,
      hash(fixture(name)) === before ? "pass" : "fail",
      "SHA-256 before/after all editor operations",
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
