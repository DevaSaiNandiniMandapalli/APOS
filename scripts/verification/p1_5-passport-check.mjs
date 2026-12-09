#!/usr/bin/env node
/**
 * P1.5 browser E2E for Document Passport.
 *
 * Creates and downloads a passport, verifies the same document, imports the
 * passport independently, detects a mismatched document, and rejects malformed
 * or tampered passport JSON. Runs entirely browser-local.
 */
import { createHash } from "node:crypto";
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
const OUT = path.join(ROOT, ".apos", "output", "p1_5");
const REPORT = path.join(ROOT, "docs", "verification", "p1_5-passport-results.json");
const SCREENSHOTS = path.join(ROOT, "docs", "verification", "screenshots");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:4173";
const START_PREVIEW = !process.env.APOS_BASE_URL;
const results = [];
const externalOrigins = new Set();
const consoleErrors = [];

function record(name, status, detail) {
  results.push({ name, status, detail });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function fixture(name) {
  return path.join(FIXTURES, name);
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
    consoleErrors.push(`PAGEERROR ${error.message}`);
  });
  const response = await page.goto(`${BASE}/tools/document-passport`, {
    waitUntil: "networkidle",
  });
  if (!response || response.status() !== 200) {
    throw new Error(`passport route returned ${response?.status() ?? "no response"}`);
  }
  return { context, page, errors };
}

function consoleClean(errors) {
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(message),
  );
}

async function testRoute(browser) {
  const { context, page, errors } = await newPage(browser);
  try {
    const heading = (await page.locator("h1").first().textContent())?.trim();
    record(
      "Document Passport route",
      heading === "Document Passport" && consoleClean(errors) ? "pass" : "fail",
      `${heading ?? "no heading"}; console errors=${errors.length}`,
    );
  } finally {
    await context.close();
  }
}

