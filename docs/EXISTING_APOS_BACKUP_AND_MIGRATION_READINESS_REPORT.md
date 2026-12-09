# Existing APOS Backup and Migration Readiness Report

**Report date:** 23 November 2026  
**Live site:** `https://apos.nxtgensec.org`  
**Backup ID:** `20261123T073821Z`  
**Authorization:** Read-only public audit, local backup and rollback planning only  
**Production changes made:** **None**

> **Decision update (24 November 2026):** Option C was explicitly selected — the live Next.js site and the new Vite/FastAPI repository remain independent, with no public deployment or migration. This report remains the pre-decision readiness assessment. See `docs/APOS_OPTION_C_DECISION_REPORT.md`, `docs/APOS_DUAL_DEPLOYMENT_OPERATIONS.md` and `docs/APOS_FEATURE_CONVERGENCE_ROADMAP.md`.

---

## 1. Bottom line

The existing live APOS site is healthy and still serving HTTP 200. Its public surface, exact source commit and a reproducible build have been backed up and verified. A local restore simulation passed. **Remote restore is blocked** because Cloudflare account, Worker version history, DNS zone export and secret access are unavailable.

The new Vite/FastAPI repository is **not** a drop-in replacement for the live site:

- Live: 43/43 tools `available`, including Sarvam 105B AI.
- New: 43 tools, but 40 `available`, 1 `conditional`, 2 `planned`.
- New has **no generative AI**; its “Summarize Document” is a local extractive summarizer.
- 15 live tools have no direct new equivalent, and live `Compress PDF` is only `planned` in the new repo.
- New adds useful capabilities: batch conversion, N-up, crop, flatten, image compress/resize, PDF-to-JSON, PDF Inspector, API Playground, page counter and certificate signing.

**Recommended immediate state:** keep both implementations independent (Option C). Do not replace the live site until remote rollback, AI parity, missing tools and URL redirects are resolved and explicitly approved.

---

## 2. Existing live website findings

| Item | Finding |
| --- | --- |
| HTTP status | 200 |
| HTTP→HTTPS | 301 |
| Edge | Cloudflare (`server: cloudflare`, `cf-ray`, cache HIT) |
| Framework | Next.js 16.4.5 static export, React 19 |
| Public routes | 69 captured, **69/69 HTTP 200** |
| Sitemap | 63 URLs: 5 top-level + 43 tools + 15 studios |
| Tools | 43, all marked `available` |
| Studios | 15 |
| API | `POST /api/ai` only |
| AI | Sarvam 105B; key apparently configured |
| FastAPI backend | Not deployed (`/api/v1/*` 404; `api.nxtgensec.org` NXDOMAIN) |
| Accounts | None observed |
| Database | None claimed in source; runtime NOT VERIFIED |
| TLS | Google Trust Services WE1, valid to 4 Feb 2027 |
| HSTS | Present |
| CSP | Allows inline scripts, jsDelivr, Google Fonts, Cloudflare Insights |

At final check (`2026-11-23T07:57:15Z`), the home page returned 200 and `/llms.txt` still matched SHA-256 `efc6082b...`. No production action was taken.

Full detail: `docs/EXISTING_APOS_LIVE_SITE_AUDIT.md`

---

## 3. Infrastructure inventory findings

| Component | Finding | Status |
| --- | --- | --- |
| Hosting | Cloudflare Workers + static assets | Strong inference |
| DNS | Cloudflare nameservers; proxied A/AAAA | Verified |
| Origin server | No traditional origin observed | Strong inference |
| Deployment | `npm run build` + `wrangler deploy` per repository | Strong inference |
| Worker route | `apos.nxtgensec.org` custom domain | Strong inference |
| AI secret | `SARVAM_API_KEY` Worker secret | Name only; value not accessed |
| TLS | Cloudflare edge certificate | Verified public certificate |
| Database | None claimed | Runtime NOT VERIFIED |
| Monitoring | Worker observability enabled in config | Strong inference |
| Backup schedule | None found | NOT VERIFIED |
| Remote rollback | Worker version/redeploy inferred | NOT VERIFIED |
| Cloudflare account | No access | **BLOCKED** |

**Critical gap:** there is no verified export of the Cloudflare zone, Worker versions, bindings, WAF rules, analytics or secret inventory. Source/public backups are strong, but account-level recovery is not proven.

