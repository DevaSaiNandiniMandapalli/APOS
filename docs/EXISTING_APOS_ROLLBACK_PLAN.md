# Existing APOS Rollback Plan

**Live site:** `https://apos.nxtgensec.org`  
**Plan date:** 23 November 2026  
**Status:** Backup and local restore verified; **remote restore is BLOCKED**  
**Authorization:** No production restore, DNS change, Cloudflare change or deployment was performed

---

## 1. Purpose

This plan defines how to restore the existing live APOS site if a future deployment, migration or infrastructure change fails. It is written for the current live architecture:

```text
Internet
  -> Cloudflare edge / TLS / cache
  -> Cloudflare Worker "apos"
       -> static assets from out/
       -> POST /api/ai -> Sarvam 105B
  -> optional FastAPI processing service (source present, NOT deployed)
```

It distinguishes four different recovery levels:

| Level | Scope | Current readiness |
| --- | --- | --- |
| **L0** | Public artifact inspection | **PASS** — 69 route bodies captured |
| **L1** | Local source/build restore simulation | **PASS** — extracted, built and served locally |
| **L2** | Remote Cloudflare redeploy | **BLOCKED** — no account/credentials |
| **L3** | DNS/routing rollback | **BLOCKED** — no zone access |
| **L4** | Full production recovery with secrets and verification | **BLOCKED** — no secret/account access |

---

## 2. Recovery objectives

| Objective | Value | Basis |
| --- | --- | --- |
| RPO — server-side user documents | **Not applicable** | No persistent document store identified; source claims none |
| RPO — source/configuration | Backup at `2026-11-23T07:38Z` | Public capture + exact source archive |
| RPO — Cloudflare configuration | **Unknown** | No zone/Worker export |
| RTO — static Worker redeploy | **~30–60 minutes** with access | Estimate; depends on build cache and credentials |
| RTO — full recovery incl. DNS/secret checks | **~1–4 hours** with access | Estimate; depends on approval and propagation |
| Downtime — same Worker redeploy | Typically seconds to minutes | Cloudflare custom domain update |
| Downtime — DNS re-route | Minutes, propagation-dependent | DNS/TTL and cache behavior |
| Rollback owner | **Not assigned** | Must be assigned before any change |

These are planning estimates, not measured production recovery times.

---

## 3. Backup inventory

Backup root:

```text
backups/existing-live-apos/20261123T073821Z/
```

| Artifact | Contents | Complete? | Restore tested? |
| --- | --- | --- | --- |
| `public/` | 69 captured public route bodies and assets | Yes for public capture | Not standalone-deployable |
| `meta/audit-summary.json` | Routes, tools, studios, API probes | Yes | N/A |
| `meta/headers.json` | 69 route statuses, types, sizes, hashes | Yes | N/A |
| `meta/live-transport-evidence.json` | Redirect, full headers, DNS, AI probes | Yes | N/A |
| `meta/live-tls-evidence.json` | Certificate and TLS protocol evidence | Yes | N/A |
| `meta/backup-manifest.json` | Consolidated manifest and checksums | Yes | N/A |
| `source/APOS-live-source-1c42d965-20261123T073821Z.tar.gz` | Exact live-source tree, including `out/` | Yes | **Yes — extracted, built, served** |
| `source/APOS-live-git-1c42d965-20261123T073821Z.bundle` | Git bundle for commit `1c42d965` | Yes | **Yes — bundle verify passed** |
| `source/APOS-source-20261123T073821Z.tar.gz` | Older local 39-tool candidate | Yes | **Yes — extracted** |
| `source/APOS-git-20261123T073821Z.bundle` | Older candidate Git history | Yes | **Yes — bundle verify passed** |
| `source/SOURCE-SHA256SUMS` | Source checksums | Yes | Verified |
| `deploy/env/.env.production` | **Not included** | N/A | Must come from secret manager |
| Cloudflare zone/Worker export | **Not available** | **No** | **BLOCKED** |

> **Do not use** `backups/existing-live-apos/20261123T073753Z`. It is an incomplete first capture (11 routes, no source) retained only for history.

### Checksums

