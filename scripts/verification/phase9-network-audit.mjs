#!/usr/bin/env node
/**
 * Phase 9 privacy and network audit.
 *
 * Loads every Available/Conditional tool route and runs representative
 * browser-local, local-service, OCR and automation operations while recording
 * every browser request and WebSocket. APOS is expected to contact only its own
 * Vite origin and the loopback APOS API.
 */

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:5173";
const APP_ORIGIN = new URL(BASE);
const REPORT = path.join(ROOT, "docs", "verification", "phase9-network-audit.json");
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
mkdirSync(path.dirname(REPORT), { recursive: true });

const toolSource = readFileSync(
  path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
  "utf8",
);
const toolRegex = /id: "([^"]+)"[\s\S]*?status: "(planned|in-development|conditional|available)"/g;
const tools = [];
let match;
while ((match = toolRegex.exec(toolSource))) {
  tools.push({ id: match[1], status: match[2] });
}
const uniqueTools = [...new Map(tools.map((tool) => [tool.id, tool])).values()]
  .filter((tool) => tool.status === "available" || tool.status === "conditional");

const operations = [];
const routeResults = [];
const staticFindings = [];
let requestCounter = 0;

function fixture(name) {
  return path.join(FIXTURES, name);
}

function classify(url) {
  if (url.startsWith("data:") || url.startsWith("blob:")) return { kind: "in-memory" };
  try {
    const parsed = new URL(url);
    if (parsed.origin === APP_ORIGIN.origin) {
      return {
        kind: parsed.pathname.startsWith("/api/") ? "local-api" : "app-origin",
        host: parsed.host,
        path: parsed.pathname,
      };
    }
    if (
      ["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsed.hostname) &&
      parsed.port === "8000"
    ) {
      return { kind: "local-api", host: parsed.host, path: parsed.pathname };
    }
    return { kind: "external", host: parsed.host, path: parsed.pathname };
  } catch {
    return { kind: "invalid", host: "", path: url };
  }
}

function attach(page) {
  const requests = [];
  page.on("request", (request) => {
    requestCounter += 1;
    requests.push({
      method: request.method(),
      url: request.url(),
      resourceType: request.resourceType(),
      ...classify(request.url()),
    });
  });
  page.on("websocket", (socket) => {
    requests.push({
      method: "WS",
      url: socket.url(),
      resourceType: "websocket",
      ...classify(socket.url()),
    });
  });
  return requests;
}

async function pageResult(name, requests) {
  const external = requests.filter((request) => request.kind === "external");
  const apiPosts = requests.filter(
    (request) =>
      request.kind === "local-api" &&
      request.method === "POST" &&
      /^\/api\/(convert|security|inspect)/.test(request.path),
  );
  const result = {
    name,
    status: external.length === 0 ? "pass" : "fail",
    requests: requests.length,
    external: external.map((request) => `${request.method} ${request.url}`),
    localApiDocumentPosts: apiPosts.map((request) => `${request.method} ${request.path}`),
  };
  return result;
}

async function newPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const requests = attach(page);
  return { context, page, requests };
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const tool of uniqueTools) {
    const { context, page, requests } = await newPage(browser);
    try {
      const response = await page.goto(`${BASE}/tools/${tool.id}`, {
        waitUntil: "networkidle",
      });
      const result = await pageResult(`route ${tool.id}`, requests);
      result.http = response?.status() ?? 0;
      routeResults.push(result);
    } catch (error) {
      routeResults.push({
        name: `route ${tool.id}`,
        status: "fail",
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await context.close();
    }
  }
  console.log(`[routes] ${routeResults.filter((item) => item.status === "pass").length}/${routeResults.length}`);

  const scenarios = [
    {
      name: "merge-pdf browser-local",
      tool: "merge-pdf",
      async run(page) {
        await page
          .locator('input[type="file"]')
          .first()
          .setInputFiles([fixture("phase8-compare-a.pdf"), fixture("phase8-compare-b.pdf")]);
        await page.getByText("phase8-compare-a.pdf", { exact: true }).waitFor({ timeout: 30_000 });
        await page.getByText("phase8-compare-b.pdf", { exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: /Merge \d+ PDFs/ }).click();
        await page.getByText("Merged PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
      },
    },
    {
      name: "pdf-to-word local-service",
      tool: "pdf-to-word",
      async run(page) {
        await page.locator('input[type="file"]').first().setInputFiles(fixture("phase4-report.pdf"));
        await page
          .getByLabel(/I understand this conversion uses the local APOS service/i)
          .check();
        await page.getByRole("button", { name: "Convert to Word", exact: true }).click();
        await page
          .getByText("Editable Word document is ready", { exact: true })
          .waitFor({ timeout: 120_000 });
      },
    },
    {
      name: "ocr-pdf local Tesseract",
      tool: "ocr-pdf",
      async run(page) {
        await page
          .locator('input[type="file"]')
          .first()
          .setInputFiles(fixture("phase6-scan-2page.pdf"));
        await page.getByText("2 of 2 selected", { exact: false }).waitFor({ timeout: 60_000 });
        await page.getByRole("button", { name: "Start OCR", exact: true }).click();
        await page.getByText("Searchable PDF is ready", { exact: true }).waitFor({ timeout: 300_000 });
      },
    },
    {
      name: "batch-convert hybrid",
      tool: "batch-convert",
      async run(page) {
        await page.locator('input[type="file"]').first().setInputFiles([
          fixture("phase7-alpha.png"),
          fixture("phase8-summary.txt"),
          fixture("phase7-sample.docx"),
        ]);
        await page.getByText("3 file(s)", { exact: false }).waitFor({ timeout: 60_000 });
        await page.getByRole("button", { name: "Convert batch", exact: true }).click();
        await page.getByText(/3 converted PDFs ready/).waitFor({ timeout: 180_000 });
      },
    },
    {
      name: "verify-compare browser-local",
      tool: "verify-compare",
      async run(page) {
        await page
          .locator('input[aria-label^="Choose PDF A"]')
          .setInputFiles(fixture("phase8-compare-a.pdf"));
        await page
          .locator('input[aria-label^="Choose PDF B"]')
          .setInputFiles(fixture("phase8-compare-b.pdf"));
        await page.getByText("phase8-compare-a.pdf", { exact: true }).waitFor({ timeout: 30_000 });
        await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
        await page.getByText("Comparison report is ready", { exact: true }).waitFor({ timeout: 180_000 });
      },
    },
    {
      name: "protect-pdf local-service",
      tool: "protect-pdf",
      async run(page) {
        await page.locator('input[type="file"]').first().setInputFiles(fixture("phase4-report.pdf"));
        await page.getByLabel("User / open password").fill("phase9-temporary-password");
        await page.getByLabel("Confirm user password").fill("phase9-temporary-password");
        await page.getByRole("button", { name: "Protect PDF", exact: true }).click();
        await page.getByText("Protected PDF is ready", { exact: true }).waitFor({ timeout: 120_000 });
      },
    },
    {
      name: "summarize-document browser-local",
      tool: "summarize-document",
      async run(page) {
        await page.locator('input[type="file"]').first().setInputFiles(fixture("phase8-summary.txt"));
        await page.getByRole("button", { name: "Generate summary", exact: true }).click();
        await page.getByText("Extractive summary is ready", { exact: true }).waitFor({ timeout: 60_000 });
      },
    },
    {
      name: "api-playground local allowlist",
      tool: "api-playground",
      async run(page) {
        await page.getByRole("button", { name: "Send request", exact: true }).click();
        await page.getByText("Response", { exact: false }).first().waitFor({ timeout: 30_000 });
      },
    },
  ];

  for (const scenario of scenarios) {
    const { context, page, requests } = await newPage(browser);
    try {
      await page.goto(`${BASE}/tools/${scenario.tool}`, { waitUntil: "networkidle" });
      requests.length = 0;
      await scenario.run(page);
      const result = await pageResult(scenario.name, requests);
      operations.push(result);
      console.log(`[${result.status.toUpperCase()}] ${scenario.name}: ${result.requests} requests`);
    } catch (error) {
      operations.push({
        name: scenario.name,
        status: "fail",
        error: error instanceof Error ? error.message : String(error),
      });
      console.log(`[FAIL] ${scenario.name}: ${error instanceof Error ? error.message : error}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

// Static scan for analytics, telemetry, external AI providers or remote asset
// hosts in the shipped frontend source. Matches found in documentation strings
// are listed separately and are not executed.
const suspicious = [
  { name: "remote fetch", pattern: /fetch\(\s*["'`]https?:/i },
  { name: "remote XHR", pattern: /\.open\(\s*["'][A-Z]+["']\s*,\s*["'`]https?:/i },
  { name: "remote script", pattern: /<script[^>]+src=["']https?:/i },
  { name: "remote stylesheet", pattern: /<link[^>]+href=["']https?:/i },
  { name: "remote websocket", pattern: /new WebSocket\(\s*["'`]wss?:/i },
  { name: "beacon", pattern: /navigator\.sendBeacon\s*\(/i },
  { name: "dynamic remote import", pattern: /import\(\s*["'`]https?:/i },
];
function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (/\.(ts|tsx|js|jsx|html|css)$/.test(entry)) files.push(full);
  }
  return files;
}
for (const file of walk(path.join(ROOT, "apps", "apos-web", "src")).concat([
  path.join(ROOT, "apps", "apos-web", "index.html"),
])) {
  const content = readFileSync(file, "utf8");
  for (const { name, pattern } of suspicious) {
    if (pattern.test(content)) {
      staticFindings.push({
        file: path.relative(ROOT, file).replace(/\\/g, "/"),
        pattern: name,
      });
    }
  }
}

const routeFailures = routeResults.filter((item) => item.status === "fail");
const operationFailures = operations.filter((item) => item.status === "fail");
const externalRequests = [...routeResults, ...operations].flatMap((item) => item.external ?? []);
const summary = {
  date: new Date().toISOString(),
  environment: {
    browser: "Microsoft Edge (Playwright, headless)",
    appOrigin: BASE,
    allowedLocalServices: ["http://127.0.0.1:8000"],
  },
  scope: {
    tools: uniqueTools.length,
    routes: routeResults.length,
    operations: operations.length,
    recordedRequests: requestCounter,
  },
  totals: {
    routePassed: routeResults.filter((item) => item.status === "pass").length,
    operationPassed: operations.filter((item) => item.status === "pass").length,
    externalRequests: externalRequests.length,
    staticFindings: staticFindings.length,
  },
  externalRequests,
  routeFailures,
  operationFailures,
  staticFindings,
  routes: routeResults,
  operations,
};
writeFileSync(REPORT, JSON.stringify(summary, null, 2));
console.log(
  `\n${summary.totals.routePassed}/${summary.scope.routes} routes and ` +
    `${summary.totals.operationPassed}/${summary.scope.operations} operations passed`,
);
console.log(`External requests: ${summary.totals.externalRequests}`);
console.log(`Static suspicious findings: ${summary.totals.staticFindings}`);
console.log(`Report: ${REPORT}`);
if (routeFailures.length || operationFailures.length || externalRequests.length) {
  process.exitCode = 1;
}