Full detail: `docs/EXISTING_APOS_INFRASTRUCTURE_INVENTORY.md`

---

## 4. Feature inventory findings

- 43 live tools across 15 studios.
- Processing modes: 38 browser-local, 3 Sarvam AI, 2 browser-with-optional-server.
- Live-only capabilities include PDF forms, delete/duplicate/blank pages, redaction, PDF-to-HTML, PDF-to-Markdown, image OCR, document/spreadsheet/presentation editors, AI assistant, AI document agent, Convert anything and Document Passport.
- Live `Compress PDF` is available; new `Compress PDF` is planned.
- Live `Document summary` is generative Sarvam AI; new `summarize-document` is local extractive only.
- Live `Sign PDF` is visual only; new backend supports certificate signing and verification.
- No accounts, database or persistent server document store were found in source or public behavior.

Full detail: `docs/EXISTING_APOS_FEATURE_INVENTORY.md`

---

## 5. Backup artifacts and checksums

Backup root:

```text
backups/existing-live-apos/20261123T073821Z/
```

Total size: approximately **12.5 MB**.

| Component | Contents | Size | Complete? |
| --- | --- | ---: | --- |
| `public/` | 69 public route bodies/assets | 3.73 MB | Yes for public capture |
| `source/` | Exact live source, Git bundle, older candidate | 8.66 MB | Yes |
| `meta/` | Audit, headers, TLS, transport, restore, manifest | 0.13 MB | Yes |

### Source checksums

```text
e92eb38edc4b2169c36609f1d91433f1caa83f356c1de7550ccaf35fb7bccffa  APOS-live-source-1c42d965-20261123T073821Z.tar.gz
dcc30a81357c90eb1fbbb083614d1bf5a7e8284242ea72d9fa7603f35f157465  APOS-live-git-1c42d965-20261123T073821Z.bundle
17a44f6d70de987ee51e252f49c7aa4ed1b518b013eea1c14b72b14dae45fbbb  APOS-source-20261123T073821Z.tar.gz
b28980598f35217f16d3224b07556691be174a66d8fac7e6a8b353d6f589ae03  APOS-git-20261123T073821Z.bundle
```

### Key public baseline hashes

```text
efc6082bf5ea92bd060ef43fc5a3f7218489a77d0ff2437c68456987b168e2e5  /llms.txt
174f48529238b9210dc86e4817d732e4fb98204a914526b202a057d3539db2e2c  /robots.txt
149172b32efac1bf27b73b571494962e87b06b96bfd2df07e78e983e1ca35c76  /sitemap.xml (capture time)
395562bc950b19b84bbce86c18b3b2af45e53f8b05014a2fa2828d229e36728a  / (capture time; Cloudflare injection varies)
```

The consolidated manifest with all 69 public and 4 source artifact checksums is:

```text
backups/existing-live-apos/20261123T073821Z/meta/backup-manifest.json
```

> **Do not use** `backups/existing-live-apos/20261123T073753Z`. It is an incomplete first capture (11 routes, no source) retained only for history.

---

## 6. Backup verification status

| Check | Result | Evidence |
| --- | --- | --- |
| Public route capture | **PASS — 69/69 HTTP 200** | `meta/headers.json` |
| Sitemap parsed | **PASS — 63 URLs** | `meta/audit-summary.json` |
| Tools/studios parsed | **PASS — 43 / 15** | `meta/audit-summary.json` |
| Exact live-source commit identified | **PASS — `1c42d965`** | Git clone and sitemap timestamp |
| Source archive checksum | **PASS** | SHA-256 recomputed |
| Git bundle verification | **PASS — complete history** | `git bundle verify` |
| Clean build | **PASS** | `npm ci`, `npm run build` |
| `llms.txt` live vs build | **MATCH** | `efc6082b...` |
| `robots.txt` live vs build | **MATCH** | `174f4852...` |
| `sitemap.xml` live vs build | **DIFF — lastmod only** | Build time, not content |
| HTML live vs build | **DIFF — Cloudflare-injected 1,114-byte script + build IDs** | Consistent across pages |
| Local source extraction | **PASS** | `.apos/restore-existing-live-remote` |
| Local serve simulation | **PASS — 7/7 routes 200** | `meta/restore-local-simulation.json` |
| Secrets in backup | **NO** | `.env.example` only |
| Database backup | **NOT APPLICABLE / runtime NOT VERIFIED** | No DB evident |
| Cloudflare configuration export | **BLOCKED** | No account access |
| Remote restore | **BLOCKED** | No credentials/origin access |