```text
e92eb38edc4b2169c36609f1d91433f1caa83f356c1de7550ccaf35fb7bccffa  APOS-live-source-1c42d965-20261123T073821Z.tar.gz
dcc30a81357c90eb1fbbb083614d1bf5a7e8284242ea72d9fa7603f35f157465  APOS-live-git-1c42d965-20261123T073821Z.bundle
17a44f6d70de987ee51e252f49c7aa4ed1b518b013eea1c14b72b14dae45fbbb  APOS-source-20261123T073821Z.tar.gz
b28980598f35217f16d3224b07556691be174a66d8fac7e6a8b353d6f589ae03  APOS-git-20261123T073821Z.bundle
```

Public baseline hashes:

```text
efc6082bf5ea92bd060ef43fc5a3f7218489a77d0ff2437c68456987b168e2e5  /llms.txt
174f48529238b9210dc86e4817d732e4fb98204a914526b202a057d3539db2e2c  /robots.txt
149172b32efac1bf27b73b571494962e87b06b96bfd2df07e78e983e1ca35c76  /sitemap.xml (capture time; lastmod changes per build)
395562bc950b19b84bbce86c18b3b2af45e53f8b05014a2fa2828d229e36728a  / (capture time; includes Cloudflare injection)
```

---

## 4. Verification already completed

| Check | Result |
| --- | --- |
| Exact source archive extracted | **PASS** |
| `package.json`, `out/`, `backend/`, `worker/`, `.env.example` present in restored tree | **PASS** |
| No `.env` secret file in archive | **PASS** |
| Git bundle verification | **PASS — complete history** |
| `npm ci` | **PASS** |
| `npm run build` | **PASS** |
| `out/llms.txt` vs live | **MATCH** |
| `out/robots.txt` vs live | **MATCH** |
| `out/sitemap.xml` vs live | **DIFF — build-time lastmod only** |
| HTML vs live | **DIFF — constant 1,114-byte Cloudflare challenge script + build IDs** |
| Local static serve | **PASS — 7/7 routes returned 200** |
| Remote deployment | **NOT ATTEMPTED** |

Local serve results:

| Route | Status | Bytes |
| --- | ---: | ---: |
| `/` | 200 | 57,996 |
| `/tools` | 200 | 105,146 |
| `/tools/merge-pdf` | 200 | 59,165 |
| `/studios` | 200 | 63,105 |
| `/llms.txt` | 200 | 10,151 |
| `/robots.txt` | 200 | 670 |
| `/sitemap.xml` | 200 | 11,034 |

The local server reported `application/octet-stream` for `sitemap.xml`; this is a local test-server MIME mapping detail, not a live-site defect.

---

## 5. Restore level L1 — local restore simulation

**Purpose:** prove the source backup can produce a working build without touching production.

Already executed successfully:

```powershell
# 1. Extract the exact live-source archive to an isolated directory.
# 2. Verify the archive and Git bundle checksums.
# 3. npm ci
# 4. npm run build
# 5. Serve out/ on loopback only and check key routes.
```

The restored tree is at:

```text
.apos/restore-existing-live-remote/
```

A second extracted copy of the older candidate is at:

```text
.apos/restore-existing-live-source/
```

No production system was involved.

**Limitation:** the public `public/` capture alone is not a deployable site. It uses flattened filenames and does not include the `_next/` asset tree. The source archive + build is the real restore path.

---

## 6. Restore level L2 — remote Cloudflare redeploy

**Status: BLOCKED.** The following procedure requires Cloudflare account access and must not be run without explicit authorization.

### Preconditions

- [ ] Written approval to change production.
- [ ] Confirmed Cloudflare account and Worker `apos`.
- [ ] Current Worker version ID recorded.
- [ ] Current DNS/route configuration exported or screenshotted.
- [ ] `SARVAM_API_KEY` available from the approved secret store.
- [ ] Maintenance window and rollback owner assigned.
- [ ] Backup checksums re-verified.
- [ ] No conflicting deployment in progress.

### Procedure

1. **Record current state**
   - Worker version ID, deployment timestamp and custom-domain route.
   - Current DNS records for `apos.nxtgensec.org`.
   - Current `/llms.txt` and `/robots.txt` hashes.

