#!/usr/bin/env node
/**
 * Read-only audit and public-artifact backup of the existing live APOS site.
 * No POST is sent to processing routes; the only POST is an empty JSON body to
 * the public /api/ai endpoint to observe its validation/configuration response.
 */

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const LIVE = "https://apos.nxtgensec.org";
const STAMP = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const BACKUP = path.join(ROOT, "backups", "existing-live-apos", STAMP);
const PUBLIC = path.join(BACKUP, "public");
const META = path.join(BACKUP, "meta");
mkdirSync(PUBLIC, { recursive: true });
mkdirSync(META, { recursive: true });

const artifacts = [];
const routes = [];
const apiProbes = [];

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function safeName(route) {
  if (route === "/") return "index";
  return route.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_");
}

async function capture(route, { saveBody = true } = {}) {
  const started = Date.now();
  let response;
  try {
    response = await fetch(`${LIVE}${route}`, {
      redirect: "manual",
      headers: { "user-agent": "APOS-live-audit/1.0 (read-only backup)" },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const record = { route, status: 0, error: String(error), durationMs: Date.now() - started };
    routes.push(record);
    return record;
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const headers = Object.fromEntries(response.headers.entries());
  const record = {
    route,
    status: response.status,
    location: headers.location ?? null,
    contentType: headers["content-type"] ?? null,
    bytes: buffer.length,
    sha256: sha256(buffer),
    durationMs: Date.now() - started,
  };
  routes.push(record);
  if (saveBody && buffer.length > 0) {
    const extension =
      (headers["content-type"] ?? "").includes("html")
        ? ".html"
        : (headers["content-type"] ?? "").includes("svg")
          ? ".svg"
          : (headers["content-type"] ?? "").includes("xml")
            ? ".xml"
            : (headers["content-type"] ?? "").includes("json")
              ? ".json"
              : (headers["content-type"] ?? "").includes("png")
                ? ".png"
                : ".txt";
    const baseName = safeName(route);
    const filename = /\.[a-z0-9]+$/i.test(baseName)
      ? baseName
      : `${baseName}${extension}`;
    writeFileSync(path.join(PUBLIC, filename), buffer);
    artifacts.push({
      originalSource: `${LIVE}${route}`,
      backupFilename: `public/${filename}`,
      bytes: buffer.length,
      sha256: record.sha256,
      timestamp: new Date().toISOString(),
      complete: true,
      restoreTested: false,
    });
  }
  return record;
}

async function captureApi(route, options = {}) {
  const started = Date.now();
  try {
    const response = await fetch(`${LIVE}${route}`, {
      ...options,
      redirect: "manual",
      headers: {
        "user-agent": "APOS-live-audit/1.0 (read-only probe)",
        ...(options.headers ?? {}),
      },
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    const record = {
      route,
      method: options.method ?? "GET",
      status: response.status,
      allow: response.headers.get("allow"),
      contentType: response.headers.get("content-type"),
      body: text.slice(0, 500),
      durationMs: Date.now() - started,
    };
    apiProbes.push(record);
    return record;
  } catch (error) {
    const record = { route, method: options.method ?? "GET", status: 0, error: String(error) };
    apiProbes.push(record);
    return record;
  }
}

const sitemap = await capture("/sitemap.xml");
const sitemapText = existsSync(path.join(PUBLIC, "sitemap.xml"))
  ? readFileSync(path.join(PUBLIC, "sitemap.xml"), "utf8")
  : "";
const urls = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
  try {
    return new URL(match[1]).pathname;
  } catch {
    return null;
  }
}).filter(Boolean);

for (const route of ["/", "/tools", "/studios", "/faq", "/server-tools", "/robots.txt", "/llms.txt", "/manifest.webmanifest", "/icon.svg", "/og.png"]) {
  await capture(route);
}
for (const route of urls) {
  if (["/", "/tools", "/studios", "/faq", "/server-tools"].includes(route)) continue;
  await capture(route);
}

await captureApi("/api/ai");
await captureApi("/api/ai", { method: "OPTIONS" });
await captureApi("/api/ai", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{}",
});
await captureApi("/api/v1/health");
await captureApi("/api/v1/tools");

let externalApi = [];
for (const url of ["https://api.nxtgensec.org/api/v1/health", "https://api.nxtgensec.org/api/v1/tools"]) {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
      headers: { "user-agent": "APOS-live-audit/1.0" },
    });
    externalApi.push({
      url,
      status: response.status,
      contentType: response.headers.get("content-type"),
      body: (await response.text()).slice(0, 1000),
    });
  } catch (error) {
    externalApi.push({ url, status: 0, error: String(error) });
  }
}

const llmsPath = path.join(PUBLIC, "llms.txt");
const llms = existsSync(llmsPath) ? readFileSync(llmsPath, "utf8") : "";
const toolLines = [...llms.matchAll(/^- \[([^\]]+)\]\((https:\/\/apos\.nxtgensec\.org\/tools\/[^)]+)\): ([^\n]*?) \[([^\]]+)\]$/gm)].map((m) => ({
  name: m[1],
  url: m[2],
  description: m[3],
  status: m[4],
}));
const studioLines = [...llms.matchAll(/^- \[([^\]]+)\]\((https:\/\/apos\.nxtgensec\.org\/studios\/[^)]+)\): ([^\n]+)$/gm)].map((m) => ({
  name: m[1],
  url: m[2],
  description: m[3],
}));

const summary = {
  date: new Date().toISOString(),
  live: LIVE,
  backup: BACKUP,
  sitemapStatus: sitemap.status,
  sitemapUrls: urls.length,
  capturedRoutes: routes.length,
  tools: toolLines,
  studios: studioLines,
  apiProbes,
  externalApi,
  artifacts,
};
writeFileSync(path.join(META, "audit-summary.json"), JSON.stringify(summary, null, 2));
writeFileSync(path.join(META, "headers.json"), JSON.stringify(routes, null, 2));

const manifest = {
  backupRoot: BACKUP,
  publicArtifacts: artifacts,
  liveSourceVerification: "Local source candidate exists at C:\\Users\\devas\\Downloads\\APOS; live build is not byte-identical.",
  completePublicRouteCapture: routes.every((route) => route.status > 0),
  completeSourceBackup: false,
  secretsIncluded: false,
  restoreTested: false,
  timestamp: new Date().toISOString(),
};
writeFileSync(path.join(META, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log(`Captured ${routes.length} routes; ${toolLines.length} tools; ${studioLines.length} studios.`);
console.log(`Backup: ${BACKUP}`);
console.log(`API probes: ${apiProbes.map((item) => `${item.method} ${item.route}=${item.status}`).join(", ")}`);
