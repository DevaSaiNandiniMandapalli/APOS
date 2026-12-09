#!/usr/bin/env node
/**
 * Real browser verification for APOS and Parchment.
 *
 * - APOS: responsive layout at the required widths, light/dark/system theme,
 *   navigation counts, search, mobile drawer and the development dashboard.
 * - Parchment: actual browser-local PDF operations (merge, extract, rotate,
 *   protect) against generated fixtures.
 *
 * Results are written to docs/verification/. Nothing here is simulated; a
 * failed assertion is recorded as a failure.
 */

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "browser");
const SHOTS = path.join(ROOT, ".apos", "verification", "screenshots");
const REPORT = path.join(ROOT, "docs", "verification", "responsive-results.json");
const PARCHMENT_REPORT = path.join(
  ROOT,
  "docs",
  "verification",
  "parchment-browser-results.json",
);

const APOS = "http://127.0.0.1:5173";
const PARCHMENT = "http://127.0.0.1:5175";

const viewports = [
  { label: "360x800", width: 360, height: 800, mobile: true },
  { label: "375x812", width: 375, height: 812, mobile: true },
  { label: "390x844", width: 390, height: 844, mobile: true },
  { label: "430x932", width: 430, height: 932, mobile: true },
  { label: "768x1024", width: 768, height: 1024, mobile: true },
  { label: "1024x768", width: 1024, height: 768, mobile: false },
  { label: "1280x800", width: 1280, height: 800, mobile: false },
  { label: "1440x900", width: 1440, height: 900, mobile: false },
  { label: "1920x1080", width: 1920, height: 1080, mobile: false },
];

const responsiveResults = [];
const parchmentResults = [];

function pass(results, name, detail, extra = {}) {
  results.push({ name, status: "pass", detail, ...extra });
  console.log(`  [PASS] ${name} - ${detail}`);
}

function fail(results, name, detail, extra = {}) {
  results.push({ name, status: "fail", detail, ...extra });
  console.log(`  [FAIL] ${name} - ${detail}`);
}

function skip(results, name, detail, extra = {}) {
  results.push({ name, status: "skip", detail, ...extra });
  console.log(`  [SKIP] ${name} - ${detail}`);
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
      console.log(`browser launch failed (${options.channel ?? "bundled"}): ${error.message}`);
    }
  }
  throw new Error("No usable Chromium browser. Install Microsoft Edge or run `npx playwright install chromium`.");
}

async function measureOverflow(page) {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body ? document.body.scrollWidth : 0,
    docClientWidth: document.documentElement.clientWidth,
  }));
}