2. **Prepare the restore directory**

   ```powershell
   New-Item -ItemType Directory -Force C:\apos-restore | Out-Null
   tar -xzf backups\existing-live-apos\20261123T073821Z\source\APOS-live-source-1c42d965-20261123T073821Z.tar.gz -C C:\apos-restore
   ```

3. **Verify source integrity**

   ```powershell
   Get-FileHash backups\existing-live-apos\20261123T073821Z\source\APOS-live-source-1c42d965-20261123T073821Z.tar.gz -Algorithm SHA256
   # Expected: e92eb38edc4b2169c36609f1d91433f1caa83f356c1de7550ccaf35fb7bccffa
   ```

4. **Install and build**

   ```powershell
   Set-Location C:\apos-restore
   npm ci
   npm run build
   ```

5. **Check the build before deploying**

   ```powershell
   Get-FileHash out\llms.txt -Algorithm SHA256
   # Expected: efc6082bf5ea92bd060ef43fc5a3f7218489a77d0ff2437c68456987b168e2e5

   Get-FileHash out\robots.txt -Algorithm SHA256
   # Expected: 174f48529238b9210dc86e4817d732e4fb98204a914526b202a057d3539db2e2c
   ```

6. **Deploy with an authenticated Wrangler session**

   ```powershell
   npx wrangler deploy
   ```

   Do not paste a Cloudflare API token into a shell history, script, report or backup. Use the approved interactive login or a secret-managed environment variable.

7. **Confirm the Worker secret exists**

   ```powershell
   npx wrangler secret list
   ```

   The expected name is `SARVAM_API_KEY`. Do not print the value. If it is missing, restore it through the approved secret procedure:

   ```powershell
   npx wrangler secret put SARVAM_API_KEY
   ```

8. **Verify production** using section 10.

### Fastest alternative: Cloudflare Worker version rollback

If the previous deployment is still in Cloudflare’s version history, roll back to that version in the dashboard or API. This is usually faster than rebuilding. It is **not verified** because the account was not accessible.

---

## 7. Restore level L2b — optional FastAPI backend

There is **no public FastAPI service to restore** today:

- `/api/v1/health` → 404
- `/api/v1/tools` → 404
- `api.nxtgensec.org` → NXDOMAIN

The optional backend source is included in the live-source archive for completeness. If it is later deployed, it must have its own:

- Host and process manager.
- TLS termination or private tunnel.
- CORS/trusted-host configuration.
- Temporary workspace and cleanup.
- Independent backup and rollback procedure.

Do not present the optional backend as part of the current live rollback path.

---

## 8. Configuration and secret restore

### Configuration files

| File | Restore action |
| --- | --- |
| `wrangler.jsonc` | Restored from source archive; verify name, routes, assets and vars |
| `worker/index.ts` | Restored from source archive; built by Wrangler |
| `next.config.ts` | Restored from source archive |
| `public/_headers` | Restored from source archive; verify CSP/security headers |
| `src/lib/registry.ts` | Restored from source archive; verify 43 tools / 15 studios |

### Secrets

| Name | Storage | Restore method |
| --- | --- | --- |
| `SARVAM_API_KEY` | Cloudflare Worker secret | Approved secret manager → `wrangler secret put` |
| Any Cloudflare API token | Operator secret store | Never store in repository or backup |
| TLS private key | Cloudflare-managed | No action expected |

No secret value is included in any backup artifact. `.env.example` contains names/placeholders only.

---

## 9. Data restore

| Data | Restore needed? | Procedure |
| --- | --- | --- |
| Application database | No database identified | No restore; confirm none exists before declaring complete |
| Uploaded user documents | No persistent store identified | No restore; do not invent a document backup |
| Browser LocalStorage preferences | No | Stored in each user’s browser; not server-restorable |
| AI request history | No persistence found | No restore |
| Logs | No | Provider-side only; not part of site recovery |
| Cloudflare configuration | **Yes, if changed** | Restore from exported config or dashboard version history |

If a future investigation finds a database or persistent store, this section must be revised before any migration.

---

## 10. Validation checklist after restore

### Edge and TLS

