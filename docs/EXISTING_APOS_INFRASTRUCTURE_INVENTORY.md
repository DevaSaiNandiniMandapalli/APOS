# Existing APOS Infrastructure Inventory

**Site:** `https://apos.nxtgensec.org`  
**Inventory date:** 23 November 2026  
**Method:** Read-only public observation plus authorized local source inspection  
**Status:** Account-level infrastructure access is **NOT VERIFIED**

---

## 1. Status legend

| Status | Meaning |
| --- | --- |
| **VERIFIED** | Directly observed in public behavior or in an authorized local file |
| **STRONG INFERENCE** | Multiple independent public/source facts agree, but the provider account was not inspected |
| **NOT VERIFIED** | No authorized access or insufficient evidence |
| **BLOCKED** | An action cannot be completed without credentials or account access |
| **NOT APPLICABLE** | The component does not exist in the observed architecture |

---

## 2. Inventory summary

| Area | Finding | Status |
| --- | --- | --- |
| Hosting provider | Cloudflare Workers with static assets | **STRONG INFERENCE** |
| Edge/DNS | Cloudflare nameservers and edge | **VERIFIED** |
| Origin server | No traditional origin observed; Worker custom domain | **STRONG INFERENCE** |
| Server operating system | Cloudflare-managed; no customer OS visible | **NOT VERIFIED** |
| Server specifications | Serverless; plan, limits and quota unknown | **NOT VERIFIED** |
| Deployment method | `npm run build` + `wrangler deploy` per repository | **STRONG INFERENCE** |
| Running services | Static asset Worker + `/api/ai` Worker; optional FastAPI not deployed | **VERIFIED for public surface** |
| Frontend location | Cloudflare Worker assets binding from `out/` | **STRONG INFERENCE** |
| Backend location | No public FastAPI backend; optional source exists in repository | **VERIFIED (not deployed)** |
| Persistent data | No database or document store claimed; runtime not inspected | **NOT VERIFIED** |
| Secret management | Cloudflare Worker secret `SARVAM_API_KEY` per docs | **NOT VERIFIED (name only)** |
| Monitoring | Worker `observability.enabled: true` in source config | **STRONG INFERENCE** |
| Backup schedule | None found | **NOT VERIFIED** |
| Rollback method | Redeploy previous Worker version/commit; not tested remotely | **NOT VERIFIED** |
| Cloudflare Tunnel | No evidence in live path; source uses a Worker custom domain | **NOT VERIFIED** |
| TLS management | Cloudflare edge certificate, Google Trust Services WE1 | **VERIFIED public certificate** |

---

## 3. Hosting and edge

### Verified public facts

- `server: cloudflare` on all HTML responses.
- `cf-ray` and `CF-Cache-Status: HIT` confirm Cloudflare edge proxying and caching.
- `Alt-Svc: h3=":443"` confirms HTTP/3 capability at the edge.
- Authoritative DNS is Cloudflare: `coen.ns.cloudflare.com`, `kenia.ns.cloudflare.com`.
- The site is reachable over IPv4 and IPv6 Cloudflare anycast addresses.
- `api.nxtgensec.org` has no DNS record.

### Authoritative local deployment evidence

The exact-source repository contains:

```jsonc
// wrangler.jsonc
{
  "name": "apos",
  "main": "worker/index.ts",
  "compatibility_date": "2026-11-01",
  "assets": {
    "directory": "out",
    "binding": "ASSETS",
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "404-page",
    "run_worker_first": ["/api/*"]
  },
  "observability": { "enabled": true },
  "vars": {
    "AI_RATE_LIMIT": "20",
    "AI_RATE_WINDOW_SECONDS": "600"
  },
  "routes": [{ "pattern": "apos.nxtgensec.org", "custom_domain": true }]
}
```

This is consistent with the observed behavior:

- Static pages are served from `out/`.
- `/api/*` runs the Worker first.
- `/api/ai` is the only implemented API path.
- The custom domain is bound directly to the Worker, not to a separate origin.

### Account-level unknowns

