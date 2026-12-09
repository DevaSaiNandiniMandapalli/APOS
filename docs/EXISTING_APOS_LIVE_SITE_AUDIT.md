# Existing APOS Live Site Audit

**Site:** `https://apos.nxtgensec.org`  
**Audit date:** 23 November 2026  
**Audit type:** Read-only, unauthenticated public investigation  
**Status:** Live site unchanged and serving HTTP 200 throughout

---

## 1. Executive summary

The live APOS site is a Cloudflare-fronted Next.js static export. It serves 63 public pages from its sitemap — 5 top-level pages, 43 tool pages and 15 studio pages — plus 6 non-HTML assets, for 69 captured routes in total. Every captured route returned HTTP 200.

The live site exposes one application API route, `POST /api/ai`, backed by a Cloudflare Worker and Sarvam 105B. The endpoint is configured: an empty JSON request returned `400 {"error":"Text is required."}` rather than the `503` unconfigured response. No document text or user data was sent.

The public GitHub repository at commit `1c42d965f71f2af819c3017af76b75e765c06f17` is the authoritative live-source candidate. A clean build of that commit produces `llms.txt` and `robots.txt` byte-identical to the live responses; the sitemap differs only by build-time `lastmod`; HTML differs by a constant 1,114-byte Cloudflare-injected challenge script and build-generated identifiers.

The optional FastAPI processing service is **not deployed on the public domain**: `/api/v1/health` and `/api/v1/tools` return 404, and `api.nxtgensec.org` does not resolve in DNS.

---

## 2. Method and evidence

| Item | Detail |
| --- | --- |
| Public route capture | 69 routes fetched with redirects disabled; status, content type, size and SHA-256 recorded |
| Sitemap | 63 URLs parsed from `/sitemap.xml` |
| Tool/studio registry | Extracted from live `llms.txt` and corroborated against the exact source commit |
| Headers | Full response headers captured for `/`, `/tools`, `/api/ai`, `/api/v1/health` |
| TLS | Python `ssl` handshake; certificate fields and protocol-specific tests |
| DNS | Read-only resolver queries for A, AAAA, CNAME, NS and CAA |
| Source verification | Public repository cloned at `1c42d965`; `npm ci`; `npm run build`; artifact hashes compared |
| Destructive actions | None |
| Credentials used | None |
| User documents sent | None |

Primary evidence:

- `backups/existing-live-apos/20261123T073821Z/meta/audit-summary.json`
- `backups/existing-live-apos/20261123T073821Z/meta/headers.json`
- `backups/existing-live-apos/20261123T073821Z/meta/live-transport-evidence.json`
- `backups/existing-live-apos/20261123T073821Z/meta/live-tls-evidence.json`
- `backups/existing-live-apos/20261123T073821Z/meta/backup-manifest.json`
- `backups/existing-live-apos/20261123T073821Z/public/` (69 route bodies)

> A first capture, `backups/existing-live-apos/20261123T073753Z`, is incomplete (11 routes, no source archive) because of a filename-extension bug. It is retained in place for history and **must not be used for restore**.

---

## 3. Transport and edge behavior

| Check | Result |
| --- | --- |
| `http://apos.nxtgensec.org/` | **301** to `https://apos.nxtgensec.org/` |
| `https://apos.nxtgensec.org/` | **200 OK** |
| Edge server | `server: cloudflare` |
| Cloudflare ray | Present (`cf-ray`) |
| Cache status | `CF-Cache-Status: HIT` |
| Alt-Svc | `h3=":443"` advertised |
| Compression | `content-encoding: br` |
| HSTS | `max-age=31536000; includeSubDomains` |
| Public IPv4 | `104.21.16.201`, `172.67.215.230` |
| Public IPv6 | `2606:4700:3030::ac43:d7e6`, `2606:4700:3033::6815:10c9` |
| Authoritative DNS | `coen.ns.cloudflare.com`, `kenia.ns.cloudflare.com` |
| CAA | None published at the zone apex (read-only query) |
| `api.nxtgensec.org` | **NXDOMAIN** — no A/AAAA record |

### TLS certificate