- [ ] `http://apos.nxtgensec.org/` returns 301 to HTTPS.
- [ ] `https://apos.nxtgensec.org/` returns 200.
- [ ] `server: cloudflare`.
- [ ] TLS certificate is valid, covers `apos.nxtgensec.org`, and is not expired.
- [ ] TLS 1.2 and 1.3 accepted; TLS 1.1 rejected.
- [ ] HSTS present.

### Content

- [ ] `/llms.txt` SHA-256 equals `efc6082b...`.
- [ ] `/robots.txt` SHA-256 equals `174f4852...`.
- [ ] `/sitemap.xml` contains 63 URLs.
- [ ] `/tools` lists 43 tools.
- [ ] `/studios` lists 15 studios.
- [ ] All 63 sitemap routes return 200.
- [ ] `/manifest.webmanifest`, `/icon.svg`, `/og.png` return 200.

### Headers

- [ ] CSP matches `public/_headers`.
- [ ] `X-Content-Type-Options: nosniff`.
- [ ] `X-Frame-Options: DENY`.
- [ ] `Referrer-Policy`.
- [ ] `Permissions-Policy`.
- [ ] `Cross-Origin-Opener-Policy`.
- [ ] No `X-Powered-By`.

### API

- [ ] `GET /api/ai` returns 405 with `Allow: POST`.
- [ ] `POST /api/ai` with `{}` returns 400 `{"error":"Text is required."}`.
- [ ] `GET /api/v1/health` returns 404.
- [ ] `/api/ai` response has `Cache-Control: no-store`.
- [ ] No secret appears in client HTML/JS.
- [ ] Rate-limit headers/behavior are sane (do not exhaust the limit).

### Functional spot checks

- [ ] Open `/tools/merge-pdf` and confirm the upload control renders.
- [ ] Open `/tools/ai-assistant` and confirm the input and task selector render; do not send sensitive text.
- [ ] Open `/studios/pdf-conversion` and confirm all six tools are listed.
- [ ] Confirm no console error blocks the page.
- [ ] If a test document is used, use a non-sensitive fixture and delete it locally afterward.

---

## 11. Rollback triggers

Declare a rollback if any of the following persists after a change:

- Home page or `/tools` returns non-200 for more than 5 minutes.
- More than 5% of sitemap routes fail.
- `/api/ai` returns 5xx for all requests or the secret is missing.
- CSP or security headers are absent.
- Certificate is invalid or hostname-mismatched.
- A feature regression is confirmed in a critical tool.
- Unexpected document upload or external transmission is observed.

---

## 12. Failure modes and stop conditions

| Failure | Response |
| --- | --- |
| Wrangler authentication fails | Stop; do not attempt credential workarounds |
| Build hash differs from expected | Stop; investigate source/dependency drift |
| Worker deploys but routes 404 | Check assets binding and `run_worker_first`; roll back if unresolved |
| AI returns 503 | Secret missing; restore via approved secret procedure or accept AI outage |
| DNS route does not resolve | Revert to previous Worker custom domain; do not guess records |
| Certificate invalid | Stop; Cloudflare edge certificate must be valid before announcing recovery |
| Any sign of data loss | Stop; escalate; do not overwrite further state |

---

## 13. Rollback authority and approvals

Before any production restore, the following must be explicit:

- [ ] Approval to change `apos.nxtgensec.org`.
- [ ] Approval to use the Cloudflare account.
- [ ] Approval to restore the Worker secret if needed.
- [ ] Maintenance window.
- [ ] Named rollback owner.
- [ ] Confirmed communication channel.
- [ ] Confirmed post-restore verification owner.

---

## 14. Current blockers

| Blocker | Impact |
| --- | --- |
| No Cloudflare account access | Cannot deploy, roll back a Worker version, export DNS or inspect secrets |
| No secret value access | Cannot restore AI functionality if the Worker secret is lost |
| No Worker version history | Cannot use the fastest rollback path |
| No zone export | Cannot prove full DNS restoration |
| No remote origin | No server-level restore path to test |
| No database identified | No database restore can be planned or verified |

Remote restore is therefore **BLOCKED**, not “ready”.

---

## 15. Actions not performed

- No production restore.
- No DNS or Cloudflare route change.
- No Worker deployment or version rollback.
- No TLS certificate change.
- No secret read, write or rotation.
- No database or document restore.
- No maintenance window opened.
- No production service stopped or restarted.