| Item | Status | Why it matters |
| --- | --- | --- |
| Cloudflare account ID and plan | **NOT VERIFIED** | Cost, limits, support and audit logs |
| Worker version history | **BLOCKED** | Fast rollback to a known-good deployment |
| Worker secret inventory | **BLOCKED** | Confirms which secrets exist without exposing values |
| WAF/bot/rate-limit rules | **NOT VERIFIED** | Actual abuse protection may differ from Worker code |
| Analytics/log retention | **NOT VERIFIED** | Privacy and incident investigation |
| Build pipeline/CI identity | **NOT VERIFIED** | Provenance of the deployed artifact |

---

## 4. DNS

| Record | Observed value | Status |
| --- | --- | --- |
| Zone NS | `coen.ns.cloudflare.com`, `kenia.ns.cloudflare.com` | **VERIFIED** |
| `apos.nxtgensec.org` A | `104.21.16.201`, `172.67.215.230` | **VERIFIED** |
| `apos.nxtgensec.org` AAAA | `2606:4700:3030::ac43:d7e6`, `2606:4700:3033::6815:10c9` | **VERIFIED** |
| `apos.nxtgensec.org` CNAME | No CNAME returned (Cloudflare proxied A/AAAA) | **VERIFIED** |
| Zone CAA | None returned | **VERIFIED public DNS** |
| `api.nxtgensec.org` | NXDOMAIN | **VERIFIED** |
| Full zone export | Not accessible | **BLOCKED** |
| Proxy status / TTL | Not visible from public DNS | **NOT VERIFIED** |
| DNSSEC | Not tested | **NOT VERIFIED** |

No DNS record was created, modified or deleted during this audit.

---

## 5. TLS and certificate management

| Item | Finding | Status |
| --- | --- | --- |
| Certificate issuer | Google Trust Services, `WE1` | **VERIFIED** |
| Subject | `nxtgensec.org` | **VERIFIED** |
| SANs | `nxtgensec.org`, `apos.nxtgensec.org`, `*.apos.nxtgensec.org` | **VERIFIED** |
| Validity | 6 Nov 2026 → 4 Feb 2027 | **VERIFIED** |
| Negotiated protocol | TLS 1.3 | **VERIFIED** |
| TLS 1.2 | Accepted | **VERIFIED** |
| TLS 1.1 | Rejected | **VERIFIED** |
| HTTP→HTTPS | 301 redirect | **VERIFIED** |
| HSTS | `max-age=31536000; includeSubDomains` | **VERIFIED** |
| Renewal automation | Presumed Cloudflare-managed | **NOT VERIFIED** |
| Private key location | Cloudflare-managed; not accessible | **NOT VERIFIED** |
| Certificate export | Not performed | **BLOCKED** |

The certificate is a normal publicly trusted Cloudflare edge certificate. No certificate file is needed in the source backup because Cloudflare terminates TLS.

---

## 6. Application and deployment

### Authoritative source

| Item | Value |
| --- | --- |
| Repository | `https://github.com/DevaSaiNandiniMandapalli/APOS.git` |
| Branch | `master` |
| Commit | `1c42d965f71f2af819c3017af76b75e765c06f17` |
| Commit date | `2026-11-21 23:12:16 +0530` |
| Commit subject | `fix: preserve PDF fonts, sizes, colours and table styles in Word` |
| License | MIT |
| Runtime dependencies | 17 direct npm dependencies |
| Frontend | Next.js 16.4.5, React 19, TypeScript, static export |
| Worker | TypeScript Cloudflare Worker |
| Optional backend | FastAPI `backend/apos_api` + `backend/apos_processing` |
| Database | None in source |
| Queue/Redis | None in source |

### Build and deployment path

Documented and locally reproduced:

```text
npm ci
npm run build          # next build -> out/
npx wrangler deploy    # Worker + assets custom domain
npx wrangler secret put SARVAM_API_KEY
```

The clean build was executed locally from the exact commit and produced a working `out/` tree. Deployment to Cloudflare was **not** executed because no account credentials were available and the task forbids production changes.

### Files that influence production behavior