**Important:** the public `public/` capture is not a standalone deployable site. It has flattened filenames and no complete `_next/` asset tree. The deployable restore path is the exact source archive + `npm ci` + `npm run build`.

---

## 7. Restore readiness

| Level | Scope | Status |
| --- | --- | --- |
| L0 | Inspect captured public artifacts | **READY** |
| L1 | Extract source, install, build, serve locally | **PASS** |
| L2 | Redeploy to Cloudflare Worker | **BLOCKED** — no account |
| L2b | Restore optional FastAPI backend | **NOT APPLICABLE** — not deployed |
| L3 | Roll back DNS/routing | **BLOCKED** — no zone access |
| L4 | Full production recovery with secret/TLS verification | **BLOCKED** |

Estimated recovery time with access: **30–60 minutes** for a static Worker redeploy; **1–4 hours** for full verification and any DNS/secret work. These are planning estimates, not measured production times.

Full procedure: `docs/EXISTING_APOS_ROLLBACK_PLAN.md`

---

## 8. Comparison of both APOS implementations

| Dimension | Live Next.js | New Vite/FastAPI |
| --- | --- | --- |
| Public status | Live | Not deployed |
| Tools | 43/43 available | 40 available, 1 conditional, 2 planned |
| AI | Sarvam 105B (3 tools) | None generative; local extractive summary |
| Frontend | Next.js static export | Vite SPA |
| Backend | Cloudflare Worker `/api/ai` | FastAPI conversion/security/inspect API |
| Hosting | Cloudflare serverless | Docker host + nginx + FastAPI |
| Database | None | None |
| Accounts | None | None |
| Storage | Browser-local; no server documents | Browser + private temp volume |
| Security headers | Weaker CSP, missing API headers | Stricter self-only CSP |
| Certificate signing | Visual signature only | Cryptographic signing/verification |
| Batch engine | No generic batch engine | Yes |
| License | MIT | UNLICENSED / no root LICENSE |
| Operational complexity | Low | Medium–high |
| Rollback | Worker version/redeploy (untested) | Image-tag rollback (tested locally) |

### Live-only tools (15)

`pdf-forms`, `delete-pdf-pages`, `duplicate-pdf-pages`, `add-blank-pdf-pages`, `redact-pdf`, `pdf-to-html`, `pdf-to-markdown`, `ocr-image`, `document-editor`, `spreadsheet-editor`, `presentation-editor`, `ai-assistant`, `ai-document-agent`, `universal-converter`, `document-passport`.

Plus `compress-pdf` is live-available but new-planned.

### New-only capabilities

N-up, crop, flatten, image compress, image resize, batch conversion, PDF-to-JSON, PDF Inspector, API Playground, page counter, certificate signing, Docker/nginx packaging.

### Route compatibility

15 live route paths exist in the new app (14 available equivalents + `compress-pdf` planned); 13 have changed routes/IDs; 15 have no new equivalent. Replacement requires an approved 301 redirect map and a decision on removed tools. See `docs/APOS_DEPLOYMENT_COMPARISON.md`.

---

## 9. Data migration risks

| Risk | Assessment |
| --- | --- |
| User accounts | None; no migration needed |
| Server-side documents | None claimed; runtime not independently verified |
| Database | None identified; no database backup possible or necessary if confirmed |
| Browser preferences | Origin/key-scoped; low impact if reset |
| AI history | None found |
| Feature loss | **High** — 15 live-only tools + AI + compress regression |
| SEO/bookmark loss | **High** — 13 changed routes + 15 removed routes |
| Integrations lost | **High** — Sarvam AI key/provider, Worker `/api/ai` |
| Cloudflare configuration | **High** — no export/rollback proof |
| Hidden runtime state | **Unknown** — account access required to confirm |

The absence of a database lowers data-migration risk substantially. It does not eliminate feature-loss, SEO-loss and integration-loss risk.

---

## 10. Deployment options

### Option A — Replace the existing site

