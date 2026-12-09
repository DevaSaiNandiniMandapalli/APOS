# APOS Option C Decision Report

**Decision:** Option C — keep both APOS deployments independent  
**Effective date:** 24 November 2026  
**Live site:** `https://apos.nxtgensec.org`  
**New repository:** local Vite/FastAPI implementation at `http://127.0.0.1:8080`  
**Production changes:** **None**

---

## 1. Decision record

The owner explicitly selected:

> **Option C — Preserve both deployments independently.**

This decision:

- Preserves the existing live Next.js APOS site and all of its public functionality.
- Preserves the new Vite + FastAPI APOS repository as a separate implementation.
- Does **not** authorize public deployment, replacement, migration, DNS changes, Cloudflare changes or TLS changes.
- Keeps the new stack local and unexposed.

No code was copied between implementations. No license was assigned or changed.

---

## 2. Existing live APOS preservation status

| Item | Status |
| --- | --- |
| Public URL | `https://apos.nxtgensec.org` |
| Availability | **HTTP 200** |
| Edge | Cloudflare |
| Framework | Next.js 16.4.5 static export |
| Public routes captured | 69/69 HTTP 200 |
| Sitemap | 63 URLs |
| Tools | 43, all marked available |
| Studios | 15 |
| AI | Sarvam 105B via `POST /api/ai` |
| FastAPI backend | Not publicly deployed |
| TLS | Google Trust Services WE1, valid to 4 Feb 2027 |
| HSTS | Present |
| DNS | Cloudflare nameservers; unchanged |
| Cloudflare configuration | Unchanged |
| Production files/services | Unchanged |
| Users interrupted | None |

The live site is preserved as the production reference. It remains the only public APOS deployment.

---

## 3. New APOS repository preservation status

| Item | Status |
| --- | --- |
| Location | Local workspace |
| Stack | React/Vite + FastAPI |
| Local URL | `http://127.0.0.1:8080` |
| Exposure | Loopback only; API port 8000 internal |
| Studios | 15 |
| Registered tools | 43 |
| Available | 40 |
| Conditional | 1 — `office-to-pdf` (LibreOffice not installed) |
| Planned | 2 — `compress-pdf`, `translate-document` |
| AI | No generative provider; local extractive summary only |
| Current release tag | `phase10-local` |
| Containers | `apos-web-1` healthy, `apos-api-1` healthy |
| API version | 0.3.0 |
| Readiness | `ready`; `officeToPdf: conditional` |
| Public deployment | **None** |
| Git history | **No repository/history yet** |

The new stack remains a separate implementation for local evaluation and future convergence work. It is not connected to the live domain or live AI endpoint.

---

## 4. Backup verification

Authoritative backup:

```text
backups/existing-live-apos/20261123T073821Z/
```

Last verification:

```text
2026-11-24T06:42:52Z
79 artifacts checked
184 checks
0 failures
PASS
```

Command:

```powershell
node scripts/verification/verify-existing-live-backup.mjs
```

Verified contents:

| Component | Result |
| --- | --- |
| 69 public route artifacts | Present and checksum-valid |
| Exact live-source archive | Present and checksum-valid |
| Exact live-source Git bundle | Present and checksum-valid |
| Older 39-tool candidate archive | Present and checksum-valid |
| Older candidate Git bundle | Present and checksum-valid |
| `SOURCE-SHA256SUMS` | Matches recomputed hashes |
| Archive required entries | `package.json`, `worker/index.ts`, `out/llms.txt`, `.env.example` present |
| Archive secret entries | No `.env`, `.dev.vars` or private-key file |
| Public `llms.txt` hash | `efc6082b...` |
| Public `robots.txt` hash | `174f4852...` |
| Local source restore | Previously PASS — build and 7/7 serve checks |

Exact live source:

```text
1c42d965f71f2af819c3017af76b75e765c06f17
```

**Do not use** `backups/existing-live-apos/20261123T073753Z/`. It is an incomplete first capture (11 routes, no source) retained only for history.

