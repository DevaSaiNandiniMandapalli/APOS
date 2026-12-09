#!/usr/bin/env node
/**
 * Phase 5 security verification.
 *
 * Processes one real operation per editor tool and records every network
 * request. All Phase 5 tools must remain browser-local and make no document
 * upload or external request.
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase5");
const REPORT = path.join(ROOT, "docs", "verification", "phase5-security-results.json");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:5173";
const results = [];
mkdirSync(OUT, { recursive: true });

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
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

async function download(page, name) {
  await page.getByRole("button", { name: "Download PDF", exact: true }).waitFor({
    timeout: 120_000,
  });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const item = await promise;
  await item.saveAs(path.join(OUT, name));
}

async function verifyBrowserTool(browser, {
  tool,
  file,
  name,
  act,
}) {
  const { context, page, requests, dialogs } = await newPage(browser);
  try {
    await page.goto(`${BASE}/tools/${tool}`, { waitUntil: "networkidle" });
    const body = await page.locator("body").innerText();
    record(
      `${name} discloses browser-local processing`,
      body.includes("Browser-local") && body.includes("Private by default")
        ? "pass"
        : "fail",
      "mode badge and privacy disclosure visible",
    );
    await page.locator('input[type="file"]').first().setInputFiles(file);
    await act(page);
    await download(page, `${name}.pdf`);
    const conversionCalls = requests.filter((url) => url.includes("/api/convert"));
    const externalCalls = external(requests);
    record(
      `${name} makes no document upload`,
      conversionCalls.length === 0 ? "pass" : "fail",
      conversionCalls.length === 0
        ? "no /api/convert request"
        : conversionCalls.slice(0, 3).join(", "),
    );
    record(
      `${name} contacts no external origin`,
      externalCalls.length === 0 ? "pass" : "fail",
      `${requests.length} request(s), ${externalCalls.length} external`,
    );
    record(
      `${name} executes no content scripts`,
      dialogs.length === 0 ? "pass" : "fail",
      "no dialog/script execution observed",
    );
  } catch (error) {
    record(`${name} security`, "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    await verifyBrowserTool(browser, {
      tool: "edit-pdf-text",
      file: path.join(FIXTURES, "phase5-rotated.pdf"),
      name: "Text editor",
      act: async (page) => {
        await page.getByRole("button", { name: "Add text", exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: "Add text", exact: true }).click();
        await page.getByRole("textbox", { name: "Overlay text", exact: true }).fill("Security overlay");
        await page.getByRole("button", { name: "Export edited PDF", exact: true }).click();
      },
    });
    await verifyBrowserTool(browser, {
      tool: "watermark-pdf",
      file: path.join(FIXTURES, "phase4-report.pdf"),
      name: "Watermark",
      act: async (page) => {
        await page.getByRole("textbox", { name: "Watermark text", exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("textbox", { name: "Watermark text", exact: true }).fill("SECURITY");
        await page.getByRole("button", { name: "Export watermarked PDF", exact: true }).click();
      },
    });
    await verifyBrowserTool(browser, {
      tool: "page-numbers",
      file: path.join(FIXTURES, "phase5-rotated.pdf"),
      name: "Page numbers",
      act: async (page) => {
        await page.getByLabel("Starting number").waitFor({ timeout: 30_000 });
        await page.getByLabel("Starting number").fill("10");
        await page.getByRole("button", { name: "Export numbered PDF", exact: true }).click();
      },
    });
    await verifyBrowserTool(browser, {
      tool: "reorder-pages",
      file: path.join(FIXTURES, "phase4-mixed.pdf"),
      name: "Reorder",
      act: async (page) => {
        await page.getByRole("button", { name: "Reverse", exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: "Reverse", exact: true }).click();
        await page.getByRole("button", { name: "Export reordered PDF", exact: true }).click();
      },
    });
    await verifyBrowserTool(browser, {
      tool: "nup-layout",
      file: path.join(FIXTURES, "phase5-long.pdf"),
      name: "N-up",
      act: async (page) => {
        await page.getByRole("button", { name: "4-up", exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: "4-up", exact: true }).click();
        await page.getByRole("button", { name: "Export N-up PDF", exact: true }).click();
      },
    });
    await verifyBrowserTool(browser, {
      tool: "crop-pdf",
      file: path.join(FIXTURES, "phase5-rotated.pdf"),
      name: "Crop",
      act: async (page) => {
        await page.getByRole("button", { name: "24 pt", exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: "24 pt", exact: true }).click();
        await page.getByRole("button", { name: "Export cropped PDF", exact: true }).click();
      },
    });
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
