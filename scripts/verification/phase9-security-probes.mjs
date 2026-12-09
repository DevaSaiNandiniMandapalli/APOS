#!/usr/bin/env node
/** Phase 9 API security probes and evidence capture. */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const API = process.env.APOS_API_URL || "http://127.0.0.1:8000";
const WEB = process.env.APOS_BASE_URL || "http://127.0.0.1:5173";
const REPORT = path.join(ROOT, "docs", "verification", "phase9-security-probes.json");
const checks = [];

function record(name, passed, detail, statusOverride) {
  const status = statusOverride ?? (passed ? "pass" : "fail");
  checks.push({ name, status, detail });
  console.log(`[${status.toUpperCase()}] ${name}: ${detail}`);
}

function selectedHeaders(response) {
  const names = [
    "cache-control",
    "content-security-policy",
    "content-type",
    "referrer-policy",
    "strict-transport-security",
    "x-content-type-options",
    "x-frame-options",
    "permissions-policy",
    "access-control-allow-origin",
  ];
  const output = {};
  for (const name of names) {
    const value = response.headers.get(name);
    if (value) output[name] = value;
  }
  return output;
}

async function probe(name, url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.text();
  return { response, body };
}

async function main() {
  const health = await probe("health", `${API}/api/health`);
  record(
    "loopback API health",
    health.response.status === 200 && health.body.includes('"status":"ok"'),
    `HTTP ${health.response.status}; headers=${JSON.stringify(selectedHeaders(health.response))}`,
  );

  let evilHostStatus = 0;
  try {
    evilHostStatus = Number(
      execFileSync(
        "curl.exe",
        [
          "-s",
          "-o",
          "NUL",
          "-w",
          "%{http_code}",
          "-H",
          "Host: evil.example",
          `${API}/api/health`,
        ],
        { encoding: "utf8" },
      ).trim(),
    );
  } catch (error) {
    evilHostStatus = -1;
    record("Host header probe execution", false, String(error));
  }
  record(
    "spoofed Host header rejected",
    evilHostStatus === 400,
    `HTTP ${evilHostStatus} for Host: evil.example`,
  );

  const allowedPreflight = await probe("allowed preflight", `${API}/api/dev/echo`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://127.0.0.1:5173",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
  });
  record(
    "allowed CORS origin",
    allowedPreflight.response.status === 200 &&
      allowedPreflight.response.headers.get("access-control-allow-origin") ===
        "http://127.0.0.1:5173",
    `HTTP ${allowedPreflight.response.status}; ACAO=${allowedPreflight.response.headers.get("access-control-allow-origin")}`,
  );

  const evilPreflight = await probe("evil preflight", `${API}/api/dev/echo`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://evil.example",
      "Access-Control-Request-Method": "POST",
    },
  });
  record(
    "disallowed CORS origin",
    evilPreflight.response.status === 400 &&
      !evilPreflight.response.headers.get("access-control-allow-origin"),
    `HTTP ${evilPreflight.response.status}; no wildcard origin`,
  );

  const invalidJson = await probe("invalid json", `${API}/api/dev/echo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  record(
    "invalid JSON rejected safely",
    invalidJson.response.status === 400 && invalidJson.body.includes("invalid-json"),
    `HTTP ${invalidJson.response.status}; ${invalidJson.body.slice(0, 120)}`,
  );

  const oversized = await probe("oversized echo", `${API}/api/dev/echo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ value: "a".repeat(70_000) }),
  });
  record(
    "oversized echo rejected",
    oversized.response.status === 413 && oversized.body.includes("body-too-large"),
    `HTTP ${oversized.response.status}; ${oversized.body.slice(0, 120)}`,
  );

  const traversal = await probe(
    "log traversal",
    `${API}/api/dev/logs/..%2F..%2Fpackage.json`,
  );
  record(
    "log path traversal rejected",
    traversal.response.status === 404,
    `HTTP ${traversal.response.status}`,
  );

  const downloadTraversal = await probe(
    "download traversal",
    `${API}/api/convert/download/../../package.json`,
  );
  record(
    "download path traversal rejected",
    downloadTraversal.response.status === 404,
    `HTTP ${downloadTraversal.response.status}`,
  );

  const invalidPdf = new FormData();
  invalidPdf.append("file", new Blob(["not a pdf"]), "fake.pdf");
  invalidPdf.append("options", JSON.stringify({}));
  const invalidPdfResponse = await fetch(`${API}/api/convert/pdf-to-word`, {
    method: "POST",
    body: invalidPdf,
  });
  const invalidPdfBody = await invalidPdfResponse.text();
  record(
    "fake PDF signature rejected",
    [400, 422].includes(invalidPdfResponse.status) &&
      invalidPdfBody.includes("invalid-signature"),
    `HTTP ${invalidPdfResponse.status}; ${invalidPdfBody.slice(0, 160)}`,
  );

  const invalidDocx = new FormData();
  invalidDocx.append("file", new Blob(["not a zip"]), "fake.docx");
  invalidDocx.append("options", JSON.stringify({}));
  const invalidDocxResponse = await fetch(`${API}/api/convert/word-to-pdf`, {
    method: "POST",
    body: invalidDocx,
  });
  const invalidDocxBody = await invalidDocxResponse.text();
  record(
    "fake DOCX container rejected",
    [400, 422].includes(invalidDocxResponse.status) &&
      invalidDocxBody.includes("invalid-signature"),
    `HTTP ${invalidDocxResponse.status}; ${invalidDocxBody.slice(0, 160)}`,
  );

  const conversion = new FormData();
  conversion.append(
    "file",
    new Blob([readFileSync(path.join(ROOT, ".apos", "fixtures", "phase7-sample.docx"))]),
    "phase7-sample.docx",
  );
  conversion.append("options", JSON.stringify({ include_images: true, include_tables: true }));
  const conversionResponse = await fetch(`${API}/api/convert/word-to-pdf`, {
    method: "POST",
    body: conversion,
  });
  const conversionBody = await conversionResponse.json().catch(() => null);
  record(
    "bounded local conversion",
    conversionResponse.status === 200 && Boolean(conversionBody?.downloadUrl),
    `HTTP ${conversionResponse.status}; duration=${conversionBody?.durationMs} ms`,
  );

  if (conversionBody?.downloadUrl) {
    const downloadUrl = `${API}${conversionBody.downloadUrl}`;
    const download = await fetch(downloadUrl);
    const bytes = Buffer.from(await download.arrayBuffer());
    const headers = selectedHeaders(download);
    record(
      "download headers and MIME",
      download.status === 200 &&
        bytes.subarray(0, 5).toString() === "%PDF-" &&
        headers["x-content-type-options"] === "nosniff" &&
        headers["cache-control"] === "no-store",
      `HTTP ${download.status}; type=${headers["content-type"]}; nosniff=${headers["x-content-type-options"]}; cache=${headers["cache-control"]}`,
    );
    const reuse = await fetch(downloadUrl);
    record(
      "download token is single-use",
      reuse.status === 404,
      `second download HTTP ${reuse.status}`,
    );
    const tamperedUrl = downloadUrl.replace(/\/[^/]+$/, "/tampered-token");
    const tampered = await fetch(tamperedUrl);
    record(
      "tampered download token rejected",
      tampered.status === 404,
      `HTTP ${tampered.status}`,
    );
  }

  const web = await fetch(WEB);
  const webHeaders = selectedHeaders(web);
  record(
    "APOS dev origin reachable",
    web.status === 200,
    `HTTP ${web.status}`,
  );
  const browserHeadersPresent = Boolean(
    webHeaders["content-security-policy"] &&
      webHeaders["x-content-type-options"] &&
      webHeaders["referrer-policy"] &&
      webHeaders["x-frame-options"],
  );
  record(
    "production browser security headers present on APOS origin",
    browserHeadersPresent,
    `CSP=${webHeaders["content-security-policy"] ?? "missing"}; X-CTO=${webHeaders["x-content-type-options"] ?? "missing"}; Referrer=${webHeaders["referrer-policy"] ?? "missing"}; Frame=${webHeaders["x-frame-options"] ?? "missing"} (headers observed on the tested APOS origin)`,
    browserHeadersPresent ? "pass" : "gap",
  );

  const docs = await fetch(`${API}/api/docs`);
  record(
    "OpenAPI documentation exposure",
    docs.status === 200,
    `HTTP ${docs.status}; development convenience, disable or protect before public deployment`,
  );

  const summary = {
    date: new Date().toISOString(),
    target: { api: API, web: WEB },
    totals: {
      checks: checks.length,
      passed: checks.filter((item) => item.status === "pass").length,
      failed: checks.filter((item) => item.status === "fail").length,
      gaps: checks.filter((item) => item.status === "gap").length,
    },
    checks,
  };
  writeFileSync(REPORT, JSON.stringify(summary, null, 2));
  console.log(
    `\n${summary.totals.passed}/${summary.totals.checks} security probes passed; ` +
      `${summary.totals.gaps} production gap(s); ${summary.totals.failed} failed`,
  );
  console.log(`Report: ${REPORT}`);
  if (summary.totals.failed > 0) process.exitCode = 1;
}

await main();
