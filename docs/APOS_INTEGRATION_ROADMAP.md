# APOS — Integration and Product Roadmap

**Status:** Phases 1-9 complete. Phase 10 production preparation and local
deployment simulation are complete; public deployment is blocked at the
approval gate because `apos.nxtgensec.org` already serves a different live APOS
deployment. The registry remains exactly 15 studios / 43 tools: 40 Available,
1 Conditional (`office-to-pdf`), 2 Planned (`compress-pdf`,
`translate-document`).

This document supersedes the early integration-planning version. It records the
shipped architecture and the remaining release work without pretending that
planned tools are implemented.

---

## 1. Guardrails

- One real tool at a time; no placeholder buttons.
- Browser-local processing where it is genuinely local and technically sound.
- Local APOS service only where a browser cannot perform the operation.
- No application database, Redis, cloud document storage or mandatory account.
- No AGPL/GPL engine in the default distributable build.
- Every tool has validation, defined parameters, output validation, limits,
  cleanup, error handling and tests.
- A tool moves from Planned/Conditional to Available only when its acceptance
  criteria pass.
- No public deployment until Phase 10 transport, security-header, hosting and
  operational controls are in place.

---

## 2. Completed phases

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Repository acquisition, branding, dashboard, navigation, architecture | Complete |
| 2 | Tool intelligence, source mapping, engine/licence decisions | Complete |
| 3 | PDF Essentials and browser PDF foundation | Complete |
| 4 | PDF Conversion studio and local conversion service | Complete |
| 5 | PDF Editor and Organizer studios | Complete |
| 6 | PDF Security, Repair/Optimization and OCR | Complete |
| 7 | Image, Document, Spreadsheet and Presentation studios | Complete |
| 8 | AI, Automation, Utility and Developer studios | Complete |
| 9 | Product-wide QA, security, privacy, performance and reliability audit | Complete |
| 10 | Production deployment preparation, hardening and local simulation | Complete for local stack; **public launch blocked at approval gate** |

Phase 9 detail: `docs/PHASE_9_COMPLETION_REPORT.md`  
Phase 10 detail: `docs/PHASE_10_COMPLETION_REPORT.md`

---

## 3. Current product architecture

### Browser-local

- Merge, split, rotate, extract, PDF-to-images, images-to-PDF.
- Editor overlays, watermark, page numbers, reorder, N-up and crop.
- Image conversion, compression and resizing.
- OCR with bundled Tesseract.js assets.
- Markdown/CSV/text rendering where implemented in the browser.
- Extractive summarization.
- Batch Convert, Workflow Builder, Compare, Metadata, Page Counter, PDF to JSON.
- API Playground remains a fixed local-endpoint explorer.

### Local APOS service

- PDF to Word/Excel/PowerPoint.
- Word/Excel/PowerPoint to PDF.
- Protect, Unlock, Sign, Repair, Optimize, Flatten.
- PDF Inspector.
- Office to PDF remains Conditional and disabled without LibreOffice.

### Infrastructure

- FastAPI modular monolith on loopback.
- In-memory job store with single-use, expiring download tokens.
- Isolated temp workspaces with startup and periodic orphan cleanup.
- No database, Redis or cloud file storage.
- Production Docker/Compose stack with unprivileged nginx, one-worker FastAPI,
  private temp volume and optional Cloudflare Tunnel.
- Local production stack verified at `http://127.0.0.1:8080`.
- Public hosting/DNS/TLS remains blocked pending approval because the domain
  already serves a different live deployment.

---

## 4. Phase 10 — Production deployment preparation

**Local preparation complete; public deployment blocked at approval.** The
production stack, headers, gating, storage, health checks, deploy/rollback,
backup/restore and local TLS simulation are verified. Remaining public work:

1. Build and serve the production `apps/apos-web/dist` bundle.
2. Configure HTTPS, HSTS, HTTP→HTTPS redirects and TLS certificates.
3. Add CSP, X-Content-Type-Options, Referrer-Policy, frame restrictions and
   Permissions-Policy at the production host.
4. Keep the API loopback-only behind a reverse proxy; update
   `APOS_ALLOWED_HOSTS` and CORS to the exact production origin.
5. Disable or protect `/api/dev/*`, `/api/docs` and `/api/openapi.json`.
6. Run one API worker unless a shared job store is explicitly approved.
7. Provision a dedicated, permission-restricted temp volume and monitor cleanup.
8. Add readiness checks, restart policy, log controls and operational monitoring.
9. Run cross-browser, real-mobile, screen-reader and production-like load tests.
10. Re-run the full Phase 9 regression matrix in the deployment environment.
11. Approve LibreOffice licensing/isolation before enabling Office to PDF.
12. Do not enable Translate Document without an approved model/provider and a
    consent/retention design.
13. Generate the dependency notice file, including the MPL-2.0 `certifi` notice.

Detailed checklist: `docs/PHASE_9_PRODUCTION_READINESS_GAP_ANALYSIS.md`.

---

## 5. Post-Phase-10 product roadmap

### Phase 11 — Conditional and planned tool decisions

- **Office to PDF:** install/licence/test LibreOffice separately; promote only
  after DOCX/XLSX/PPTX/ODF quality and isolation tests pass.
- **Compress PDF:** implement a permissively licensed lossless structural
  optimizer or a reviewed lossy image path. Label the capability honestly.
- **Translate Document:** approve a local model or consent-gated provider;
  document transfer, retention, credentials and model licensing.

### Phase 12 — Deeper office and conversion capabilities

- Improve PDF-to-Office reconstruction fidelity where a licensed engine exists.
- Add mixed-format bulk conversion coverage beyond the current 20-file engine.
- Expand presentation/spreadsheet layout preservation without false fidelity
  claims.

### Phase 13 — Optional offline/PWA/desktop edition

- Evaluate a packaged local-only build.
- Keep the no-database and no-silent-upload rules.
- Do not claim offline capability until the packaged build is tested.

### Phase 14 — Scale and operations

- Add production monitoring, queue visibility and resource dashboards.
- Evaluate a shared job store only with explicit architecture approval.
- Keep the default build free of AGPL/GPL dependencies.

---

## 6. Known exceptions

| Tool | Status | Blocker |
| --- | --- | --- |
| Office to PDF | Conditional | LibreOffice not installed; adapter disabled |
| Compress PDF | Planned | No APOS implementation; engine decision pending |
| Translate Document | Planned | No approved local model/provider/consent flow |

These are not marketing placeholders. Their specification pages state the
blocker and do not fabricate output.

---

## 7. Release gates

Do not deploy or promote a tool if:

- its engine licence is unresolved;
- the browser/local-service mode is not disclosed honestly;
- original-file protection or temporary cleanup is untested;
- output validation or reopening fails;
- the tool would require a placeholder result;
- the layout has not been checked at 360 px;
- privacy/network behaviour has not been verified.

Phase 9 is complete. Phase 10 local preparation is complete. Public deployment,
DNS, TLS edge changes and replacement of the existing live site require explicit
approval and access that are not present in the repository.
