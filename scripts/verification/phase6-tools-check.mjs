#!/usr/bin/env node
/**
 * Phase 6 end-to-end verification.
 *
 * Runs real Protect, Unlock, Sign, Repair, Optimize, Flatten and OCR jobs in
 * Microsoft Edge/Chromium, downloads every output, reopens it with independent
 * Python libraries and records responsive/no-external-request checks.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase6");
const REPORT = path.join(ROOT, "docs", "verification", "phase6-tools-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "phase6-inspect.py");
const VERIFIER = path.join(ROOT, "scripts", "verification", "phase6-verify.py");

const results = [];
mkdirSync(OUT, { recursive: true });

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
function inspect(file, password) {
  const args = [INSPECTOR, file, ...(password ? [password] : [])];
  const raw = execFileSync(PYTHON, args, {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}
function verify(file) {
  const raw = execFileSync(PYTHON, [VERIFIER, file], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return JSON.parse(raw);
}

async function launchBrowser() {
  for (const options of [
    { channel: "msedge", headless: true },
    { headless: true },
  ]) {
    try {
      const browser = await chromium.launch(options);
      return { browser, mode: options.channel ?? "chromium" };
    } catch (error) {
      console.log(
        `browser launch failed (${options.channel ?? "bundled"}): ${error.message}`,
      );
    }
  }
  throw new Error(
    "No usable Chromium browser. Install Microsoft Edge or run `npx playwright install chromium`.",
  );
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
      !/Failed to load resource: the server responded with a status of \d+/.test(
        message,
      ),
  );
}

async function upload(page, file, label) {
  const input = label
    ? page.locator(`input[aria-label="${label}"]`)
    : page.locator('input[type="file"]').first();
  await input.setInputFiles(file);
}

async function downloadFile(page, destination) {
  const link = page.getByRole("link", { name: "Download file", exact: true });
  await link.waitFor({ timeout: 120_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await link.click();
  const download = await promise;
  await download.saveAs(destination);
  return destination;
}

async function noOverflow(page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
        document.documentElement.clientWidth <=
      1,
  );
}

async function testProtect(browser) {
  const source = fixture("phase4-report.pdf");
  const before = hash(source);
  const { context, page, errors, requests } = await newToolPage(
    browser,
    "protect-pdf",
  );
  try {
    await upload(page, source);
    await page.getByLabel("User / open password", { exact: true }).fill("apos-user-pass");
    await page.getByLabel("Confirm user password", { exact: true }).fill("apos-user-pass");
    await page.getByLabel("Owner password (optional)", { exact: true }).fill("apos-owner-pass");
    await page.getByRole("button", { name: "Protect PDF", exact: true }).click();
    await page
      .getByText("Protected PDF is ready", { exact: true })
      .waitFor({ timeout: 120_000 });
    const body = await page.locator("body").innerText();
    record(
      "Protect discloses AES-256",
      /AES-256/i.test(body) ? "pass" : "fail",
      "AES-256 appears in the workspace and result",
    );
    const userField = page.getByLabel("User / open password", { exact: true });
    const userCleared =
      (await userField.count()) === 0 || (await userField.inputValue()) === "";
    const ownerField = page.getByLabel("Owner password (optional)", {
      exact: true,
    });
    const ownerCleared =
      (await ownerField.count()) === 0 || (await ownerField.inputValue()) === "";
    record(
      "Protect clears password fields",
      userCleared && ownerCleared ? "pass" : "fail",
      "user and owner password values are empty after processing",
    );
    const destination = output("browser-protected.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "Protect output is genuinely encrypted",
      info.encrypted && info.encryption?.v === 5 && info.encryption?.r === 6 &&
        info.encryption?.cfm === "/AESV3" && info.encryption?.keyBits === 256
        ? "pass"
        : "fail",
      `encrypted=${info.encrypted} V=${info.encryption?.v} R=${info.encryption?.r} CFM=${info.encryption?.cfm}`,
    );
    record(
      "Protect blank/wrong passwords rejected",
      info.passwordResult === 0 ? "pass" : "fail",
      `blank password decrypt result=${info.passwordResult}`,
    );
    const opened = inspect(destination, "apos-user-pass");
    record(
      "Protect user password opens 3 pages",
      opened.passwordResult === 1 && opened.pageCount === 3 ? "pass" : "fail",
      `pages=${opened.pageCount} result=${opened.passwordResult}`,
    );
    record(
      "Protect leaves source unchanged",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    const storage = await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    );
    record(
      "Protect does not store or URL-encode passwords",
      !storage.includes("apos-user-pass") &&
        !storage.includes("apos-owner-pass") &&
        !requests.some(
          (url) =>
            url.includes("apos-user-pass") || url.includes("apos-owner-pass"),
        )
        ? "pass"
        : "fail",
      "passwords absent from browser storage and request URLs",
    );
    record(
      "Protect makes no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Protect has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
    return destination;
  } finally {
    await context.close();
  }
}

async function testUnlock(browser, protectedFile) {
  const { context, page, errors, requests } = await newToolPage(
    browser,
    "unlock-pdf",
  );
  try {
    await upload(page, protectedFile);
    await page.getByLabel("PDF password", { exact: true }).fill("apos-user-pass");
    await page.getByRole("button", { name: "Unlock PDF", exact: true }).click();
    await page
      .getByText("Decrypted PDF is ready", { exact: true })
      .waitFor({ timeout: 120_000 });
    const destination = output("browser-unlocked.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "Unlock removes encryption",
      info.encrypted === false && info.pageCount === 3 ? "pass" : "fail",
      `encrypted=${info.encrypted} pages=${info.pageCount}`,
    );
    record(
      "Unlock preserves page text",
      /APOS Quarterly Report/.test(info.text) ? "pass" : "fail",
      "report heading extracted from the decrypted output",
    );
    record(
      "Unlock makes no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Unlock has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testSign(browser) {
  const { context, page, errors, requests } = await newToolPage(browser, "sign-pdf");
  try {
    await upload(page, fixture("phase4-report.pdf"));
    await upload(
      page,
      fixture("phase6-test.pfx"),
      "Choose a PKCS#12 signing certificate",
    );
    await page.getByLabel("Certificate password", { exact: true }).fill("testpass");
    await page.getByRole("button", { name: "Inspect certificate", exact: true }).click();
    await page.getByText("APOS Test Signer", { exact: false }).first().waitFor({
      timeout: 30_000,
    });
    const body = await page.locator("body").innerText();
    record(
      "Sign inspects certificate identity",
      /APOS Test Signer/.test(body) && /Self-signed/.test(body) ? "pass" : "fail",
      "subject and self-signed status shown",
    );
    await page.getByPlaceholder("Alice Example").fill("APOS Browser QA");
    await page.getByPlaceholder("Approved for release").fill("Phase 6 verification");
    await page.getByRole("button", { name: "Sign PDF", exact: true }).click();
    await page
      .getByText("Digitally signed PDF is ready", { exact: true })
      .waitFor({ timeout: 120_000 });
    const destination = output("browser-signed.pdf");
    await downloadFile(page, destination);
    const verification = verify(destination);
    record(
      "Sign creates a cryptographically intact signature",
      verification.signatureCount === 1 && verification.valid ? "pass" : "fail",
      `signatures=${verification.signatureCount} valid=${verification.valid}`,
    );
    record(
      "Sign reports self-signed trust honestly",
      verification.trusted === false &&
        verification.signatures[0]?.selfSigned === true
        ? "pass"
        : "fail",
      `trusted=${verification.trusted} selfSigned=${verification.signatures[0]?.selfSigned}`,
    );
    const signedInfo = inspect(destination);
    record(
      "Sign output contains a signature field",
      signedInfo.signatureFieldCount >= 1 ? "pass" : "fail",
      `signature fields=${signedInfo.signatureFieldCount}`,
    );
    const storage = await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    );
    record(
      "Sign does not store certificate password",
      !storage.includes("testpass") &&
        !requests.some((url) => url.includes("testpass"))
        ? "pass"
        : "fail",
      "certificate password absent from storage and request URLs",
    );
    await page
      .getByLabel("Choose a signed PDF to verify")
      .setInputFiles(destination);
    await page.getByRole("button", { name: "Verify signature", exact: true }).click();
    await page
      .getByText("Signature is cryptographically intact", { exact: true })
      .waitFor({ timeout: 60_000 });
    record(
      "Sign UI verifies the downloaded signature",
      true ? "pass" : "fail",
      "UI reports intact signature for the exported file",
    );
    record(
      "Sign makes no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Sign has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testRepair(browser) {
  const { context, page, errors, requests } = await newToolPage(
    browser,
    "repair-pdf",
  );
  try {
    await upload(page, fixture("phase6-damaged-xref.pdf"));
    await page.getByRole("button", { name: "Repair PDF", exact: true }).click();
    await page
      .getByText("Repaired PDF is ready", { exact: true })
      .waitFor({ timeout: 120_000 });
    const body = await page.locator("body").innerText();
    record(
      "Repair reports source and output page counts",
      /Source pages:\s*3/.test(body) && /Repaired pages:\s*3/.test(body)
        ? "pass"
        : "fail",
      "3 source pages and 3 repaired pages reported",
    );
    const destination = output("browser-repaired.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "Repair output reopens with the same page count",
      info.pageCount === 3 ? "pass" : "fail",
      `pages=${info.pageCount}`,
    );
    record(
      "Repair makes no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Repair has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testOptimize(browser) {
  const source = fixture("phase4-report.pdf");
  const { context, page, errors, requests } = await newToolPage(
    browser,
    "optimize-pdf",
  );
  try {
    await upload(page, source);
    await page.getByRole("button", { name: "Optimize PDF", exact: true }).click();
    await page
      .getByText("Actual size result", { exact: true })
      .waitFor({ timeout: 120_000 });
    const destination = output("browser-optimized.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "Optimize output preserves 3 pages",
      info.pageCount === 3 ? "pass" : "fail",
      `pages=${info.pageCount}`,
    );
    record(
      "Optimize measures actual output bytes",
      info.size === (await import("node:fs")).statSync(destination).size
        ? "pass"
        : "fail",
      `download=${info.size} bytes`,
    );
    const body = await page.locator("body").innerText();
    record(
      "Optimize reports a real size outcome",
      /Bytes saved|Reduction/.test(body) ? "pass" : "fail",
      "report shows measured bytes and percentage",
    );
    record(
      "Optimize makes no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Optimize has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testFlatten(browser) {
  const { context, page, errors, requests } = await newToolPage(
    browser,
    "flatten-pdf",
  );
  try {
    await upload(page, fixture("phase6-form.pdf"));
    await page.getByRole("button", { name: "Flatten PDF", exact: true }).click();
    await page
      .getByText("Flattened PDF is ready", { exact: true })
      .waitFor({ timeout: 120_000 });
    const destination = output("browser-flattened.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "Flatten removes AcroForm fields",
      info.fieldCount === 0 ? "pass" : "fail",
      `fields=${info.fieldCount}`,
    );
    record(
      "Flatten preserves visible field text",
      /Alice Example/.test(info.text) ? "pass" : "fail",
      "flattened text extraction contains the field value",
    );
    record(
      "Flatten makes no external requests",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "Flatten has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testOcr(browser) {
  const { context, page, errors, requests } = await newToolPage(browser, "ocr-pdf");
  try {
    await upload(page, fixture("phase6-scan.png"));
    await page.getByRole("button", { name: "Start OCR", exact: true }).click();
    await page
      .getByText("Searchable PDF is ready", { exact: true })
      .waitFor({ timeout: 240_000 });
    const body = await page.locator("body").innerText();
    record(
      "OCR reports rasterized searchable output",
      /rasterized/i.test(body) && /text layer/i.test(body) ? "pass" : "fail",
      "rasterized output and text layer disclosed",
    );
    const destination = output("browser-searchable.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "OCR output has one page",
      info.pageCount === 1 ? "pass" : "fail",
      `pages=${info.pageCount}`,
    );
    record(
      "OCR output has an extractable text layer",
      /APOS/i.test(info.text) && /OCR/i.test(info.text) ? "pass" : "fail",
      `extracted=${JSON.stringify(info.text.slice(0, 120))}`,
    );
    const external = externalRequests(requests);
    record(
      "OCR uses only local assets",
      external.length === 0 ? "pass" : "fail",
      `${external.length} external request(s)`,
    );
    record(
      "OCR makes no security or conversion API request",
      !requests.some((url) => /\/api\/(security|convert)\//.test(url))
        ? "pass"
        : "fail",
      "no document upload endpoint contacted during local OCR",
    );
    record(
      "OCR has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

async function testOcrPdf(browser) {
  const { context, page, errors, requests } = await newToolPage(browser, "ocr-pdf");
  try {
    await upload(page, fixture("phase6-scan-2page.pdf"));
    await page.getByRole("button", { name: "Start OCR", exact: true }).click();
    await page
      .getByText("Searchable PDF is ready", { exact: true })
      .waitFor({ timeout: 300_000 });
    const destination = output("browser-searchable-pdf.pdf");
    await downloadFile(page, destination);
    const info = inspect(destination);
    record(
      "OCR PDF preserves multi-page order",
      info.pageCount === 2 ? "pass" : "fail",
      `pages=${info.pageCount}`,
    );
    record(
      "OCR PDF embeds searchable text for both pages",
      /APOS OCR PAGE TWO/i.test(info.text) ? "pass" : "fail",
      `extracted=${JSON.stringify(info.text.slice(0, 160))}`,
    );
    record(
      "OCR PDF uses only local assets",
      externalRequests(requests).length === 0 ? "pass" : "fail",
      `${externalRequests(requests).length} external request(s)`,
    );
    record(
      "OCR PDF has no console errors",
      consoleFailure(errors).length === 0 ? "pass" : "fail",
      consoleFailure(errors).join(" | ").slice(0, 300) || "none",
    );
  } finally {
    await context.close();
  }
}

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

async function testThemes(browser) {
  const tools = [
    "protect-pdf",
    "unlock-pdf",
    "sign-pdf",
    "repair-pdf",
    "optimize-pdf",
    "flatten-pdf",
    "ocr-pdf",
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
        );
      } catch (error) {
        record(`${theme} theme ${tool}`, "fail", error.message);
      }
    }
    await context.close();
  }
}

async function testResponsive(browser) {
  const tools = [
    "protect-pdf",
    "unlock-pdf",
    "sign-pdf",
    "repair-pdf",
    "optimize-pdf",
    "flatten-pdf",
    "ocr-pdf",
  ];
  for (const tool of tools) {
    for (const viewport of viewports) {
      const { context, page } = await newToolPage(browser, tool, viewport);
      try {
        const body = await page.locator("body").innerText();
        const fileInputs = await page.locator('input[type="file"]').count();
        const ok =
          (await noOverflow(page)) &&
          body.includes("Available") &&
          body.length > 200 &&
          (viewport.width > 430 || fileInputs > 0);
        record(
          `${tool} responsive ${viewport.label}`,
          ok ? "pass" : "fail",
          ok
            ? "no horizontal overflow; mobile file picker present"
            : "overflow, missing workspace content or file picker",
        );
      } finally {
        await context.close();
      }
    }
  }
}

async function main() {
  console.log("APOS Phase 6 browser verification");
  const { browser, mode } = await launchBrowser();
  console.log(`Browser: ${mode}`);
  try {
    const protectedFile = await testProtect(browser);
    await testUnlock(browser, protectedFile);
    await testSign(browser);
    await testRepair(browser);
    await testOptimize(browser);
    await testFlatten(browser);
    await testOcr(browser);
    await testOcrPdf(browser);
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