**Not ready.** Requires a verified remote backup, tested remote rollback, Cloudflare routing plan, TLS plan, maintenance window, AI decision, feature-parity decision and explicit authorization.

- Indicative downtime: 60–120 minutes; rollback window 2–4 hours.
- Risk: high.
- Cost: $5–$30/month hosting + operations time, replacing current Cloudflare cost.

### Option B — Separate deployment

Keep live untouched; deploy the new stack to an approved subdomain.

- Requires a hosting target, DNS proposal, independent TLS, monitoring and backups, and no shared writable storage.
- No live downtime.
- Risk: medium (new stack only).
- Cost: $5–$30/month additional.
- Best if public validation of the new stack is required.

No subdomain was chosen, checked or created.

### Option C — Preserve both and defer deployment

Keep the live site and the new repository independent.

- No live risk, no additional hosting cost.
- No public validation of the new stack.
- Best immediate option while gaps are closed.

**Recommendation:** **Option C now.** Choose **Option B** only if a public preview is explicitly required. Choose **Option A** only after the gates in section 12 are met.

Cost figures are indicative USD planning ranges, not quotes. No purchase was made.

---

## 11. Missing access and approvals

### Missing access

- Cloudflare account, zone export, Worker version history and bindings.
- Cloudflare secret inventory (names only; values not requested).
- Cloudflare plan, billing, analytics, WAF and log retention.
- Any private GitHub repository settings, deployment environments or CI secrets.
- Origin host access, if one exists outside the Worker path.
- Confirmation that no database or persistent store exists outside the repository.

### Missing approvals

- [ ] Approval to change `apos.nxtgensec.org`.
- [ ] Approval to deploy the new stack.
- [ ] Approval for a new subdomain/DNS record (Option B).
- [ ] Approval for hosting spend.
- [ ] Maintenance window and rollback owner.
- [ ] License decision for the new repository.
- [ ] AI product decision: retain Sarvam, add another provider, or accept extractive-only.

### Missing evidence

- [ ] Remote restore test.
- [ ] Cloudflare configuration restore test.
- [ ] Secret restoration test.
- [ ] Full production TLS/header verification after a restore.
- [ ] Per-tool functional acceptance of the new stack against live behavior.

---

## 12. Recommended next step

1. **Do not replace the live site.**
2. **Preserve the current live deployment and the new repository independently** (Option C).
3. Obtain Cloudflare account access and export the zone, Worker configuration and version history.
4. Decide the AI strategy before any migration claim:
   - keep Sarvam in the new stack, or
   - add an equivalent provider, or
   - explicitly accept extractive-only summaries and remove the other AI tools.
5. Port or explicitly retire the 15 live-only tools and implement `compress-pdf`.
6. Approve a 301 redirect map for changed/removed routes.
7. Choose a license for the new repository.
8. If public validation is required, deploy the new stack separately (Option B) with independent TLS, monitoring and backups.
9. Revisit replacement (Option A) only after a remote restore has been tested and all gates are signed off.

---

## 13. Explicit list of actions NOT performed

- No DNS record created, changed or deleted.
- No Cloudflare setting, Worker route, tunnel, WAF, cache rule or version rollback changed.
- No TLS certificate issued, renewed, replaced or exported.
- No production file, service, container or database modified.
- No live site stopped, replaced or redeployed.
- No new repository deployed publicly.
- No subdomain created.
- No credentials requested, read, printed or stored.
- No secret value copied into a backup.
- No user document uploaded or processed.
- No live AI completion requested.
- No data migration performed.
- No hosting purchased.
- No firewall port opened.
- No code merged or copied from the live repository into the new repository.

---

## 14. Decision record

**Option C was selected on 24 November 2026.**

- The live Next.js site remains public and unchanged.
- The new Vite/FastAPI repository remains local and independent.
- No public deployment, replacement, migration, DNS, Cloudflare or TLS change was authorized or performed.
- Future Option A or B remains available only after the gates in `docs/APOS_OPTION_C_DECISION_REPORT.md` are met and explicitly approved.

See:

- `docs/APOS_OPTION_C_DECISION_REPORT.md`
- `docs/APOS_DUAL_DEPLOYMENT_OPERATIONS.md`
- `docs/APOS_FEATURE_CONVERGENCE_ROADMAP.md`
- `docs/APOS_OWNERSHIP_AND_LICENSE_REVIEW.md`