Remote restore remains **BLOCKED** because Cloudflare account, Worker version history, DNS zone export and secret access are unavailable.

---

## 5. Licensing and ownership review status

Full review: `docs/APOS_OWNERSHIP_AND_LICENSE_REVIEW.md`

### Verified

| Item | Finding |
| --- | --- |
| Live project license | MIT |
| Live copyright notice | “Deva Sai Nandini Mandapalli and APOS contributors” |
| New repository root license | **UNLICENSED**; no root `LICENSE` |
| New web package license | Missing |
| New API package metadata | No `pyproject.toml`; requirements only |
| New repository Git ownership/history | Not documented |
| Acquired projects | Five independent MIT upstream repositories |
| Acquired projects in new Docker images | **No** — Dockerfiles copy only `apps/` |
| New default AGPL/GPL engines | None in `apps/apos-api/requirements.txt` |
| Live optional backend | Contains PyMuPDF/pdf2docx and Ghostscript (AGPL/commercial) in source/Dockerfile; **not publicly deployed** |
| Code copied between implementations | No copy found; written provenance attestation still required |

### Blockers

1. New repository ownership is not documented.
2. No root license/terms for the new repository.
3. No `THIRD-PARTY-NOTICES.md` in the new repository.
4. Live backend license documentation is inconsistent about AGPL/Ghostscript.
5. No written provenance attestation for new code/adaptations.
6. No legal review of AGPL boundary, Sarvam terms or APOS trademark.

**No license was added or changed.** The new repository must not be distributed publicly until these are resolved.

---

## 6. Feature convergence roadmap summary

Full roadmap: `docs/APOS_FEATURE_CONVERGENCE_ROADMAP.md`

### Priority 0 — decisions and guardrails

- Ownership/license decision.
- AI provider and privacy decision.
- Approved route/SEO map.
- Remote backup/rollback access plan.
- Engine/license guardrails.

### Priority 1 — critical parity

- Sarvam AI foundation and the three AI tools.
- PDF forms.
- Delete/duplicate/add blank pages.
- Compress PDF (live available, new planned).
- Redaction.
- Document Passport (or explicit deferral).

### Priority 2 — broader parity

- PDF-to-HTML.
- PDF-to-Markdown.
- Image OCR.
- Universal converter.
- Certificate signing UX/trust.
- Document editor.

### Priority 3 — larger product surfaces

- Spreadsheet editor.
- Presentation editor.
- Deep engine parity and high-fidelity Office conversion.

### Key gaps

| Gap | Detail |
| --- | --- |
| AI | New stack has no generative provider; live has Sarvam 105B in 3 tools |
| Live-only tools | 15 tools + `compress-pdf` available live but absent/planned in new |
| Route compatibility | 15 same paths (14 available + compress planned), 13 changed, 15 removed |
| Editors | Document/spreadsheet/presentation editors absent in new |
| Document Passport | No new equivalent |
| Certificate signing | New has it; live is visual-only |
| Processing engines | Live optional backend has AGPL/commercial components; new default stack avoids them |

No feature was implemented, merged or copied in this phase.

---

## 7. Dual-deployment operating model summary

Full model: `docs/APOS_DUAL_DEPLOYMENT_OPERATIONS.md`

| Boundary | Live | New |
| --- | --- | --- |
| Source | Public GitHub commit `1c42d965` | Local workspace; no Git history yet |
| Config | `wrangler.jsonc` + Worker secret | `deploy/env/.env.production` local |
| Secrets | Cloudflare Worker secret | None AI; future secret manager |
| Hosting | Cloudflare Worker/assets | Docker/nginx/FastAPI local |
| Public URL | `apos.nxtgensec.org` | `127.0.0.1:8080` |
| API | `/api/ai` | Internal `/api` |
| Data | None claimed | None; private temp volume |
| Backups | `backups/existing-live-apos/...` | `backups/phase10/` |
| Monitoring | Cloudflare | `status.sh` + health endpoints |
| Release | Commit/Worker version | Image tag `phase10-local` |
| Rollback | Worker version/redeploy | `rollback.sh <tag>` |