| File | Purpose |
| --- | --- |
| `wrangler.jsonc` | Worker name, assets directory, routes, vars, observability |
| `worker/index.ts` | `/api/ai` origin check, validation, rate limiting, Sarvam proxy |
| `next.config.ts` | Static export, no powered-by header, unoptimized images |
| `public/_headers` | CSP and browser security headers |
| `src/lib/registry.ts` | 43-tool and 15-studio registry |
| `src/app/**` | Static routes and metadata |
| `backend/**` | Optional FastAPI service; not deployed publicly |

---

## 7. Running services

| Service | Exposure | Status |
| --- | --- | --- |
| Cloudflare static asset serving | Public HTTPS | **VERIFIED** |
| Cloudflare Worker `/api/ai` | Public same-origin JSON | **VERIFIED** |
| Cloudflare edge TLS/WAF/cache | Public HTTPS | **VERIFIED (behavior)** |
| FastAPI processing API | None at `/api/v1/*` or `api.nxtgensec.org` | **NOT DEPLOYED** |
| Database | None observed or claimed | **NOT APPLICABLE / runtime NOT VERIFIED** |
| Redis/queue | None observed or claimed | **NOT APPLICABLE / runtime NOT VERIFIED** |
| Background workers | None observed | **NOT VERIFIED** |

The site is effectively a static frontend plus one serverless AI proxy. It does not currently depend on a customer-managed origin server for public functionality.

---

## 8. Persistent data and storage

| Data type | Claimed/observed location | Persistence | Verification |
| --- | --- | --- | --- |
| Uploaded documents | Browser memory / object URLs for browser tools | None server-side | **Source claim; runtime NOT VERIFIED** |
| AI input text | Sent to Sarvam through `/api/ai` | Upstream provider policy unknown | **Request path VERIFIED; retention NOT VERIFIED** |
| Preferences | Browser LocalStorage | Browser-local | **Source claim** |
| Job metadata | None on live site; optional backend uses memory | Lost on restart | **Optional backend not deployed** |
| Application database | None | Not applicable | **No DB dependency in source; runtime NOT VERIFIED** |
| Logs | Cloudflare Worker observability / edge logs | Provider-controlled | **Configuration present; retention NOT VERIFIED** |

There is no database backup to retrieve from the public surface. That does not prove no private data exists, but the source, dependency list and public API surface are all consistent with the documented database-free design.

---

## 9. Environment variables and secret storage

Only names and locations are recorded. No values were read.

| Name | Purpose | Storage location | Status |
| --- | --- | --- | --- |
| `SARVAM_API_KEY` | Server-only Sarvam 105B API key | Cloudflare Worker secret (per docs) | **Name confirmed; value not accessed** |
| `SARVAM_API_URL` | Optional Sarvam endpoint override | Worker environment | **Name confirmed** |
| `SARVAM_MODEL` | Optional model override, default `sarvam-105b` | Worker environment | **Name confirmed** |
| `ALLOWED_ORIGINS` | Comma-separated extra origins allowed to call `/api/ai` | Worker environment | **Name confirmed** |
| `AI_RATE_LIMIT` | Requests per IP per window; default 20 | `wrangler.jsonc` var | **Value confirmed** |
| `AI_RATE_WINDOW_SECONDS` | Rate-limit window; default 600 | `wrangler.jsonc` var | **Value confirmed** |
| `NEXT_PUBLIC_APOS_API_URL` | Optional processing-server origin | Build-time environment | **Name confirmed; not set publicly** |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL | Build-time environment | **Name confirmed** |
| `CORS_ORIGINS` | FastAPI allowed origins | Optional backend environment | **Name confirmed; backend not deployed** |
| `APOS_MAX_UPLOAD_MB` | Optional backend upload cap | Optional backend environment | **Name confirmed** |
| `APOS_MAX_FILES` | Optional backend file-count cap | Optional backend environment | **Name confirmed** |
| `APOS_MAX_OUTPUT_MB` | Optional backend output cap | Optional backend environment | **Name confirmed** |
| `APOS_MAX_PDF_PAGES` | Optional backend page cap | Optional backend environment | **Name confirmed** |
| `APOS_MAX_CONCURRENT` | Optional backend concurrency cap | Optional backend environment | **Name confirmed** |
| `APOS_TRUST_X_FORWARDED_FOR` | Trust proxy header flag | Optional backend environment | **Name confirmed** |
| `APOS_RATE_LIMIT_REQUESTS` | Optional backend rate limit | Optional backend environment | **Name confirmed** |
| `APOS_RATE_LIMIT_WINDOW` | Optional backend rate window | Optional backend environment | **Name confirmed** |
| `ANTHROPIC_API_KEY` | Optional server AI extra (commented out) | Optional backend environment | **Not configured as far as source shows** |

