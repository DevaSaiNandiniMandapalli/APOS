#!/usr/bin/env node
/**
 * P1.4 browser end-to-end verification for secure Redact PDF.
 *
 * Drives the real APOS UI, downloads the redacted output, and verifies it with
 * independent pypdf + pypdfium2 + Pillow inspection. No external requests are
 * allowed and source hashes must stay unchanged.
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
const OUT = path.join(ROOT, ".apos", "output", "p1_4");
const REPORT = path.join(ROOT, "docs", "verification", "p1_4-redact-results.json");
const SCREENSHOTS = path.join(ROOT, "docs", "verification", "screenshots");
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "p1_4-inspect-redaction.py");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:4173";
const START_PREVIEW = !process.env.APOS_BASE_URL;
const results = [];
const externalOrigins = new Set();
const consoleErrors = [];

const MARKERS = [
  "APOS-SECRET-ALPHA-9137",
  "APOS-SECRET-BETA-2284",
  "APOS-SECRET-GAMMA-5521",
  "APOS-SECRET-TITLE-9137",
  "APOS-SECRET-AUTHOR-2284",
  "APOS-SECRET-SUBJECT-5521",
  "APOS-SECRET-KEYWORD-7712",
  "APOS-SECRET-NOTE-7712",
  "APOS-SECRET-ATTACHMENT-3344",
  "APOS-SECRET-CREATOR-8899",
  "FORM-SECRET-8899",
  "APOS-SECRET-ROTATED-3301",
];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function fixture(name) {
  return path.join(FIXTURES, name);
}

function inspect(
  source,
  output,
  regions,
  samples,
  { expectMetadata = false, markers = MARKERS } = {},
) {
  const args = [
    INSPECTOR,
    source,
    output,
    "--regions",
    JSON.stringify(regions),
    "--samples",
    JSON.stringify(samples),
    "--markers",
    markers.join(","),
  ];
  if (expectMetadata) args.push("--expect-metadata");
  const raw = execFileSync(PYTHON, args, {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}

async function newPage(browser, viewport = { width: 1440, height: 1200 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("request", (request) => {
    try {
      const url = new URL(request.url());
      if (
        (url.protocol === "http:" || url.protocol === "https:") &&
        url.origin !== BASE
      ) {
        externalOrigins.add(url.origin);
      }
    } catch {
      // Ignore non-URL requests.
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    errors.push(`PAGEERROR ${error.message}`);
    consoleErrors.push(`PAGEERROR ${error.message}`);
  });
  const response = await page.goto(`${BASE}/tools/redact-pdf`, {
    waitUntil: "networkidle",
  });
  if (!response || response.status() !== 200) {
    throw new Error(`redact route returned ${response?.status() ?? "no response"}`);
  }
  return { context, page, errors };
}

async function upload(page, file) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

async function waitForEditor(page) {
  await page.getByText("Pending redactions", { exact: true }).waitFor({
    timeout: 120_000,
  });
  await page.locator(".apos-redact-text-layer span").first().waitFor({
    timeout: 120_000,
  });
}

async function fitView(page) {
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await page.waitForTimeout(150);
}

async function drawRegion(page, pageNumber, rect) {
  await fitView(page);
  const overlay = page.getByLabel(`Draw redaction on page ${pageNumber}`);
  await overlay.waitFor({ timeout: 120_000 });
  await page
    .locator(
      `[aria-label="Draw redaction on page ${pageNumber}"][data-ready="true"]`,
    )
    .waitFor({ timeout: 120_000 });
  const box = await overlay.boundingBox();
  if (!box) throw new Error(`No page ${pageNumber} overlay`);
  await page.mouse.move(box.x + box.width * rect.x, box.y + box.height * rect.y);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width * (rect.x + rect.width),
    box.y + box.height * (rect.y + rect.height),
    { steps: 5 },
  );
  await page.mouse.up();
  await page.waitForTimeout(100);
}

async function selectTextMarker(page, marker) {
  await page.getByRole("button", { name: "Select text" }).click();
  await page.locator(".apos-redact-text-layer span").first().waitFor({
    timeout: 120_000,
  });
  return page.evaluate((text) => {
    const spans = [...document.querySelectorAll(".apos-redact-text-layer span")];
    const span = spans.find((node) => node.textContent?.includes(text));
    if (!span) return false;
    const range = document.createRange();
    range.selectNodeContents(span);
    const selection = window.getSelection();
    if (!selection) return false;
    selection.removeAllRanges();
    selection.addRange(range);
    span.dispatchEvent(
      new MouseEvent("mouseup", { bubbles: true, clientX: 100, clientY: 100 }),
    );
    return true;
  }, marker);
}

async function applyRedaction(page) {
  await page.getByRole("button", { name: "Apply permanent redaction" }).first().click();
  await page.getByRole("dialog").waitFor({ timeout: 10_000 });
  const confirmButton = page
    .getByRole("dialog")
    .getByRole("button", { name: "Apply permanent redaction" });
  const initiallyDisabled = await confirmButton.isDisabled();
  await page
    .getByRole("checkbox", { name: /I understand this permanently removes/ })
    .check();
  const enabled = await confirmButton.isEnabled();
  record(
    "Confirmation gate",
    initiallyDisabled && enabled ? "pass" : "fail",
    `button disabled before=${initiallyDisabled}, enabled after=${enabled}`,
  );
  await confirmButton.click();
  await page.getByRole("heading", { name: "Redacted PDF is ready" }).waitFor({
    timeout: 240_000,
  });
  return page.locator("body").innerText();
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

function consoleClean(errors) {
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(message),
  );
}

function recordInspection(prefix, data, expected) {
  record(
    `${prefix} output structure`,
    data.outputPages === expected.pages &&
      data.outputTextLength === 0 &&
      data.fieldCount === 0 &&
      data.annotationCounts.every((count) => count === 0) &&
      data.attachmentCount === 0 &&
      data.resources.every((item) => item.images === 1 && item.forms === 0) &&
      data.ok
      ? "pass"
      : "fail",
    `${data.outputPages}/${expected.pages} pages, text=${data.outputTextLength}, fields=${data.fieldCount}, annots=${data.annotationCounts.join("/")}, attachments=${data.attachmentCount}`,
  );
  record(
    `${prefix} metadata ${expected.expectMetadata ? "preserved by explicit opt-out" : "removed"}`,
    expected.expectMetadata
      ? Object.keys(data.metadata).length > 0
        ? "pass"
        : "fail"
      : Object.keys(data.metadata).length === 0
        ? "pass"
        : "fail",
    JSON.stringify(data.metadata),
  );
  record(
    `${prefix} sensitive markers absent`,
    data.rawMarkerHits.length === 0 && data.decodedMarkerHits.length === 0
      ? "pass"
      : "fail",
    `raw=${data.rawMarkerHits.join(",") || "none"}; decoded=${data.decodedMarkerHits.join(",") || "none"}`,
  );
  record(
    `${prefix} redacted pixels black`,
    data.pixelChecks.regions.every(
      (item) => item.ok && item.blackRatio >= 0.99 && item.meanRgb.every((value) => value <= 3),
    )
      ? "pass"
      : "fail",
    JSON.stringify(data.pixelChecks.regions),
  );
  record(
    `${prefix} unrelated pixels intact`,
    data.pixelChecks.samples.every((item) => item.ok)
      ? "pass"
      : "fail",
    JSON.stringify(data.pixelChecks.samples),
  );
}

async function testRoute(browser) {
  const { context, page, errors } = await newPage(browser);
  try {
    const heading = (await page.locator("h1").first().textContent())?.trim();
    record(
      "Redact route",
      heading === "Redact PDF" && consoleClean(errors) ? "pass" : "fail",
      `${heading ?? "no heading"}; console errors=${errors.length}`,
    );
  } finally {
    await context.close();
  }
}

async function testTextOnly(browser) {
  const source = fixture("p1_4-text.pdf");
  const before = hash(source);
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, source);
    await waitForEditor(page);
    record(
      "Text fixture text layer",
      (await page.locator(".apos-redact-text-layer span").count()) >= 5
        ? "pass"
        : "fail",
      `${await page.locator(".apos-redact-text-layer span").count()} selectable spans`,
    );
    await drawRegion(page, 1, { x: 0.05, y: 0.04, width: 0.6, height: 0.08 });
    await page.getByRole("button", { name: "Next page" }).click();
    await page.getByLabel("Draw redaction on page 2").waitFor({ timeout: 120_000 });
    await drawRegion(page, 2, { x: 0.05, y: 0.04, width: 0.6, height: 0.08 });
    await page.getByText(/2 regions on pages 1, 2/).waitFor();
    const removeCount = await page
      .getByRole("button", { name: /Remove redaction region/ })
      .count();
    await page.getByRole("button", { name: "Remove redaction region 2" }).click();
    await page.getByText(/1 region on page 1/).waitFor();
    await drawRegion(page, 2, { x: 0.05, y: 0.04, width: 0.6, height: 0.08 });
    await page.getByText(/2 regions on pages 1, 2/).waitFor();
    record(
      "Pending region add/remove",
      removeCount === 2 ? "pass" : "fail",
      `${removeCount} regions listed, removal and re-add recovered 2`,
    );
    const body = await applyRedaction(page);
    record(
      "Source preview hidden after result",
      !body.includes("APOS-SECRET-ALPHA-9137") && !body.includes("APOS-SECRET-BETA-2284")
        ? "pass"
        : "fail",
      "selectable source text no longer present in the document body",
    );
    const output = await downloadPdf(page, path.join(OUT, "text-redacted.pdf"));
    const data = inspect(
      source,
      output,
      [
        { pageNumber: 1, x: 0.05, y: 0.04, width: 0.6, height: 0.08 },
        { pageNumber: 2, x: 0.05, y: 0.04, width: 0.6, height: 0.08 },
      ],
      [
        { label: "public-block-p1", page: 1, x: 0.2, y: 0.38, minMean: 20 },
        { label: "public-block-p2", page: 2, x: 0.2, y: 0.38, minMean: 20 },
      ],
    );
    recordInspection("Text-only", data, { pages: 2 });
    record(
      "Text-only source untouched",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Text-only console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_4-text-result.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Text-only redaction E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testImageOnly(browser) {
  const source = fixture("p1_4-image.pdf");
  const before = hash(source);
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, source);
    await waitForEditor(page);
    await drawRegion(page, 1, { x: 0.11, y: 0.2, width: 0.75, height: 0.09 });
    await applyRedaction(page);
    const output = await downloadPdf(page, path.join(OUT, "image-redacted.pdf"));
    const data = inspect(
      source,
      output,
      [{ pageNumber: 1, x: 0.11, y: 0.2, width: 0.75, height: 0.09 }],
      [{ label: "unrelated-green-block", page: 1, x: 0.15, y: 0.65, minMean: 20 }],
    );
    recordInspection("Image-only", data, { pages: 1 });
    record(
      "Image-only original image objects replaced",
      data.resources.length === 1 && data.resources[0].images === 1
        ? "pass"
        : "fail",
      JSON.stringify(data.resources),
    );
    record(
      "Image-only source untouched",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Image-only console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Image-only redaction E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMixedTextSelectionAndRotation(browser) {
  const source = fixture("p1_4-mixed.pdf");
  const before = hash(source);
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, source);
    await waitForEditor(page);
    const selected = await selectTextMarker(page, "APOS-SECRET-ALPHA-9137");
    await page.getByText(/1 region on page 1/).waitFor({ timeout: 10_000 });
    record(
      "Native text selection marking",
      selected ? "pass" : "fail",
      "selected PDF.js text span converted to one redaction region",
    );
    await page.getByRole("button", { name: "Mark area" }).click();
    await drawRegion(page, 1, { x: 0.04, y: 0.03, width: 0.35, height: 0.1 });
    await page.getByText(/2 regions on page 1/).waitFor();
    await page.getByRole("button", { name: "Next page" }).click();
    await page.getByLabel("Draw redaction on page 2").waitFor({ timeout: 120_000 });
    await drawRegion(page, 2, { x: 0.85, y: 0.05, width: 0.12, height: 0.5 });
    await page.getByText(/3 regions on pages 1, 2/).waitFor();
    await applyRedaction(page);
    const output = await downloadPdf(page, path.join(OUT, "mixed-redacted.pdf"));
    const data = inspect(
      source,
      output,
      [
        { pageNumber: 1, x: 0.05, y: 0.04, width: 0.3, height: 0.08 },
        { pageNumber: 2, x: 0.85, y: 0.05, width: 0.12, height: 0.5 },
      ],
      [
        { label: "public-red-block-p1", page: 1, x: 0.2, y: 0.62, minMean: 20 },
        { label: "public-blue-block-p2", page: 2, x: 0.66, y: 0.25, minMean: 20 },
      ],
    );
    recordInspection("Mixed/rotate", data, { pages: 3 });
    const rotated = data.outputSizes[1];
    record(
      "Rotated page orientation preserved",
      rotated.displayed[0] === 842 &&
        rotated.displayed[1] === 595 &&
        rotated.rotation === 0
        ? "pass"
        : "fail",
      JSON.stringify(rotated),
    );
    record(
      "Mixed source untouched",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Mixed console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Mixed/text-selection redaction E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testRotated(browser) {
  const source = fixture("p1_4-rotated.pdf");
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, source);
    await waitForEditor(page);
    await drawRegion(page, 1, { x: 0.85, y: 0.05, width: 0.12, height: 0.5 });
    await applyRedaction(page);
    const output = await downloadPdf(page, path.join(OUT, "rotated-redacted.pdf"));
    const data = inspect(
      source,
      output,
      [{ pageNumber: 1, x: 0.85, y: 0.05, width: 0.12, height: 0.5 }],
      [{ label: "rotated-public-block", page: 1, x: 0.66, y: 0.25, minMean: 20 }],
    );
    recordInspection("Rotated", data, { pages: 1 });
    const size = data.outputSizes[0];
    record(
      "Rotated page displayed dimensions",
      size.displayed[0] === 842 && size.displayed[1] === 595
        ? "pass"
        : "fail",
      JSON.stringify(size),
    );
    record(
      "Rotated console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Rotated redaction E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMetadataOption(browser) {
  const source = fixture("p1_4-text.pdf");
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, source);
    await waitForEditor(page);
    const metadataCheckbox = page.getByRole("checkbox", {
      name: /Remove document metadata/,
    });
    await metadataCheckbox.uncheck();
    await drawRegion(page, 1, { x: 0.05, y: 0.04, width: 0.6, height: 0.08 });
    await applyRedaction(page);
    const output = await downloadPdf(page, path.join(OUT, "metadata-preserved.pdf"));
    const data = inspect(
      source,
      output,
      [{ pageNumber: 1, x: 0.05, y: 0.04, width: 0.6, height: 0.08 }],
      [{ label: "public-block", page: 1, x: 0.2, y: 0.38, minMean: 20 }],
      {
        expectMetadata: true,
        markers: [
          "APOS-SECRET-ALPHA-9137",
          "APOS-SECRET-BETA-2284",
          "APOS-SECRET-GAMMA-5521",
          "APOS-SECRET-NOTE-7712",
          "APOS-SECRET-ATTACHMENT-3344",
          "FORM-SECRET-8899",
        ],
      },
    );
    recordInspection("Metadata option", data, { pages: 2, expectMetadata: true });
    record(
      "Optional basic metadata copy",
      data.metadata["/Title"] === "APOS-SECRET-TITLE-9137"
        ? "pass"
        : "fail",
      JSON.stringify({ Title: data.metadata["/Title"], Author: data.metadata["/Author"] }),
    );
    record(
      "Metadata option console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Metadata option E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testRejectedInputs(browser) {
  for (const [name, file, pattern] of [
    ["Encrypted", "phase7-encrypted.pdf", /password-protected|encrypted/i],
    ["Malformed", "phase4-malformed.pdf", /valid PDF|could not be read|invalid/i],
    ["XFA", "p1_3-xfa.pdf", /XFA/i],
  ]) {
    const { context, page, errors } = await newPage(browser);
    try {
      await upload(page, fixture(file));
      await page.getByText(pattern).first().waitFor({ timeout: 30_000 });
      const dialogButtons = await page
        .getByRole("button", { name: "Apply permanent redaction" })
        .count();
      record(
        `${name} PDF rejected`,
        dialogButtons === 0 ? "pass" : "fail",
        "error shown; no redaction action available",
      );
      record(
        `${name} console`,
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record(`${name} rejection E2E`, "fail", error.message);
    } finally {
      await context.close();
    }
  }
}

async function testAccessibility(browser) {
  const { context, page, errors } = await newPage(browser);
  try {
    await upload(page, fixture("p1_4-text.pdf"));
    await waitForEditor(page);
    const surfaceLabel = await page
      .getByLabel("Page 1 redaction surface")
      .getAttribute("aria-label");
    await drawRegion(page, 1, { x: 0.05, y: 0.04, width: 0.6, height: 0.08 });
    await page.getByRole("button", { name: "Apply permanent redaction" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const ariaModal = await dialog.getAttribute("aria-modal");
    const labelledBy = await dialog.getAttribute("aria-labelledby");
    await page.keyboard.press("Escape");
    const closed = (await page.getByRole("dialog").count()) === 0;
    record(
      "Redact accessibility",
      surfaceLabel === "Page 1 redaction surface" &&
        ariaModal === "true" &&
        Boolean(labelledBy) &&
        closed &&
        consoleClean(errors)
        ? "pass"
        : "fail",
      `surface label=${surfaceLabel}; aria-modal=${ariaModal}; labelledby=${labelledBy}; escape closed=${closed}`,
    );
  } catch (error) {
    record("Redact accessibility E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMobile(browser) {
  const { context, page, errors } = await newPage(browser, {
    width: 390,
    height: 844,
  });
  try {
    await upload(page, fixture("p1_4-mixed.pdf"));
    await waitForEditor(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_4-mobile.png"),
      fullPage: true,
    });
    record(
      "Redact mobile layout",
      overflow <= 1 && consoleClean(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record("Redact mobile E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(path.dirname(REPORT), { recursive: true });
  mkdirSync(SCREENSHOTS, { recursive: true });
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
    await testRoute(browser);
    await testTextOnly(browser);
    await testImageOnly(browser);
    await testMixedTextSelectionAndRotation(browser);
    await testRotated(browser);
    await testMetadataOption(browser);
    await testRejectedInputs(browser);
    await testAccessibility(browser);
    await testMobile(browser);
  } finally {
    await browser?.close();
    await server?.close();
  }

  record(
    "Network privacy",
    externalOrigins.size === 0 ? "pass" : "fail",
    externalOrigins.size === 0
      ? "no external origins across redaction workflows"
      : [...externalOrigins].join(", "),
  );
  record(
    "Console error sweep",
    consoleClean(consoleErrors) ? "pass" : "fail",
    consoleClean(consoleErrors)
      ? "no application console errors"
      : consoleErrors.slice(0, 3).join(" | "),
  );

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