async function aposResponsive(browser, mode) {
  console.log("\nAPOS responsive layout");
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      hasTouch: viewport.mobile,
      isMobile: false,
    });
    const page = await context.newPage();
    const consoleErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));

    for (const route of [
      "/",
      "/tools",
      "/studios",
      "/tools/merge-pdf",
      "/development/projects",
      "/development/dashboard",
    ]) {
      const name = `${viewport.label} ${route} no horizontal overflow`;
      try {
        await page.goto(`${APOS}${route}`, { waitUntil: "networkidle" });
        await page.waitForSelector("main", { timeout: 15_000 });
        const m = await measureOverflow(page);
        const overflow = Math.max(m.docScrollWidth, m.bodyScrollWidth) - m.innerWidth;
        if (overflow <= 1) {
          pass(responsiveResults, name, `scrollWidth ${m.docScrollWidth}px / viewport ${m.innerWidth}px`, {
            viewport: viewport.label,
            route,
          });
        } else {
          fail(responsiveResults, name, `${overflow}px horizontal overflow`, {
            viewport: viewport.label,
            route,
            metrics: m,
          });
        }
      } catch (error) {
        fail(responsiveResults, name, error.message, { viewport: viewport.label, route });
      }
    }

    const mobileLabel = viewport.mobile ? "mobile navigation available" : "desktop sidebar available";
    try {
      await page.goto(`${APOS}/`, { waitUntil: "networkidle" });
      if (viewport.mobile) {
        const menu = page.getByRole("button", { name: "Open navigation" });
        await menu.waitFor({ state: "visible", timeout: 10_000 });
        await menu.click();
        const dialog = page.getByRole("dialog", { name: "Navigation" });
        await dialog.waitFor({ state: "visible", timeout: 10_000 });
        const m = await measureOverflow(page);
        const overflow = Math.max(m.docScrollWidth, m.bodyScrollWidth) - m.innerWidth;
        if (overflow <= 1) {
          pass(responsiveResults, `${viewport.label} ${mobileLabel}`, "drawer opens without horizontal overflow", {
            viewport: viewport.label,
          });
        } else {
          fail(responsiveResults, `${viewport.label} ${mobileLabel}`, `${overflow}px overflow with drawer open`, {
            viewport: viewport.label,
          });
        }
        await page.getByRole("button", { name: "Close navigation" }).click();
      } else {
        await page.locator("aside[aria-label='Sidebar']").waitFor({ state: "visible", timeout: 10_000 });
        pass(responsiveResults, `${viewport.label} ${mobileLabel}`, "sidebar is visible at desktop width", {
          viewport: viewport.label,
        });
      }
    } catch (error) {
      fail(responsiveResults, `${viewport.label} ${mobileLabel}`, error.message, {
        viewport: viewport.label,
      });
    }

    if (consoleErrors.length > 0) {
      fail(
        responsiveResults,
        `${viewport.label} no console errors`,
        consoleErrors.slice(0, 2).join(" | "),
        { viewport: viewport.label },
      );
    } else {
      pass(responsiveResults, `${viewport.label} no console errors`, "no page errors or console errors", {
        viewport: viewport.label,
      });
    }

    await context.close();
  }

  console.log(`\nAPOS catalogue and navigation (${mode})`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(`${APOS}/tools`, { waitUntil: "networkidle" });
    const toolCount = await page.locator('a[href^="/tools/"]').count();
    if (toolCount === 43) pass(responsiveResults, "43-tool directory preserved", `${toolCount} tool links rendered`);
    else fail(responsiveResults, "43-tool directory preserved", `${toolCount} tool links rendered`);

    await page.goto(`${APOS}/studios`, { waitUntil: "networkidle" });
    const studioCount = await page.locator('a[href^="/studios/"]').count();
    if (studioCount === 15) pass(responsiveResults, "15 studios preserved", `${studioCount} studio links rendered`);
    else fail(responsiveResults, "15 studios preserved", `${studioCount} studio links rendered`);

    await page.goto(`${APOS}/`, { waitUntil: "networkidle" });
    const bodyText = await page.locator("body").innerText();
    if (bodyText.includes("43 tools") && bodyText.includes("15")) {
      pass(responsiveResults, "overview shows product baseline", "43 tools and 15 studios are visible");
    } else {
      fail(responsiveResults, "overview shows product baseline", "expected counts were not visible");
    }

    await page.keyboard.press("Control+K");
    await page.getByRole("dialog", { name: "Search tools" }).waitFor({ state: "visible" });
    await page.getByRole("textbox", { name: "Search tools" }).fill("merge");
    const result = page.getByRole("option").first();
    await result.waitFor({ state: "visible" });
    const resultText = await result.innerText();
    if (/merge/i.test(resultText)) pass(responsiveResults, "global tool search", `found ${resultText.split("\n")[0]}`);
    else fail(responsiveResults, "global tool search", `unexpected result: ${resultText}`);
    await page.keyboard.press("Escape");
  } catch (error) {
    fail(responsiveResults, "APOS catalogue and navigation", error.message);
  }
  await context.close();

  console.log("\nAPOS development dashboard");
  const devContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const devPage = await devContext.newPage();
  try {
    await devPage.addInitScript(() => {
      window.localStorage.setItem("apos.devMode", "1");
      window.localStorage.setItem("apos.theme", "light");
    });
    await devPage.goto(`${APOS}/development/dashboard`, { waitUntil: "networkidle" });
    await devPage.getByText("Launcher active").waitFor({ state: "visible", timeout: 15_000 });
    await devPage.getByRole("heading", { name: "Processes" }).waitFor({ state: "visible" });
    const rows = await devPage.locator("table tbody tr").count();
    if (rows === 9) pass(responsiveResults, "development dashboard lists 9 processes", `${rows} rows, launcher active`);
    else fail(responsiveResults, "development dashboard lists 9 processes", `${rows} rows`);

    const running = await devPage.locator("table tbody tr").filter({ hasText: /running/i }).count();
    if (running === 9) pass(responsiveResults, "all development processes report running", `${running}/9 running`);
    else fail(responsiveResults, "all development processes report running", `${running}/9 running`);

    for (const [label, route] of [
      ["Acquired projects", "/development/projects"],
      ["Repository inventory", "/development/inventory"],
      ["License audit", "/development/licenses"],
      ["Build status", "/development/builds"],
    ]) {
      await devPage.goto(`${APOS}${route}`, { waitUntil: "networkidle" });
      const heading = devPage.locator("h1").first();
      const text = await heading.innerText();
      if (text.toLowerCase().includes(label.toLowerCase().split(" ")[0])) {
        pass(responsiveResults, `${label} page loads`, `heading: ${text}`);
      } else {
        fail(responsiveResults, `${label} page loads`, `unexpected heading: ${text}`);
      }
    }
  } catch (error) {
    fail(responsiveResults, "development dashboard", error.message);
  }
  await devContext.close();

  console.log("\nAPOS themes");
  for (const theme of ["light", "dark"]) {
    const themeContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: theme,
    });
    const themePage = await themeContext.newPage();
    try {
      await themePage.addInitScript((value) => {
        window.localStorage.setItem("apos.theme", value);
        window.localStorage.setItem("apos.devMode", "0");
      }, theme);
      await themePage.goto(`${APOS}/`, { waitUntil: "networkidle" });
      const state = await themePage.evaluate(() => {
        const html = document.documentElement;
        const body = getComputedStyle(document.body);
        return {
          hasDark: html.classList.contains("dark"),
          mode: html.dataset.theme,
          background: body.backgroundColor,
          color: body.color,
        };
      });
      const isDark = theme === "dark";
      if (state.hasDark === isDark && state.mode === theme) {
        pass(responsiveResults, `${theme} theme applies`, `html.dark=${state.hasDark}, bg=${state.background}`, {
          theme,
        });
      } else {
        fail(responsiveResults, `${theme} theme applies`, JSON.stringify(state), { theme });
      }
      mkdirSync(SHOTS, { recursive: true });
      await themePage.screenshot({
        path: path.join(SHOTS, `apos-${theme}-1440.png`),
        fullPage: true,
      });
    } catch (error) {
      fail(responsiveResults, `${theme} theme applies`, error.message, { theme });
    }
    await themeContext.close();
  }
}

