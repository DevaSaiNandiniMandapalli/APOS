#!/usr/bin/env node
/**
 * Read-only transport evidence capture for the existing live APOS site.
 * No state-changing request is made. The only POST is an empty JSON body to
 * /api/ai to observe validation; no document text is sent.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promises as dns } from "node:dns";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const STAMP = "20261123T073821Z";
const OUT = path.join(ROOT, "backups", "existing-live-apos", STAMP, "meta");
mkdirSync(OUT, { recursive: true });

const HOST = "apos.nxtgensec.org";
const LIVE = `https://${HOST}`;

async function headers(url, method = "GET", body) {
  const started = Date.now();
  const response = await fetch(url, {
    method,
    redirect: "manual",
    headers: body ? { "content-type": "application/json" } : undefined,
    body,
    signal: AbortSignal.timeout(30_000),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    url,
    method,
    status: response.status,
    durationMs: Date.now() - started,
    headers: Object.fromEntries(response.headers.entries()),
    bodySha256: createHash("sha256").update(buffer).digest("hex"),
    bodyPreview: buffer.subarray(0, 300).toString("utf8"),
  };
}

async function resolve(name, type) {
  try {
    const value = await dns.resolve(name, type);
    return { name, type, value };
  } catch (error) {
    return { name, type, error: `${error.code ?? error.name}: ${error.message}` };
  }
}

const evidence = {
  capturedAt: new Date().toISOString(),
  scope: "read-only public transport evidence; no DNS, Cloudflare, TLS or site change",
  host: HOST,
  httpRoot: await headers(`http://${HOST}/`),
  httpsRoot: await headers(`${LIVE}/`),
  httpsTools: await headers(`${LIVE}/tools`),
  aiGet: await headers(`${LIVE}/api/ai`),
  aiPostEmpty: await headers(`${LIVE}/api/ai`, "POST", "{}"),
  apiHealth: await headers(`${LIVE}/api/v1/health`),
  dns: {
    zoneNs: await resolve("nxtgensec.org", "NS"),
    zoneCaa: await resolve("nxtgensec.org", "CAA"),
    ns: await resolve(HOST, "NS"),
    a: await resolve(HOST, "A"),
    aaaa: await resolve(HOST, "AAAA"),
    cname: await resolve(HOST, "CNAME"),
    caa: await resolve(HOST, "CAA"),
    apiA: await resolve(`api.${HOST.replace(/^apos\./, "")}`, "A"),
  },
};

const file = path.join(OUT, "live-transport-evidence.json");
writeFileSync(file, JSON.stringify(evidence, null, 2));
console.log(`Wrote ${file}`);
console.log(`http root ${evidence.httpRoot.status} -> ${evidence.httpRoot.headers.location ?? "(none)"}`);
console.log(`https root ${evidence.httpsRoot.status}; server=${evidence.httpsRoot.headers.server}`);
console.log(`TLS/edge headers: cf-ray=${evidence.httpsRoot.headers["cf-ray"] ?? "(none)"} cf-cache=${evidence.httpsRoot.headers["cf-cache-status"] ?? "(none)"}`);
console.log(`AI GET=${evidence.aiGet.status}; POST {} = ${evidence.aiPostEmpty.status} ${evidence.aiPostEmpty.bodyPreview}`);
console.log(`DNS NS=${JSON.stringify(evidence.dns.ns.value ?? evidence.dns.ns.error)} A=${JSON.stringify(evidence.dns.a.value ?? evidence.dns.a.error)}`);
console.log(`api DNS A=${JSON.stringify(evidence.dns.apiA.value ?? evidence.dns.apiA.error)}`);