| Field | Value |
| --- | --- |
| Negotiated protocol | TLS 1.3 |
| Cipher | `TLS_AES_256_GCM_SHA384` |
| Issuer | Google Trust Services, `WE1` |
| Subject CN | `nxtgensec.org` |
| SANs | `nxtgensec.org`, `apos.nxtgensec.org`, `*.apos.nxtgensec.org` |
| Valid from | 6 November 2026 15:03:41 GMT |
| Valid to | **4 February 2027 16:03:37 GMT** |
| TLS 1.2 | Accepted |
| TLS 1.3 | Accepted |
| TLS 1.1 | Rejected |

This is a publicly trusted Cloudflare edge certificate. Its renewal configuration is not visible without Cloudflare account access.

---

## 4. Response headers

Observed on the HTML document response:

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'
  'wasm-unsafe-eval' https://cdn.jsdelivr.net https://static.cloudflareinsights.com;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  img-src 'self' data: blob:; font-src 'self' data: https://fonts.gstatic.com;
  connect-src 'self' blob: data: https://cdn.jsdelivr.net https://cloudflareinsights.com;
  worker-src 'self' blob:; child-src 'self' blob:; frame-src 'self' blob:;
  object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Cross-Origin-Opener-Policy: same-origin
Cache-Control: public, max-age=0, must-revalidate
Server: cloudflare
```

The same policy is present in the source `public/_headers` file and in the clean build, confirming that the live header policy is source-controlled.

`POST /api/ai` returns JSON with `Cache-Control: no-store`, but **without** the document-level CSP, HSTS, `X-Content-Type-Options` or frame headers. This is typical for a Worker-generated JSON response but is still a header-coverage gap worth fixing.

### Cloudflare-injected script

The live HTML contains a Cloudflare challenge-platform script at the end of the document. The script is 1,114 bytes and appears on every captured HTML page; the clean source build does not contain it. This explains the constant size difference between live HTML and the reproduced build.

No `cloudflareinsights` beacon script was found in the captured HTML. The CSP does permit Cloudflare Insights origins, so analytics may be enabled at the edge, but that is not proven from the page body.

---

## 5. Framework and site structure

| Item | Finding |
| --- | --- |
| Framework | Next.js 16.4.5 |
| Output mode | Static export (`output: "export"` in `next.config.ts`) |
| Build artifacts | `_next/static/...` chunks, RSC payloads, static HTML |
| Turbopack | Build output and repository configuration are consistent with the Next.js/Turbopack build path |
| Server runtime | Cloudflare Worker for `/api/*`; static assets from the `out/` directory |
| API base | Same origin only; no separate public API hostname |
| Authentication | None observed |
| User accounts | None observed |
| PWA manifest | Present (`/manifest.webmanifest`) |
| Crawler guidance | `robots.txt` allows public pages and explicitly allows major AI crawlers; `llms.txt` describes 43 tools |

### Route inventory

| Route group | Count | Status |
| --- | ---: | --- |
| Top-level pages (`/`, `/tools`, `/studios`, `/faq`, `/server-tools`) | 5 | All 200 |
| Tool pages (`/tools/{tool}`) | 43 | All 200 |
| Studio pages (`/studios/{studio}`) | 15 | All 200 |
| Sitemap URLs | **63** | All 200 |
| Non-HTML assets (`llms.txt`, `robots.txt`, `sitemap.xml`, manifest, icon, OG image) | 6 | All 200 |
| **Total captured routes** | **69** | **69/69 HTTP 200** |

The sitemap `lastmod` is `2026-11-21T17:42:48.565Z`. The authoritative source commit is dated `2026-11-21 23:12:16 +0530` (17:42:16 UTC), matching the live build.

---

## 6. Public API behavior

| Probe | Status | Body / headers |
| --- | ---: | --- |
| `GET /api/ai` | 405 | `{"error":"Method not allowed."}`; `Allow: POST` |
| `OPTIONS /api/ai` | 405 | Same; no CORS preflight support advertised |
| `POST /api/ai` with `{}` | 400 | `{"error":"Text is required."}` |
| `GET /api/v1/health` | 404 | `{"error":"Not found."}` |
| `GET /api/v1/tools` | 404 | `{"error":"Not found."}` |
| `GET https://api.nxtgensec.org/api/v1/health` | DNS failure | Host does not resolve |

### Interpretation

- `/api/ai` is live and implemented by the Worker.
- The `400` on `{}` proves the Worker passed its `SARVAM_API_KEY` check and reached input validation. The key is therefore configured; the value was not read or exposed.
- The AI endpoint accepts only `POST`, checks the request origin, caps the body at 128 KiB, rate-limits per client IP and applies a 120-second upstream timeout.
- The optional FastAPI service described in the repository is **not publicly deployed** at `/api/v1/*` or at `api.nxtgensec.org`.
- Unknown `/api/*` paths return a JSON 404 from the Worker.

---

## 7. Functional verification and its limits

Verified without authentication:

- All 69 captured routes return HTTP 200 and render the expected document type.
- The tool directory exposes 43 tools across 15 studios.
- `llms.txt` describes all 43 tools as usable today.
- Tool pages contain tool-specific UI and processing disclosures.
- The AI endpoint is configured and enforces method, origin, body-size and text validation.
- HTTP-to-HTTPS redirect, HSTS and TLS protocol floor work.
- Static assets, manifest, icon and Open Graph image are served.

Not verified:

- No document-processing operation was executed against the live site, so the “43 usable” claim is a registry/product claim, not an independently re-tested result.
- No live AI completion was requested, so answer quality, model availability and Sarvam quota are not proven.
- No authenticated or private area was found; none was probed beyond public routes.
- No upload was performed and no user document was transmitted.
- Cloudflare account settings, WAF rules, bot settings, analytics and log retention are not visible.

---

## 8. Privacy and external dependency observations

The live tool registry declares:

| Processing mode | Tools |
| --- | ---: |
| Browser-local | 38 |
| AI (Sarvam 105B) | 3 (`ai-assistant`, `document-summary`, `ai-document-agent`) |
| Server-optional | 2 (`pdf-to-office`, `document-to-pdf`) |

Observed external origins in the page/CSP:

- `cdn.jsdelivr.net` — permitted script source.
- `fonts.googleapis.com` / `fonts.gstatic.com` — web fonts.
- `static.cloudflareinsights.com` / `cloudflareinsights.com` — permitted by CSP; actual beacon not observed.
- Cloudflare challenge-platform script injected at the edge.

The AI tools state that files are read in the browser and only extracted text is sent to the configured Sarvam service. The API key is server-side. The optional server modes upload a document only when the user explicitly selects a server engine; the public site does not currently expose a reachable processing server.

---

## 9. Findings and risks

| Finding | Severity | Notes |
| --- | --- | --- |
| No verified remote infrastructure backup | **High** | Cloudflare account, Worker versions, DNS zone and secret inventory are inaccessible |
| Live source is public but exact deployment provenance is inferred | **Medium** | Commit/artifact evidence is strong; Cloudflare account state remains unverified |
| AI endpoint dependency on one external provider | **Medium** | Sarvam outage, quota or key rotation disables 3 AI tools |
| AI rate limit is per Worker isolate, not global | **Medium** | Documented in source; raises abuse cost but is not a hard quota |
| API JSON responses lack document security headers | **Low** | No CSP/nosniff/HSTS on `/api/ai` responses |
| CSP permits `unsafe-inline` scripts and external CDNs | **Medium** | Weaker than the new repository's self-only CSP |
| Visual signature is not a certificate signature | **Low** | Live registry explicitly discloses this |
| Optional FastAPI service not deployed | **Info** | `/api/v1/*` 404; `api.nxtgensec.org` NXDOMAIN |
| No account system or server document storage observed | **Info** | Matches the claimed database-free design; runtime state not independently verified |

---

## 10. Evidence index

| Artifact | Purpose |
| --- | --- |
| `meta/audit-summary.json` | 69 routes, 43 tools, 15 studios, API probes |
| `meta/headers.json` | Per-route status, content type, size, SHA-256 |
| `meta/live-transport-evidence.json` | Redirect, headers, DNS, AI probes |
| `meta/live-tls-evidence.json` | Certificate fields and TLS protocol tests |
| `meta/backup-manifest.json` | Consolidated backup manifest and verification status |
| `public/` | 69 captured public bodies |
| `source/` | Exact live-source archive and Git bundle, plus older 39-tool candidate |

---

## 11. Actions not performed

- No DNS record was created, changed or deleted.
- No Cloudflare setting, Worker route, tunnel, WAF rule or cache rule was changed.
- No TLS certificate was issued, renewed or replaced.
- No production file, service, container or database was modified.
- No live site was stopped, replaced or redeployed.
- No credential or secret value was requested, read or printed.
- No user document was uploaded or processed.
- No firewall port was opened and no hosting was purchased.