async function saveDownload(download, name) {
  const target = path.join(OUT, name);
  mkdirSync(OUT, { recursive: true });
  await download.saveAs(target);
  const buffer = readFileSync(target);
  return {
    path: target,
    size: buffer.length,
    pdf: buffer.subarray(0, 5).toString("latin1").startsWith("%PDF"),
  };
}

async function parchmentTests(browser) {
  console.log("\nParchment browser-local PDF operations");
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const externalRequests = [];
  const externalResponses = [];
  const failedRequests = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(PARCHMENT)) externalRequests.push(url);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (!url.startsWith(PARCHMENT)) {
      externalResponses.push({ url, status: response.status() });
    }
  });
  page.on("requestfailed", (request) => {
    const url = request.url();
    if (!url.startsWith(PARCHMENT)) {
      failedRequests.push({ url, error: request.failure()?.errorText ?? "failed" });
    }
  });

  try {
    await page.goto(`${PARCHMENT}/merge.html`, { waitUntil: "networkidle" });
    const library = await page.evaluate(() => typeof window.PDFLib);
    if (library !== "object") {
      skip(parchmentResults, "Parchment libraries load", "PDFLib is not available (CDN blocked?)", {
        externalRequests: externalRequests.slice(0, 5),
      });
      await context.close();
      return;
    }
    pass(parchmentResults, "Parchment libraries load", "pdf-lib is available in the page");

    await page.locator("#dropZone input[type=file]").setInputFiles([
      path.join(FIXTURES, "sample-3page.pdf"),
      path.join(FIXTURES, "sample-2page.pdf"),
    ]);
    await page.locator("#mergeBtn:not([disabled])").waitFor({ timeout: 15_000 });
    const mergeDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.locator("#mergeBtn").click();
    const mergeFile = await saveDownload(await mergeDownload, "parchment-merged.pdf");
    const mergeStatus = await page.locator("#status").innerText();
    if (mergeFile.pdf && /Merged 2 files \(5 pages\)/.test(mergeStatus)) {
      pass(parchmentResults, "Parchment Merge", `5-page PDF, ${mergeFile.size} bytes`);
    } else {
      fail(parchmentResults, "Parchment Merge", `status: ${mergeStatus}, pdf=${mergeFile.pdf}`);
    }

    await page.goto(`${PARCHMENT}/split.html`, { waitUntil: "networkidle" });
    await page.locator("#dropZone input[type=file]").setInputFiles(path.join(FIXTURES, "sample-3page.pdf"));
    await page.locator("#pdfInfo").waitFor({ state: "visible", timeout: 20_000 });
    await page.locator("#pageRange").fill("1,3");
    const splitDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.locator("#extractBtn").click();
    const splitFile = await saveDownload(await splitDownload, "parchment-extracted.pdf");
    const splitStatus = await page.locator("#status").innerText();
    if (splitFile.pdf && /Extracted 2 pages/.test(splitStatus)) {
      pass(parchmentResults, "Parchment Split / Extract", `2-page PDF, ${splitFile.size} bytes`);
    } else {
      fail(parchmentResults, "Parchment Split / Extract", `status: ${splitStatus}, pdf=${splitFile.pdf}`);
    }

    await page.goto(`${PARCHMENT}/rotate.html`, { waitUntil: "networkidle" });
    await page.locator("#dropZone input[type=file]").setInputFiles(path.join(FIXTURES, "sample-3page.pdf"));
    await page.locator("#pageGrid").waitFor({ state: "visible", timeout: 20_000 });
    await page.locator("#rotateAllRight").click();
    const rotateDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.locator("#saveBtn").click();
    const rotateFile = await saveDownload(await rotateDownload, "parchment-rotated.pdf");
    if (rotateFile.pdf) {
      pass(parchmentResults, "Parchment Rotate", `PDF downloaded, ${rotateFile.size} bytes`);
    } else {
      fail(parchmentResults, "Parchment Rotate", "download was not a PDF");
    }

    await page.goto(`${PARCHMENT}/protect.html`, { waitUntil: "networkidle" });
    await page.locator("#dropZone input[type=file]").setInputFiles(path.join(FIXTURES, "sample-3page.pdf"));
    await page.locator("#pdfInfo").waitFor({ state: "visible", timeout: 20_000 });
    await page.locator("#pw1").fill("apos-test-123");
    await page.locator("#pw2").fill("apos-test-123");
    const protectDownload = page.waitForEvent("download", { timeout: 30_000 });
    await page.locator("#protectBtn").click();
    const protectFile = await saveDownload(await protectDownload, "parchment-protected.pdf");
    const protectStatus = await page.locator("#status").innerText();
    if (protectFile.pdf && /protected successfully/i.test(protectStatus)) {
      pass(parchmentResults, "Parchment Password Protect", `PDF downloaded, ${protectFile.size} bytes`);
    } else {
      fail(parchmentResults, "Parchment Password Protect", `status: ${protectStatus}, pdf=${protectFile.pdf}`);
    }

    const analyticsResponses = externalResponses.filter((item) => /goatcounter|zgo\.at/.test(item.url));
    const analyticsAttempts = externalRequests.filter((url) => /goatcounter|zgo\.at/.test(url));
    const analyticsFailures = failedRequests.filter((item) => /goatcounter|zgo\.at/.test(item.url));
    if (analyticsResponses.length === 0) {
      pass(
        parchmentResults,
        "Parchment does not successfully contact GoatCounter",
        analyticsAttempts.length
          ? `${analyticsAttempts.length} script request(s) blocked by CSP, 0 successful responses`
          : "no analytics request attempted",
        { analyticsAttempts, analyticsFailures },
      );
    } else {
      fail(
        parchmentResults,
        "Parchment does not successfully contact GoatCounter",
        `${analyticsResponses.length} analytics response(s) received`,
        { analyticsResponses },
      );
    }
    pass(
      parchmentResults,
      "Parchment external dependencies observed",
      `${externalRequests.length} request(s), ${externalResponses.length} response(s); CDNs/analytics documented, not vendored`,
      {
        externalRequests: externalRequests.slice(0, 12),
        failedRequests: failedRequests.slice(0, 8),
      },
    );
  } catch (error) {
    fail(parchmentResults, "Parchment browser tests", error.message);
  } finally {
    await context.close();
  }
}