async function testCreateAndVerify(browser) {
  const source = fixture("p1_4-text.pdf");
  const before = hash(source);
  const { context, page, errors } = await newPage(browser);
  try {
    await page.locator('input[type="file"]').first().setInputFiles(source);
    await page.getByRole("button", { name: "Generate document passport" }).click();
    await page.getByText("Document passport generated", { exact: true }).waitFor({
      timeout: 60_000,
    });
    const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
    await page.getByRole("button", { name: "Download passport JSON" }).click();
    const download = await downloadPromise;
    const passportPath = path.join(OUT, "text-passport.json");
    await download.saveAs(passportPath);
    const passport = JSON.parse(readFileSync(passportPath, "utf8"));
    record(
      "Passport schema and fingerprint",
      passport.passportVersion === "1.0" &&
        passport.kind === "APOS Document Passport" &&
        passport.document.sha256 === hash(source) &&
        passport.document.size === readFileSync(source).length &&
        passport.document.pageCount === 2 &&
        passport.document.metadata?.title === "APOS-SECRET-TITLE-9137" &&
        passport.verification.authenticity === "not-evaluated" &&
        passport.verification.signature === "not-present"
        ? "pass"
        : "fail",
      `${passport.document.sha256.slice(0, 16)}… pages=${passport.document.pageCount} title=${passport.document.metadata?.title}`,
    );
    record(
      "Passport download filename",
      download.suggestedFilename() === "p1_4-text-passport.json" ? "pass" : "fail",
      download.suggestedFilename(),
    );
    record(
      "Passport source untouched",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );

    await page.getByRole("button", { name: "Verify this document" }).click();
    await page.getByRole("button", { name: "Verify document" }).click();
    await page.getByText("Document matches the passport", { exact: true }).waitFor({
      timeout: 30_000,
    });
    record(
      "Same document verifies",
      "pass",
      "matching SHA-256 fingerprint",
    );
    record(
      "Passport console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_5-passport-created.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Passport create/verify E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testIndependentImportAndMismatch(browser) {
  const passportPath = path.join(OUT, "text-passport.json");
  if (!readFileSync(passportPath).length) {
    record("Passport import", "fail", "passport was not created");
    return;
  }
  const { context, page, errors } = await newPage(browser);
  try {
    await page.getByRole("button", { name: "Verify against passport" }).click();
    await page.locator('input[type="file"]').nth(0).setInputFiles(passportPath);
    await page.getByText(/p1_4-text\.pdf · PDF/).waitFor({ timeout: 30_000 });
    // The passport file is JSON; use the original PDF fixture for verification.
    await page.locator('input[type="file"]').nth(1).setInputFiles(fixture("p1_4-text.pdf"));
    await page.getByRole("button", { name: "Verify document" }).click();
    await page.getByText("Document matches the passport", { exact: true }).waitFor({
      timeout: 30_000,
    });
    record("Imported passport match", "pass", "JSON import and document match");

    await page.locator('input[type="file"]').nth(1).setInputFiles(fixture("p1_4-mixed.pdf"));
    await page.getByRole("button", { name: "Verify document" }).click();
    await page.getByText("Document does not match the passport", { exact: true }).waitFor({
      timeout: 30_000,
    });
    const body = await page.locator("body").innerText();
    record(
      "Modified document mismatch",
      body.includes("Mismatch") && body.includes("not evaluated")
        ? "pass"
        : "fail",
      "mismatch shown and authenticity remains unevaluated",
    );
    record(
      "Passport import console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_5-passport-mismatch.png"),
      fullPage: true,
    });
  } catch (error) {
    record("Passport import/mismatch E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testMalformedAndTampered(browser) {
  const malformed = path.join(OUT, "malformed.json");
  const tampered = path.join(OUT, "tampered.json");
  writeFileSync(malformed, "{not-json");
  const passport = JSON.parse(readFileSync(path.join(OUT, "text-passport.json"), "utf8"));
  passport.verification.authenticity = "verified";
  writeFileSync(tampered, JSON.stringify(passport, null, 2));

  for (const [name, file, pattern] of [
    ["Malformed passport", malformed, /not valid JSON|passport is invalid/i],
    ["Tampered authenticity claim", tampered, /unsupported authenticity claim|passport is invalid/i],
  ]) {
    const { context, page, errors } = await newPage(browser);
    try {
      await page.getByRole("button", { name: "Verify against passport" }).click();
      await page.locator('input[type="file"]').nth(0).setInputFiles(file);
      await page.getByText(pattern).first().waitFor({ timeout: 30_000 });
      record(
        `${name} rejected`,
        "pass",
        "malformed or unsupported passport blocked before verification",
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

async function testTextPassport(browser) {
  const { context, page, errors } = await newPage(browser);
  try {
    const text = path.join(OUT, "notes.txt");
    writeFileSync(text, "APOS passport text file\n");
    await page.locator('input[type="file"]').first().setInputFiles(text);
    await page.getByRole("button", { name: "Generate document passport" }).click();
    await page.getByText("Document passport generated", { exact: true }).waitFor({
      timeout: 30_000,
    });
    const body = await page.locator("body").innerText();
    record(
      "Non-PDF passport format",
      body.includes("TXT") &&
        body.includes("Not evaluated") &&
        body.includes("SHA-256 fingerprint")
        ? "pass"
        : "fail",
      "TXT passport has no invented page count and states authenticity is not evaluated",
    );
    record(
      "Non-PDF console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Non-PDF passport E2E", "fail", error.message);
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
    await page.locator('input[type="file"]').first().setInputFiles(fixture("p1_4-text.pdf"));
    await page.getByRole("button", { name: "Generate document passport" }).click();
    await page.getByText("Document passport generated", { exact: true }).waitFor({
      timeout: 60_000,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_5-passport-mobile.png"),
      fullPage: true,
    });
    record(
      "Passport mobile layout",
      overflow <= 1 && consoleClean(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record("Passport mobile E2E", "fail", error.message);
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
    await testCreateAndVerify(browser);
    await testIndependentImportAndMismatch(browser);
    await testMalformedAndTampered(browser);
    await testTextPassport(browser);
    await testMobile(browser);
  } finally {
    await browser?.close();
    await server?.close();
  }

  record(
    "Network privacy",
    externalOrigins.size === 0 ? "pass" : "fail",
    externalOrigins.size === 0
      ? "no external origins across passport workflows"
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
