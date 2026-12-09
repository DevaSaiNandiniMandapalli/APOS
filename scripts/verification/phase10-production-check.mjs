#!/usr/bin/env node
/**
 * Phase 10 production-stack smoke test against the local Docker/nginx build.
 * This is a real browser test of the production bundle and CSP, not the Vite
 * development server.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const webRequire = createRequire(path.join(process.cwd(), "apps", "apos-web", "package.json"));
const { chromium } = require("playwright");
const { PDFDocument } = webRequire("pdf-lib");
const { unzipSync } = webRequire("fflate");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:8080";
const TOOL_SOURCE = readFileSync(
  path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
  "utf8",
);
const AVAILABLE_TOOL_COUNT = (
  TOOL_SOURCE.match(/^    status: "available"/gm) ?? []
).length;
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "phase10");
const REPORT = path.join(ROOT, "docs", "verification", "phase10-production-check.json");
mkdirSync(OUT, { recursive: true });

const results = [];
const failures = [];

function fixture(name) {
  return path.join(FIXTURES, name);
}

function record(id, passed, detail) {
  const status = passed ? "pass" : "fail";
  results.push({ id, status, detail });
  if (!passed) failures.push(id);
  console.log(`[${status.toUpperCase()}] ${id}: ${detail}`);
}

function external(url) {
  return !(
    url.startsWith(BASE) ||
    url.startsWith("data:") ||
    url.startsWith("blob:") ||
    url.startsWith("about:")
  );
}

async function newPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
  page.on("request", (request) => requests.push(request.url()));
  return { context, page, errors, requests };
}

async function navigate(page, route, waitUntil = "networkidle") {
  const response = await page.goto(`${BASE}${route}`, { waitUntil, timeout: 60_000 });
  return response;
}

async function downloadOutput(page, destination) {
  const candidates = [
    page.getByRole("link", { name: "Download file", exact: true }),
    page.getByRole("button", { name: "Download file", exact: true }),
    page.getByRole("button", { name: "Download PDF", exact: true }),
    page.getByRole("button", { name: "Download", exact: true }).first(),
  ];
  let target = null;
  for (const candidate of candidates) {
    if ((await candidate.count()) > 0) {
      target = candidate;
      break;
    }
  }
  if (!target) throw new Error("No download control found");
  const promise = page.waitForEvent("download", { timeout: 180_000 });
  await target.click();
  const download = await promise;
  await download.saveAs(destination);
  return statSync(destination).size;
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    // 1. Production page, headers and CSP.
    {
      const { context, page, errors, requests } = await newPage(browser);
      try {
        const response = await navigate(page, "/");
        const headers = response?.headers() ?? {};
        record("production home HTTP 200", response?.status() === 200, `HTTP ${response?.status()}`);
        record(
          "production security headers",
          Boolean(
            headers["content-security-policy"] &&
              headers["x-content-type-options"] === "nosniff" &&
              headers["referrer-policy"] &&
              headers["x-frame-options"] === "DENY" &&
              headers["permissions-policy"],
          ),
          `CSP=${Boolean(headers["content-security-policy"])} nosniff=${headers["x-content-type-options"]} frame=${headers["x-frame-options"]}`,
        );
        record("production page has h1", Boolean(await page.locator("h1").first().innerText()), "visible heading");
        const homeCopy = await page.locator("body").innerText();
        record(
          "production overview copy accurate",
          homeCopy.includes(`${AVAILABLE_TOOL_COUNT} tools available`) &&
            !homeCopy.includes("Every other tool remains planned") &&
            !homeCopy.includes("Phase 5"),
          `${AVAILABLE_TOOL_COUNT}-tool status and no stale Phase 5 claim`,
        );
        record("production page no dev API request", !requests.some((url) => url.includes("/api/dev/")), "no /api/dev request on overview");
        record("production page no console errors", errors.length === 0, errors.slice(0, 3).join(" | ") || "none");
        record("production page no external requests", !requests.some(external), requests.filter(external).slice(0, 3).join(", ") || "none");
      } finally {
        await context.close();
      }
    }

    // 2. SPA route fallback and development endpoint protection.
    {
      const { context, page } = await newPage(browser);
      try {
        const response = await navigate(page, "/tools/merge-pdf");
        record("SPA route fallback", response?.status() === 200 && (await page.locator("h1").first().innerText()).includes("Merge PDF"), "tools/merge-pdf rendered");
        const dev = await page.request.get(`${BASE}/api/dev/status`);
        record("dev endpoint blocked", dev.status() === 404, `HTTP ${dev.status()}`);
        const docs = await page.request.get(`${BASE}/api/docs`);
        record("API docs blocked", docs.status() === 404, `HTTP ${docs.status()}`);
        const openapi = await page.request.get(`${BASE}/api/openapi.json`);
        record("OpenAPI blocked", openapi.status() === 404, `HTTP ${openapi.status()}`);
        const ready = await page.request.get(`${BASE}/api/health/ready`);
        const readyBody = await ready.json();
        record("API readiness", ready.status() === 200 && readyBody.status === "ready", JSON.stringify(readyBody.components));
        record("readiness hides paths", !JSON.stringify(readyBody).includes("C:\\") && !JSON.stringify(readyBody).includes("/var/"), "no filesystem paths");
      } finally {
        await context.close();
      }
    }

    // 3. API Playground production allowlist.
    {
      const { context, page, errors } = await newPage(browser);
      try {
        await navigate(page, "/tools/api-playground");
        const options = await page.locator("select").first().locator("option").allInnerTexts();
        record(
          "API Playground production allowlist",
          options.length === 3 && options.every((option) => !option.includes("/api/dev/")),
          options.join(" | "),
        );
        await page.getByRole("button", { name: "Send request", exact: true }).click();
        await page.getByText("Response", { exact: true }).waitFor({ timeout: 30_000 });
        record("API Playground health request", (await page.locator("pre").first().innerText()).includes('"status":"ok"'), "health returned ok");
        record("API Playground no console errors", errors.length === 0, errors.slice(0, 2).join(" | ") || "none");
      } finally {
        await context.close();
      }
    }

    // 4. Browser-local merge through the production CSP.
    {
      const { context, page, errors, requests } = await newPage(browser);
      try {
        await navigate(page, "/tools/merge-pdf");
        await page.locator('input[type="file"]').first().setInputFiles([
          fixture("phase8-compare-a.pdf"),
          fixture("phase8-compare-b.pdf"),
        ]);
        await page.getByText("phase8-compare-a.pdf", { exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: /Merge \d+ PDFs/ }).click();
        await page.getByText("Merged PDF is ready", { exact: true }).waitFor({ timeout: 180_000 });
        const destination = path.join(OUT, "merge.pdf");
        const bytes = await downloadOutput(page, destination);
        const document = await PDFDocument.load(readFileSync(destination));
        record("production merge output", document.getPageCount() === 4, `${document.getPageCount()} pages, ${bytes} bytes`);
        record("production merge no console errors", errors.length === 0, errors.slice(0, 2).join(" | ") || "none");
        record("production merge no external requests", !requests.some(external), "browser-local only");
      } finally {
        await context.close();
      }
    }

    // 5. Local-service conversion through nginx.
    {
      const { context, page, errors, requests } = await newPage(browser);
      try {
        await navigate(page, "/tools/pdf-to-word");
        await page.locator('input[type="file"]').first().setInputFiles(fixture("phase4-report.pdf"));
        await page.getByLabel(/I understand this conversion uses the local APOS service/i).check();
        await page.getByRole("button", { name: "Convert to Word", exact: true }).click();
        await page.getByText("Editable Word document is ready", { exact: true }).waitFor({ timeout: 180_000 });
        const destination = path.join(OUT, "result.docx");
        const bytes = await downloadOutput(page, destination);
        const entries = Object.keys(unzipSync(new Uint8Array(readFileSync(destination))));
        record(
          "production PDF to Word output",
          entries.includes("word/document.xml") && bytes > 1000,
          `${bytes}-byte DOCX; document.xml present`,
        );
        record("production local-service API path", requests.some((url) => url.includes("/api/convert/pdf-to-word")), "local endpoint contacted");
        record("production local-service no external requests", !requests.some(external), "no external host");
        record("production local-service no console errors", errors.length === 0, errors.slice(0, 2).join(" | ") || "none");
      } finally {
        await context.close();
      }
    }

    // 6. OCR worker with blob worker + WASM under CSP.
    {
      const { context, page, errors, requests } = await newPage(browser);
      try {
        await navigate(page, "/tools/ocr-pdf");
        await page.locator('input[type="file"]').first().setInputFiles(fixture("phase6-scan.png"));
        await page.getByRole("button", { name: "Start OCR", exact: true }).click();
        await page.getByText("Searchable PDF is ready", { exact: true }).waitFor({ timeout: 300_000 });
        const destination = path.join(OUT, "ocr.pdf");
        const bytes = await downloadOutput(page, destination);
        record("production OCR output", readFileSync(destination).subarray(0, 5).toString() === "%PDF-" && bytes > 1000, `${bytes}-byte PDF`);
        record("production OCR no console errors", errors.length === 0, errors.slice(0, 3).join(" | ") || "none");
        record("production OCR no external requests", !requests.some(external), "local Tesseract assets only");
      } finally {
        await context.close();
      }
    }

    // 7. Host validation through nginx.
    try {
      const status = Number(
        execFileSync(
          "curl.exe",
          ["-s", "-o", "NUL", "-w", "%{http_code}", "-H", "Host: evil.example", `${BASE}/api/health`],
          { encoding: "utf8" },
        ).trim(),
      );
      record("production spoofed Host rejected", status === 400, `HTTP ${status}`);
    } catch (error) {
      record("production spoofed Host rejected", false, String(error));
    }

    const summary = {
      date: new Date().toISOString(),
      base: BASE,
      totals: {
        checks: results.length,
        passed: results.filter((item) => item.status === "pass").length,
        failed: failures.length,
      },
      results,
    };
    writeFileSync(REPORT, JSON.stringify(summary, null, 2));
    console.log(`\n${summary.totals.passed}/${summary.totals.checks} production checks passed`);
    console.log(`Report: ${REPORT}`);
    if (failures.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

await main();