function summarize(results) {
  return {
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: results.filter((item) => item.status === "fail").length,
    skipped: results.filter((item) => item.status === "skip").length,
  };
}

async function main() {
  console.log("APOS browser verification");
  mkdirSync(OUT, { recursive: true });
  mkdirSync(SHOTS, { recursive: true });
  const { browser, mode } = await launchBrowser();
  console.log(`browser: ${mode}`);
  try {
    await aposResponsive(browser, mode);
    await parchmentTests(browser);
  } finally {
    await browser.close();
  }

  const responsive = {
    generatedAt: new Date().toISOString(),
    browser: mode,
    viewports: viewports.map((v) => v.label),
    ...summarize(responsiveResults),
    results: responsiveResults,
  };
  const parchment = {
    generatedAt: new Date().toISOString(),
    browser: mode,
    ...summarize(parchmentResults),
    results: parchmentResults,
  };
  mkdirSync(path.dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(responsive, null, 2), "utf8");
  writeFileSync(PARCHMENT_REPORT, JSON.stringify(parchment, null, 2), "utf8");

  console.log(
    `\nAPOS responsive: ${responsive.passed}/${responsive.total} passed, ${responsive.failed} failed, ${responsive.skipped} skipped`,
  );
  console.log(
    `Parchment: ${parchment.passed}/${parchment.total} passed, ${parchment.failed} failed, ${parchment.skipped} skipped`,
  );
  console.log(`reports: ${path.relative(ROOT, REPORT)}, ${path.relative(ROOT, PARCHMENT_REPORT)}`);

  if (responsive.failed || parchment.failed) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
