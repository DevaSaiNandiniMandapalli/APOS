#!/usr/bin/env node
/**
 * P3.2A browser E2E for PDF to Markdown.
 *
 * Converts real fixtures in Edge/Chromium, downloads the Markdown, verifies the
 * safe preview and independently checks text/tables with pdfplumber/pypdf.
 * No document bytes are uploaded off-origin.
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
const OUT = path.join(ROOT, ".apos", "output", "p3_2");
const REPORT = path.join(ROOT, "docs", "verification", "p3_2-markdown-results.json");
const SCREENSHOTS = path.join(ROOT, "docs", "verification", "screenshots");
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const VERIFIER = path.join(ROOT, "scripts", "verification", "p3_2-independent-verify.py");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:4173";
const START_PREVIEW = !process.env.APOS_BASE_URL;
const results = [];
const externalOrigins = new Set();
const consoleErrors = [];
const pageErrors = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function fixture(name) {
  return path.join(FIXTURES, name);
}

function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function verify(pdf, markdown, minRecall = 0.95) {
  const raw = execFileSync(
    PYTHON,
    [VERIFIER, pdf, markdown, "--min-recall", String(minRecall)],
    {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    },
  );
  return JSON.parse(raw);
}

async function newPage(browser, viewport = { width: 1440, height: 1100 }) {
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
    pageErrors.push(error.message);
  });
  const response = await page.goto(`${BASE}/tools/pdf-to-markdown`, {
    waitUntil: "networkidle",
  });
  if (!response || response.status() !== 200) {
    throw new Error(`PDF to Markdown route returned ${response?.status() ?? "no response"}`);
  }
  return { context, page, errors };
}

function consoleClean(errors) {
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(message),
  );
}

async function waitForOutcome(page, timeout = 120_000) {
  await page.waitForFunction(
    () => {
      const text = document.body.innerText;
      return (
        text.includes("Markdown is ready") ||
        text.includes("Code:") ||
        text.includes("No selectable text")
      );
    },
    undefined,
    { timeout },
  );
  return page.locator("body").innerText();
}

async function convert(
  page,
  file,
  { range, flagHeaders = false, pageMarkers, minRecall = 0.95 } = {},
) {
  const before = hash(file);
  await page.locator('input[type="file"]').first().setInputFiles(file);
  if (range) {
    const input = page.locator('input[placeholder="1-5, 8"]');
    await input.waitFor({ timeout: 30_000 });
    await input.fill(range);
  }
  if (flagHeaders) {
    await page.getByText("Flag repeated headers/footers", { exact: true }).click();
  }
  if (pageMarkers === "visible") {
    await page.getByRole("button", { name: /Visible/ }).click();
  } else if (pageMarkers === "none") {
    await page.getByRole("button", { name: /None/ }).click();
  }
  const button = page.getByRole("button", { name: "Convert to Markdown" });
  if (await button.count()) {
    const started = performance.now();
    await button.click();
    const body = await waitForOutcome(page);
    const durationMs = Math.round(performance.now() - started);
    if (!body.includes("Markdown is ready")) {
      return { ok: false, body, durationMs, before, after: hash(file) };
    }
    const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
    await page.getByRole("link", { name: "Download file" }).click();
    const download = await downloadPromise;
    const outputPath = path.join(
      OUT,
      `${path.basename(file, ".pdf")}-${Date.now()}.md`,
    );
    await download.saveAs(outputPath);
    const markdown = readFileSync(outputPath, "utf8");
    let independent = null;
    if (minRecall > 0) {
      try {
        independent = verify(file, outputPath, minRecall);
      } catch (error) {
        independent = { passed: false, error: String(error), stdout: error.stdout ?? "" };
      }
    }
    return {
      ok: true,
      body,
      downloadName: download.suggestedFilename(),
      outputPath,
      markdown,
      independent,
      durationMs,
      before,
      after: hash(file),
    };
  }
  const body = await waitForOutcome(page);
  return { ok: false, body, before, after: hash(file) };
}

async function testRoute(browser) {
  const { context, page, errors } = await newPage(browser);
  try {
    const heading = (await page.locator("h1").first().textContent())?.trim();
    record(
      "PDF to Markdown route",
      heading === "PDF to Markdown" && consoleClean(errors) ? "pass" : "fail",
      `${heading ?? "no heading"}; console errors=${errors.length}`,
    );
  } finally {
    await context.close();
  }
}

async function testReport(browser) {
  const file = fixture("phase4-report.pdf");
  const { context, page, errors } = await newPage(browser);
  try {
    const result = await convert(page, file);
    const body = result.body;
    const md = result.markdown ?? "";
    const markers = (md.match(/apos:page\s+(\d+)/g) ?? []).length;
    record(
      "Report conversion",
      result.ok &&
        (result.downloadName ?? "").endsWith(".md") &&
        result.before === result.after
        ? "pass"
        : "fail",
      `${result.durationMs ?? "?"} ms; ${md.length} bytes; source unchanged=${result.before === result.after}`,
    );
    record(
      "Report page markers and structure",
      markers === 3 &&
        md.includes("# APOS Quarterly Report") &&
        md.includes("## Summary") &&
        md.includes("| Metric | Value | Change | Status |") &&
        md.includes("Image reference")
        ? "pass"
        : "fail",
      `markers=${markers}; headings/table/image present`,
    );
    record(
      "Report independent verification",
      result.independent?.passed ? "pass" : "fail",
      `token recall=${result.independent?.tokenRecall ?? "?"}; tables=${result.independent?.checks?.tableCellsFound ?? "?"}`,
    );
    record(
      "Report preview",
      body.includes("Markdown preview") && body.includes("Safe preview")
        ? "pass"
        : "fail",
      "safe preview visible",
    );
    record(
      "Report console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p3_2-report.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Report conversion E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testLists(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p3_2-lists.pdf"));
    const md = result.markdown ?? "";
    record(
      "Lists",
      result.ok &&
        md.includes("- First bullet item") &&
        md.includes("1. First numbered item") &&
        md.includes("2. Second numbered item") &&
        md.includes("  - Nested child item")
        ? "pass"
        : "fail",
      "ordered, unordered and nested lists",
    );
    record(
      "Lists independent verification",
      result.independent?.passed ? "pass" : "fail",
      `token recall=${result.independent?.tokenRecall ?? "?"}`,
    );
  } catch (error) {
    record("Lists E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testLinks(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p3_2-links.pdf"));
    const md = result.markdown ?? "";
    record(
      "Safe links",
      result.ok &&
        md.includes("[APOS documentation link](https://example.com/apos-docs)") &&
        md.includes("[Email the APOS team](mailto:team@example.com)") &&
        !md.includes("](javascript:") &&
        !md.includes("](data:")
        ? "pass"
        : "fail",
      "https/mailto preserved; unsafe schemes dropped",
    );
  } catch (error) {
    record("Links E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testInjection(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p3_2-injection.pdf"));
    const md = result.markdown ?? "";
    record(
      "Injection escaping",
      result.ok &&
        md.includes("&lt;script&gt;") &&
        !md.includes("<script>") &&
        !/(^|[^\\])\]\((?:javascript|data):/i.test(md)
        ? "pass"
        : "fail",
      "HTML escaped; unsafe links not generated",
    );
  } catch (error) {
    record("Injection E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testUnicode(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("phase4-unicode.pdf"));
    const md = result.markdown ?? "";
    record(
      "Unicode",
      result.ok &&
        md.includes("Café") &&
        md.includes("Ελληνικά") &&
        md.includes("Кириллица") &&
        md.includes("€25.00")
        ? "pass"
        : "fail",
      "accented Latin, Greek, Cyrillic and currency preserved",
    );
    record(
      "Unicode independent verification",
      result.independent?.passed ? "pass" : "fail",
      `token recall=${result.independent?.tokenRecall ?? "?"}`,
    );
  } catch (error) {
    record("Unicode E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testTables(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("phase4-table.pdf"));
    const md = result.markdown ?? "";
    record(
      "Simple tables",
      result.ok &&
        md.includes("| Region | Units | Revenue | Margin % | Reference |") &&
        md.includes("| North | 120 | $1,240.50 |") &&
        md.includes("| Product | Qty | Price |")
        ? "pass"
        : "fail",
      "ruled tables converted; cells preserved",
    );
    record(
      "Table independent verification",
      result.independent?.passed ? "pass" : "fail",
      `token recall=${result.independent?.tokenRecall ?? "?"}; cells=${result.independent?.checks?.tableCellsFound ?? "?"}`,
    );
  } catch (error) {
    record("Tables E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testRotated(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p1_4-rotated.pdf"));
    const md = result.markdown ?? "";
    record(
      "Rotated page",
      result.ok &&
        md.includes("APOS-SECRET-ROTATED-3301") &&
        md.includes("Public rotated content must remain visible.") &&
        result.body.includes("rotated content was normalized")
        ? "pass"
        : "fail",
      "viewport-normalized text and warning",
    );
  } catch (error) {
    record("Rotated E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testComplexColumns(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p3_2-columns-complex.pdf"));
    record(
      "Ambiguous columns warning",
      result.ok && result.body.includes("multiple column-like")
        ? "pass"
        : "fail",
      "three-column-like layout reported instead of false confidence",
    );
  } catch (error) {
    record("Complex columns E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEmptyPage(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p3_2-empty-page.pdf"));
    const md = result.markdown ?? "";
    record(
      "Empty page placeholder",
      result.ok && md.includes("_No extractable text on this page._")
        ? "pass"
        : "fail",
      "empty page reported without failing the document",
    );
  } catch (error) {
    record("Empty page E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testHeaderFooter(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("p3_2-header-footer.pdf"), {
      flagHeaders: true,
    });
    record(
      "Header/footer preserve and flag",
      result.ok &&
        result.markdown?.includes("APOS repeated header") &&
        result.body.includes("Repeated header/footer")
        ? "pass"
        : "fail",
      "content preserved and warning shown",
    );
  } catch (error) {
    record("Header/footer E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testRejections(browser) {
  const scenarios = [
    ["Scanned PDF", "phase4-scanned.pdf", /No selectable text|no-extractable-text/],
    ["Encrypted PDF", "sample-protected.pdf", /password-protected|encrypted-pdf/],
    ["Malformed PDF", "phase4-malformed.pdf", /could not be read|invalid-pdf/],
  ];
  for (const [name, file, pattern] of scenarios) {
    const { context, page, errors } = await newPage(browser);
    try {
      await page.locator('input[type="file"]').first().setInputFiles(fixture(file));
      const convertButton = page.getByRole("button", { name: "Convert to Markdown" });
      if (await convertButton.count()) {
        await convertButton.click();
      }
      const body = await waitForOutcome(page, 60_000);
      record(
        `${name} rejection`,
        pattern.test(body) ? "pass" : "fail",
        body.match(pattern)?.[0] ?? "expected error not shown",
      );
      record(
        `${name} console`,
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no application console errors",
      );
    } catch (error) {
      record(`${name} E2E`, "fail", error.message);
    } finally {
      await context.close();
    }
  }
}

async function testPageRangeAndMarkers(browser) {
  const { context, page } = await newPage(browser);
  try {
    const result = await convert(page, fixture("phase4-report.pdf"), {
      range: "1",
      pageMarkers: "visible",
    });
    const md = result.markdown ?? "";
    record(
      "Page range",
      result.ok &&
        md.includes("## Page 1") &&
        !md.includes("## Page 2") &&
        md.includes("APOS Quarterly Report")
        ? "pass"
        : "fail",
      "single-page selection and visible marker",
    );
  } catch (error) {
    record("Page range E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCancel(browser) {
  const { context, page } = await newPage(browser);
  try {
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles(fixture("phase9-json-300.pdf"));
    const clickPromise = page.getByRole("button", { name: "Convert to Markdown" }).click();
    const cancel = page.getByRole("button", { name: "Cancel" });
    await cancel.waitFor({ timeout: 10_000 });
    await cancel.click();
    await page.getByText("PDF to Markdown was cancelled.", { exact: true }).waitFor({ timeout: 20_000 });
    const body = await page.locator("body").innerText();
    record(
      "Cancellation",
      body.toLowerCase().includes("cancelled") ? "pass" : "fail",
      "conversion stopped and reported cancelled",
    );
    await clickPromise.catch(() => {});
  } catch (error) {
    record("Cancellation E2E", "fail", error.message);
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
    const result = await convert(page, fixture("phase4-report.pdf"));
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    record(
      "Mobile layout",
      result.ok && overflow <= 1 && consoleClean(errors)
        ? "pass"
        : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p3_2-mobile.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Mobile E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testKeyboard(browser) {
  const { context, page } = await newPage(browser);
  try {
    await page.keyboard.press("Tab");
    const focusTag = await page.evaluate(
      () => document.activeElement?.tagName ?? "none",
    );
    record(
      "Keyboard focus",
      focusTag !== "BODY" ? "pass" : "fail",
      `focus reached ${focusTag}`,
    );
  } catch (error) {
    record("Keyboard E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testPerformance(browser) {
  const scenarios = [
    ["3-page performance", "phase4-report.pdf", 2_000],
    ["20-page performance", "phase5-long.pdf", 5_000],
    ["300-page performance", "phase9-json-300.pdf", 30_000],
  ];
  for (const [name, file, budget] of scenarios) {
    const { context, page } = await newPage(browser);
    try {
      const result = await convert(page, fixture(file), { minRecall: 0 });
      record(
        name,
        result.ok && result.durationMs <= budget ? "pass" : "fail",
        `${result.durationMs ?? "?"} ms (target <= ${budget} ms)`,
      );
    } catch (error) {
      record(name, "fail", error.message);
    } finally {
      await context.close();
    }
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
    await testReport(browser);
    await testLists(browser);
    await testLinks(browser);
    await testInjection(browser);
    await testUnicode(browser);
    await testTables(browser);
    await testRotated(browser);
    await testComplexColumns(browser);
    await testEmptyPage(browser);
    await testHeaderFooter(browser);
    await testRejections(browser);
    await testPageRangeAndMarkers(browser);
    await testCancel(browser);
    await testMobile(browser);
    await testKeyboard(browser);
    await testPerformance(browser);

    record(
      "Network privacy",
      externalOrigins.size === 0 ? "pass" : "fail",
      externalOrigins.size === 0
        ? "no external origins during conversion or preview"
        : [...externalOrigins].join(", "),
    );
    record(
      "Console error sweep",
      consoleClean(consoleErrors) && pageErrors.length === 0 ? "pass" : "fail",
      consoleClean(consoleErrors) && pageErrors.length === 0
        ? "no application page errors or console errors"
        : [...consoleErrors.slice(0, 2), ...pageErrors.slice(0, 2)].join(" | "),
    );
  } finally {
    await browser?.close();
    await server?.close();
  }

  const failed = results.filter((item) => item.status !== "pass");
  const report = {
    date: new Date().toISOString(),
    base: BASE,
    environment: {
      platform: process.platform,
      node: process.version,
      browser: "Playwright Chromium/Edge",
    },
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