The backup deliberately contains only `.env.example`-style templates and no real secret values.

---

## 10. Monitoring, logging and backup

| Control | Finding | Status |
| --- | --- | --- |
| Worker observability | `observability.enabled: true` in `wrangler.jsonc` | **STRONG INFERENCE** |
| Edge NEL reporting | `NEL` / `Report-To` headers present | **VERIFIED** |
| Application analytics | No analytics beacon observed in HTML; Cloudflare may inject edge scripts | **NOT VERIFIED** |
| Log retention | Not accessible | **NOT VERIFIED** |
| Alerting | No configuration found | **NOT VERIFIED** |
| Scheduled backups | None found in repository or public docs | **NOT VERIFIED** |
| Existing rollback | Redeploy previous commit/Worker version inferred | **NOT VERIFIED remotely** |
| Backup restore tested | Local source restore and build tested | **PASS locally** |
| Remote restore tested | No credentials/origin access | **BLOCKED** |

---

## 11. Access matrix

| Access | Available? | Notes |
| --- | --- | --- |
| Public HTTPS site | Yes | Read-only |
| Public GitHub source | Yes | Exact commit cloned |
| Local older source snapshot | Yes | `C:\Users\devas\Downloads\APOS`, 39 tools |
| Cloudflare dashboard/API | **No** | No account access |
| Worker version history | **No** | Requires Cloudflare access |
| DNS zone export | **No** | Requires Cloudflare access |
| GitHub repository admin/settings | **No** | Public clone only |
| Origin host/SSH | **No** | No origin exposed |
| Secret values | **No** | Deliberately not requested |
| Billing/plan information | **No** | Not accessible |
| Database | **None identified** | Runtime not verifiable |

---

## 12. Risks and unknowns

1. **No verified remote backup.** The source and public artifacts are backed up, but Cloudflare configuration, Worker version history and secret inventory are not.
2. **Hosting account is a single point of failure.** Losing access to the Cloudflare account would make rollback and re-deployment difficult even with source backups.
3. **Exact deployment provenance is inferred.** The public commit and artifact hashes strongly match, but the actual deployed bundle hash is not visible.
4. **The optional FastAPI service is not deployed.** It should not be treated as part of the live architecture.
5. **No customer-managed server means no OS/spec inventory.** Serverless limits and quotas are account-level facts that are currently unknown.
6. **No scheduled backup or monitoring evidence.** These may exist in the Cloudflare account; they are not visible publicly.

---

## 13. Actions required to close inventory gaps

These are **not authorized** in this task; they are the minimum access needed before any replacement decision:

- Export Cloudflare DNS records and Worker configuration.
- Record the current Worker version ID and deployment timestamp.
- Confirm the Worker secret names (not values) and the account plan.
- Export or screenshot the Cloudflare analytics/WAF/rate-limit configuration.
- Confirm whether any analytics, Logpush or R2/DO/KV bindings exist.
- Confirm there is no database or persistent storage outside the repository.
- Record the approved rollback owner and maintenance window.

Until these are available, the infrastructure inventory remains **partial** and remote restore remains **BLOCKED**.

---

## 14. Actions not performed

- No Cloudflare account login or API call with credentials.
- No DNS, zone, Worker, route, tunnel, WAF, cache or TLS change.
- No production file or service modification.
- No secret value read, copied or printed.
- No hosting purchase or firewall change.