Hard separation rules:

- No shared secrets, tunnel tokens, certificates or domains.
- No shared writable temporary storage.
- No cross-deployment API calls.
- No live domain in new CORS; no new origin in live `ALLOWED_ORIGINS`.
- No code copying until license/ownership review.
- No public deployment or DNS/Cloudflare/TLS change.

---

## 8. Remaining blockers

| Blocker | Impact | Owner/next step |
| --- | --- | --- |
| No Cloudflare account access | Remote backup/rollback unproven | Obtain authorized access/export |
| No remote restore test | Option A unsafe | Test on approved staging/rollback window |
| New repository ownership undocumented | Cannot choose/distribute license | Written ownership decision |
| No root license/notices | Public distribution blocked | Add after decision |
| No AI strategy | Feature parity blocked | Choose Sarvam/other/extractive-only |
| 15 live-only tools + compress gap | Replacement would regress | Port or explicitly retire |
| 13 changed + 15 removed routes | SEO/bookmark breakage | Approve redirect map |
| No new Git history | Collaboration/release provenance weak | Create separate repository/history |
| Live backend AGPL/commercial components | Distribution risk if image built | Keep optional/isolated or license |
| No public auth/abuse model for new stack | Public multi-user exposure unsafe | Decide before Option B |

---

## 9. Future deployment options

### Option A — Replace the live site

Not authorized. Requires:

- Complete verified remote backup.
- Tested remote restore.
- Ownership/license resolution.
- AI and feature-parity decisions.
- Approved 301 redirect map.
- Maintenance window and rollback owner.
- Explicit written authorization.

### Option B — Separate public deployment

Not authorized. Requires:

- Approved host and subdomain.
- Independent DNS/TLS.
- Independent monitoring and backups.
- No shared writable storage.
- No shared secrets or tunnel.
- Explicit approval and budget.

### Option C — Continue independently

**Current approved state.** No public deployment, no replacement, no migration.

---

## 10. Actions performed

- Re-verified the authoritative live backup (79 artifacts, 184 checks, PASS).
- Confirmed the live site remains HTTP 200 and unchanged.
- Confirmed the local stack is healthy on loopback.
- Reviewed ownership, project licenses, third-party dependencies and acquisition licenses.
- Documented the feature convergence roadmap.
- Documented the dual-deployment operating model.
- Added a repeatable backup verification script.

## 11. Actions not performed

- No DNS record created, changed or deleted.
- No Cloudflare setting, Worker route, tunnel, WAF or cache rule changed.
- No TLS certificate issued, renewed or replaced.
- No public deployment of the new repository.
- No replacement or migration of the live site.
- No production service stopped or restarted.
- No production database modified.
- No new public endpoint exposed.
- No code copied between implementations.
- No license assigned or changed.
- No hosting purchased.
- No credentials requested or printed.
- No user document uploaded or processed.

---

## 12. Next review gates

| Gate | Required evidence |
| --- | --- |
| License/ownership | Written owner decision; root license/terms; third-party notices |
| AI strategy | Provider/privacy/cost decision; no key in browser |
| Feature parity | P1 tools implemented/tested or explicitly retired |
| Route compatibility | Approved redirect map and SEO plan |
| Remote rollback | Cloudflare export + tested restore |
| Public deployment (B) | Approved host/subdomain/TLS/monitoring/backups |
| Replacement (A) | All above + explicit maintenance/rollback authorization |

**Stop condition:** no further production or public action until one of these gates is explicitly approved.

---

## 13. Final status

**Option C is in effect.** The live APOS site is preserved and serving. The new Vite/FastAPI repository is preserved locally, separate and unexposed. The backup is verified. Licensing and convergence work are documented but not executed.

No public deployment or infrastructure modification has been made.
