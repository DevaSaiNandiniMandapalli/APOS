# APOS Master Current-State Audit

**Date:** 25 November 2026  
**Mission:** APOS-MASTER-COMPLETION-2026  
**Audit type:** Read-only repository, product, security and evidence audit  
**Local application:** `http://127.0.0.1:8080` (Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local`)  
**Existing live APOS:** `https://apos.nxtgensec.org` — independent, HTTP 200, not modified  
**Classification:** **PRODUCT INCOMPLETE — OWNER ACCEPTANCE PENDING — GOVERNANCE APPROVAL PENDING — PUBLIC DEPLOYMENT NOT AUTHORIZED**

> This audit distinguishes verified implementation from UI presence, automated evidence from owner acceptance, and current results from historical results. A route returning HTTP 200 is not, by itself, evidence that a tool performs its advertised operation.
>
> **Release-stabilization update (25 November 2026):** current official Phase 4 security is **13/13** and Phase 10 production is **27/27** after test-only harness repairs; P3.2A remains **33/33 + 36/36**. See `docs/APOS_RELEASE_STABILIZATION_FINAL_REPORT.md`.

---

## 1. Executive summary

APOS is a substantially implemented local-first document workspace, not a mock shell. Fifteen studios and fifty-five registered tools are present. Fifty tools are Available and have real processing implementations behind them; one is Conditional on an absent technical dependency; four are Planned and deliberately unavailable.

The strongest areas are:

- Browser-local PDF page operations, compression, forms, secure redaction and Document Passport, each with dedicated P1 test evidence.
- Browser-local PDF to Markdown (P3.2A), with 33/33 Docker E2E checks, 36/36 independent acceptance checks and independent pdfplumber/pypdf output comparison.
- Local-service PDF to Word/Excel/PowerPoint, Office content renderers and PDF security/repair services, all bounded by signature validation, size/page limits, in-memory jobs, single-use download tokens and temporary-output cleanup.
- A clean privacy boundary: the current 51-route/8-operation network audit observed **zero external requests**.

The main gaps are:

- `office-to-pdf` cannot run because LibreOffice is not installed; the adapter is honest about this and does not fake output.
- Four AI tools remain Planned. No provider, API key, model or external AI request exists.
- PDF text editing is overlay-based, not native text/object replacement.
- Spreadsheet and presentation tools are renderers, not editors.
- PDF-to-HTML, header/footer/background/metadata editing, annotation editing, fidelity improvements and PWA/offline are not implemented.
- Owner manual acceptance has not started.
- D1–D8, legal review, public infrastructure approval and public deployment remain unresolved.
- Two existing verification scripts contain stale expectations that cause false failures against the current build; the underlying product checks pass in audit copies.

**No application source, tool availability, dependency, acquired repository, Git state, license/notices/SBOM, live APOS or infrastructure was changed during this audit.**

---

## 2. Verification method and evidence

| Evidence area | Method | Current evidence |
| --- | --- | --- |
| Registry counts | Parsed `apps/apos-web/src/lib/tools.ts` and `studios.ts` | 55 tools; 50 Available / 1 Conditional / 4 Planned; 15 studios |
| Type safety | `npm run typecheck` | **PASS** |
| Unit tests | `npm run test:unit` | **148/148**, 17 files |
| API tests | `pytest apps/apos-api/tests` | **75/75** |
| Production build | `npm run build` | **PASS**, with chunk-size warnings |
| P3.2A functional | `npm run test:pdf-to-markdown` on `:8080` | **33/33** |
| P3.2A independent audit | `.apos/p3_2a-audit-evidence.json` | **36/36 VERIFIED** |
| P1.1–P1.5 | Dedicated browser suites | 23/23, 24/24, 64/64, 57/57, 18/18 |
| Phase 3–8 | Dedicated browser suites | 138/138, 175/175, 152/152, 121/121, 139/139, 123/123 |
| Routes | `phase9-route-audit` on `:8080` | **70/70** (15 studios + 55 tools) |
| Responsive/accessibility | `phase9-responsive-a11y` on `:8080` | **828/828 layout, 207/207 theme, 138/138 contrast, 2/2 keyboard** |
| Network privacy | `phase9-network-audit` on `:8080` | **51/51 routes, 8/8 operations, 0 external requests** |
| API security probes | Audit copy against a current API instance | **16/17 pass, 1 dev-header gap, 0 failures** |
| Production security headers | Phase 10 production check | CSP, nosniff, DENY, Referrer-Policy, Permissions-Policy present |
| Production smoke | `phase10-production-check` on `:8080` | **26/27 official; 27/27 on corrected current-count audit copy** |
| Dependencies | `npm audit --omit=dev`; `pip-audit --local` | **0 known npm vulnerabilities; no known Python vulnerabilities** |
| Local services | Docker health, `/healthz`, `/api/health/ready` | **Healthy; readiness `ready`** |
| Live APOS | HTTPS request | **HTTP 200** |
| Authoritative backup | `verify-existing-live-backup.mjs` | **PASS — 79 artifacts / 184 checks** |
| Acquired repositories | Pinned revisions + working-tree inspection | Pins present; content unchanged (one line-ending status artifact) |

Evidence files:

- `docs/verification/*.json`
- `.apos/p3_2a-audit-evidence.json`
- `.apos/master-performance-evidence.json`
- `.apos/phase4-security-results-8080.json`
- `.apos/phase10-production-check-audit.json`
- `.apos/phase9-security-probes-8001.json`

---

## 3. Actual product baseline

### 3.1 Registry

| Status | Count | Tools |
| --- | ---: | --- |
| Available | **50** | See §4 and `docs/APOS_MASTER_FEATURE_COMPLETION_TRACKER.md` |
| Conditional | **1** | `office-to-pdf` |
| Planned | **4** | `translate-document`, `ai-assistant`, `generative-summary`, `ai-document-agent` |
| **Total** | **55** | 15 studios |

### 3.2 Studio distribution

| Studio | Available | Conditional | Planned | Total |
| --- | ---: | ---: | ---: | ---: |
| PDF Essentials | 5 | 0 | 0 | 5 |
| PDF Conversion | 6 | 1 | 0 | 7 |
| PDF Editor | 6 | 0 | 0 | 6 |
| PDF Organizer & Layout | 6 | 0 | 0 | 6 |
| PDF Security & Signature | 4 | 0 | 0 | 4 |
| PDF Repair & Optimization | 3 | 0 | 0 | 3 |
| Image Studio | 3 | 0 | 0 | 3 |
| OCR & Scanning | 1 | 0 | 0 | 1 |
| Document Studio | 3 | 0 | 0 | 3 |
| Spreadsheet Studio | 2 | 0 | 0 | 2 |
| Presentation Studio | 1 | 0 | 0 | 1 |
| AI Studio | 1 | 0 | 4 | 5 |
| Automation Studio | 2 | 0 | 0 | 2 |
| Utility Studio | 4 | 0 | 0 | 4 |
| Developer Studio | 3 | 0 | 0 | 3 |
| **Total** | **50** | **1** | **4** | **55** |

---

## 4. Implemented feature audit

### 4.1 Complete and independently verified

These features have dedicated implementation, automated browser/API evidence, independent output verification and current regression evidence:

| Feature | Evidence |
| --- | --- |
| P1.1 page operations (delete, duplicate, add blank) | 23/23 current page-ops suite; source-preservation and output checks |
| P1.2 Compress PDF | 24/24 current suite; measured before/after; content preservation |
| P1.3 PDF Forms (fill, create, edit) | 64/64 current suite; AcroForm reopen checks; independent pypdf inspection |
| P1.4 Secure Redact PDF | 57/57 current suite; independent image-only/text-removal inspection |
| P1.5 Document Passport | 18/18 current suite; SHA-256 match/mismatch checks |
| P3.2A PDF to Markdown | 33/33 E2E; 36/36 independent audit; independent pdfplumber/pypdf recall and table-cell checks |

Phase 3 merge/split/rotate/extract also pass 138/138 browser E2E with reopen/source checks, but they are classified under **IMPLEMENTED WITH LIMITATIONS** in the tracker because the current evidence does not include an independent parser for those four outputs. This is a conservative evidence classification, not a claim that the tools are unreliable.

### 4.2 Implemented with documented limitations

The remaining Available tools have genuine implementations and passing automated suites, but are classified as **IMPLEMENTED WITH LIMITATIONS** because at least one of the following applies: independent output verification is narrower than P1/P3.2A, fidelity is approximate, a capability is intentionally bounded, or owner acceptance is pending.

| Area | Tools | Primary limitation |
| --- | --- | --- |
| Native PDF essentials | Merge, Split, Rotate, Extract | Strong Phase 3 E2E and reopen checks, but no independent parser in current evidence |
| PDF conversion | PDF to Word, PDF to Excel, PDF to PowerPoint | Reconstructed layout is approximate; scanned PDFs need OCR |
| Browser conversion | PDF to Images, Images to PDF | Render/format limits; not a document editor |
| PDF editing | Edit PDF Text, Watermark PDF, Add Page Numbers | Text editing is overlay-based, not native replacement |
| Organizer | Reorder, N-up, Crop | Page-level operations; advanced imposition/booklet not implemented |
| Security | Protect, Unlock, Sign | Signing trust/UX limitations; no CA/trust-store management |
| Repair/optimization | Repair, Optimize, Flatten | No deep object repair or PDF/A conformance claim |
| Image | Convert, Compress, Resize | No layers, masks or advanced editing |
| OCR | OCR PDF | Bundled English only; 25-page limit; no layout reconstruction |
| Document | Word to PDF, Markdown to PDF, Extract Text | Content renderers; raw HTML not executed; safe-image policy |
| Spreadsheet | Excel to PDF, CSV to PDF | Renderers, not spreadsheet viewers/editors; no recalculation |
| Presentation | PowerPoint to PDF | Renderer, not a slide editor; animations/charts/media unsupported |
| AI | Summarize Document | Local extractive only; no generative model |
| Automation | Batch Convert, Workflow Builder | Bounded queues/steps; not a general visual flow designer |
| Utility | PDF Metadata, Verify & Compare, Document Passport, Page Counter | Metadata is read-only; compare is page-image based |
| Developer | PDF to JSON, PDF Inspector, API Playground | Same-origin allowlist; development endpoints hidden in production |

### 4.3 Conditional

| Tool | State | Evidence |
| --- | --- | --- |
| `office-to-pdf` | **Conditional** | `/api/convert/capabilities` reports `available:false`, `detected:false`, `enabled:false`; reason: LibreOffice `soffice` not found. The API returns an honest unavailable error, not fake output. |

### 4.4 Planned / not implemented

| Tool/feature | State | Blocker |
| --- | --- | --- |
| Translate Document | Planned | D5 provider/privacy approval; translation and layout design |
| AI Assistant | Planned | D5; provider gateway, consent, evaluation |
| Generative Summary | Planned | D5; groundedness evaluation |
| AI Document Agent | Planned | D5; tool permissions, audit, injection controls |
| P3.3 PDF to HTML | Not implemented | P3 owner authorization |
| P3.4 Header/footer/background/metadata editing | Not implemented | P3 owner authorization |
| P3.5 Spreadsheet viewer/editor | Not implemented | P3 owner authorization + dependency decision |
| P3.6 Presentation viewer/editor | Not implemented | P3 owner authorization + feasibility stage |
| P3.7 Annotation/object editing | Research only | P3 owner authorization |
| P3.8 Conversion fidelity/OCR-assisted paths | Research only | P3 owner authorization + dependency/licensing review |
| P3.9 Offline/PWA | Future | P3 owner authorization + service-worker design |

---

## 5. Architecture as built

### 5.1 Frontend

- React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Lucide icons.
- React Router 7 routes: overview, tools, studios, tool detail, development surfaces.
- 15-studio navigation, global search, collapsible sidebar, light/dark/system themes.
- Browser-local PDF engine: PDF.js 6.5.438 workers, pdf-lib 1.17.1, Canvas/OffscreenCanvas, fflate.
- Local-service client: same-origin `/api/*`, explicit “Local APOS service” disclosure, upload progress, cancellation and single-use download.
- Lazy-loaded tool modules. Build output includes large lazy chunks (see performance report).
- No application database, no account/login, no IndexedDB/OPFS document store. Only UI preferences use LocalStorage.

### 5.2 Backend

- FastAPI, one Uvicorn worker by design because the job registry and download tokens are process-local.
- Routers: `/api/convert`, `/api/security`, `/api/inspect`, `/api/pages`, `/api/forms`, `/api/redact`, `/api/passport`, plus `/api/health`, `/api/health/ready` and development-only `/api/dev/*`.
- Trusted host allowlist, explicit CORS origins, request-size guard before multipart parsing, signature validation, filename sanitization, per-IP in-memory rate limiting, concurrency semaphore, conversion timeout.
- No database, Redis, cloud storage or external conversion service.
- Uploaded inputs are written to per-request temporary directories and removed after the operation. Outputs live in isolated job directories with 10-minute TTL and single-use tokens.
- Cleanup runs at startup and every 60 seconds; orphan directories older than one hour are reaped.

### 5.3 Deployment

- Docker Compose: unprivileged nginx web container (UID 101), non-root API container (`apos`, UID 10001).
- Read-only root filesystems, dropped capabilities, `no-new-privileges`, PID/CPU/memory limits, tmpfs scratch.
- Web publishes only `127.0.0.1:8080`; API is internal-only.
- Optional Cloudflare Tunnel profile exists but is not active.
- Optional direct-TLS nginx profile exists but is not active; no DNS/TLS/hosting changes were made.
- Security headers are configured at nginx and confirmed on the current production build.

### 5.4 Local environment finding

On this machine, ports `8000` and `8001` are occupied by unrelated local services (including a non-APOS CTF service on `8000`). The Docker API is not published, which is correct. Development commands that assume `127.0.0.1:8000` can therefore fail or target the wrong service in this environment. Current API security probes were run against an isolated current API instance on a free port; this is an environment conflict, not an APOS production defect. Do not kill unknown port owners.

---

## 6. Security and privacy summary

Full detail: `docs/APOS_MASTER_SECURITY_AUDIT.md`.

| Control | Current state |
| --- | --- |
| External document egress | **0 external requests** in 51-route/8-operation network audit |
| Browser-local boundary | Confirmed for browser tools; no `/api/convert` upload during browser-local operations |
| File signature validation | PDF header and OOXML/OLE/ZIP container checks implemented and tested |
| Path traversal | Safe basenames; traversal probes return 404 |
| ZIP/Office bombs | Entry count, uncompressed size and compression-ratio limits |
| Resource limits | 50 MB file, 300 pages, 2 concurrent jobs, 20 jobs/min, 120 s timeout |
| Temporary lifecycle | Input deleted after operation; output deleted on download or 600 s TTL; orphan sweep |
| Download tokens | 32-byte URL-safe tokens, constant-time compare, single-use, no API access log |
| CORS/host | Restricted origins; spoofed Host rejected |
| CSP/headers | CSP, nosniff, frame DENY, Referrer-Policy, Permissions-Policy on production |
| Docker hardening | Non-root, read-only, cap-drop, no-new-privileges, resource limits |
| Dependency audit | npm 0 known; Python no known vulnerabilities at audit time |
| Residual risk | Public exposure/abuse controls, temp-volume encryption/forensic erasure, test-harness drift, no continuous monitoring |

**No Critical or High code vulnerability was identified in the current local-only configuration.** Public launch adds high residual operational/abuse risk until edge controls and monitoring are approved.

---

## 7. Performance summary

Full detail: `docs/APOS_MASTER_PERFORMANCE_REPORT.md`.

| Measurement | Current result |
| --- | ---: |
| Home cold load (Playwright, Docker) | 1,534 ms |
| Merge tool route load | 858 ms |
| PDF to Markdown route load | 800 ms |
| Merge 5-page operation | 359 ms |
| Document Passport generation | 98 ms |
| API health p50/p95 (10 samples) | 8 ms / 182 ms |
| P3.2A 3 / 20 / 300 pages | 288 / 229 / 891 ms |
| Production first byte | 150 ms |
| Production health p50/p95 | 5 / 7 ms |
| Sequential Word→PDF | 321 / 114 / 103 ms |
| 4 concurrent conversions | 568 ms wall |
| API memory | 139.8 MiB / 2 GiB |
| Web memory | 12.86 MiB / 256 MiB |

The Phase 9 all-scenario performance suite did not complete within a 40-minute timeout. Its old report is historical and is **not** presented as current. Per-job peak memory and current batch-scale throughput remain unmeasured gaps.

---

## 8. Documentation inconsistencies and historical state

The previous reconciliation corrected phase names, current counts, historical/current test counts and P3.2A status. This audit found residual lower-severity issues:

| ID | Finding | Severity | Disposition |
| --- | --- | --- | --- |
| DOC-01 | `docs/ARCHITECTURE_OVERVIEW.md` still describes the Phase 1 43-tool architecture | Low | Historical Phase 1 document; add historical banner rather than rewrite |
| DOC-02 | `README.md` references local API docs at `127.0.0.1:8000`, but that port is occupied by an unrelated service in this environment | Low | Environment-specific; production API is internal-only |
| DOC-03 | Phase 10 production check expects “40 tools available” | Medium (test harness) | Stale assertion; product shows 50; audit copy passes 27/27 |
| DOC-04 | Phase 4 security check hardcodes `127.0.0.1:5173` | Medium (test harness) | Not a product failure; audit copy on `:8080` passes 13/13 |
| DOC-05 | Overview copy says “4 tool remains Planned” / “1 tool remains Conditional” | Low | Grammar defect; no functional impact |
| DOC-06 | Older Phase/P1/P2 reports contain historical counts | Info | Preserved and labeled historical; not current claims |

No historical report or documented test count was rewritten. Some working evidence JSON files were regenerated by current runs; their pre-mission versions are preserved in `backups/2026-11-25_master-mission-preflight/docs.tar.gz`. Current results are dated 25 November 2026 and scoped to this session.

---

## 9. Technical debt

| Area | Debt | Impact |
| --- | --- | --- |
| Test harnesses | Hardcoded ports/counts in Phase 4/10 scripts | False failures; maintainers must interpret results manually |
| Test coverage | Per-tool cancellation/temp cleanup is not uniformly tested | Risk of uneven behavior under cancel/error |
| Performance | No per-job peak memory, sustained load or current 20-file batch benchmark | Capacity planning incomplete |
| Build | Large lazy chunks (Markdown-to-PDF 1.83 MB; PDF.js 500 kB; index 446 kB) | Slow first use on constrained networks/devices |
| Dependencies | No continuous SCA/SBOM release pipeline | Future vulnerability/attribution drift |
| Documentation | Many historical phase docs; some stale architectural descriptions | Onboarding and audit overhead |
| Observability | No external uptime/alerting; local status script only | Production incident detection insufficient |
| Storage | Temp volume is not encrypted/forensically erased | Residual data-at-rest risk on host compromise |
| Public service | No edge WAF/DDoS/abuse monitoring; no auth by design | Public launch needs additional operational controls |
| Governance | No root Git, license, notices, SBOM or legal review | Distribution and public launch blocked |

---

## 10. Preservation evidence

| Item | State |
| --- | --- |
| Application source changed during audit | **No** |
| Tool availability changed | **No** |
| Dependencies added | **No** |
| External AI integrated | **No** |
| Acquired repository content changed | **No** (offpdf reports a line-ending-only working-tree status; blob hash matches HEAD) |
| Root Git initialized | **No** |
| Root license/notices/SBOM published | **No** |
| Live APOS modified | **No** |
| DNS/Cloudflare/TLS/hosting changed | **No** |
| Public deployment performed | **No** |

Preflight documentation backup:

```text
backups/2026-11-25_master-mission-preflight/docs.tar.gz
SHA-256: 0485283127550be73ef94b84099c645e9079ef36b0c9ceb74d3ec54875fb64b4
```

Authoritative live backup:

```text
backups/existing-live-apos/20261123T073821Z/
Verification: PASS — 79 artifacts / 184 checks
```

---

## 11. Findings register

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| AUD-01 | Medium | `office-to-pdf` blocked by absent LibreOffice | Open — technical dependency |
| AUD-02 | Medium | No native PDF text/object editing; overlay only | Accepted limitation / P3.7 research |
| AUD-03 | Medium | No spreadsheet/presentation editors | Accepted limitation / P3.5–P3.6 |
| AUD-04 | Medium | Approximate conversion fidelity; scanned PDFs require OCR | Accepted limitation / P3.8 |
| AUD-05 | Medium | Public launch governance, legal, monitoring and edge-abuse controls absent | Open — owner/legal/infra |
| AUD-06 | Medium | Temporary volume not encrypted/forensically erased | Open — risk acceptance/deployment decision |
| AUD-07 | Low | Stale Phase 4/10 test-harness expectations | Open — test maintenance, not product |
| AUD-08 | Low | Overview grammar “4 tool remains” | Open — cosmetic |
| AUD-09 | Low | Historical Phase 1 architecture/counts remain in older docs | Open — label historical |
| AUD-10 | Low | Large lazy chunks | Open — performance backlog |
| AUD-11 | Medium | No current batch-scale/per-job memory benchmark | Open — performance backlog |
| AUD-12 | Info | Local ports 8000/8001 occupied by unrelated services | Environment note |

No Critical or High severity product defect was found in the current local build.

---

## 12. Conclusion

APOS is **not a vaporware catalogue**. The current local build contains fifty real, tested tools and one honestly unavailable Conditional tool. P1.1–P1.5 and P3.2A are the strongest verified slices. The remaining Available tools are implemented with documented limitations and automated evidence, but are not owner-accepted.

The product is **not complete** against the long-term 200+ tool vision and **not public-launch-ready**. The immediate gates are owner manual acceptance, D1–D8, qualified legal review, public infrastructure/monitoring approval and a controlled deployment decision. P3.3–P3.9 and AI runtime work require explicit authorization and must not be inferred from this audit.
