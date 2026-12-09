# APOS Phase 9 — Pre-Audit Inventory

**Date:** 22–23 November 2026  
**Phase:** 9 — Complete Product QA, Security, Performance and Reliability Audit  
**Status:** Audit complete; Phase 9 reports generated.

---

## 1. Purpose and scope

This inventory records the state of APOS before Phase 9 remediation. Phase 9 is an
audit and correction phase, not a feature phase. The audited product is the APOS
workspace and its local API, not the acquired upstream projects that remain in
`acquisitions/` for reference.

Scope:

- 15 studios.
- 43 registered tools: 40 Available, 1 Conditional, 2 Planned.
- APOS web application in `apps/apos-web`.
- APOS local FastAPI service in `apps/apos-api`.
- Browser-local and local-service processing paths.
- File lifecycle, security, privacy, dependencies, performance, responsive
  behaviour, accessibility and production readiness.

Out of scope for implementation in Phase 9:

- Implementing `compress-pdf` as a new feature.
- Implementing `translate-document` without an approved model/provider.
- Installing LibreOffice or promoting `office-to-pdf` to Available.
- Deploying APOS publicly or starting Phase 10.

---

## 2. Repository and change-control baseline

| Item | Recorded value |
| --- | --- |
| Workspace | `C:\Users\devas\OneDrive\Desktop\APOS` |
| Git repository | Not present in the workspace root |
| Current branch / commit | Not applicable |
| Working tree | Filesystem workspace; no Git status to compare |
| Preflight backup | `backups/2026-11-22_phase9-preflight/` |
| Backup contents | 441 files (apps, scripts, docs, package manifests; build output and virtual environments excluded) |
| Node.js | v24.21.0 |
| npm | 11.19.0 |
| Python | 3.12.10 |
| Browser used for automated checks | Microsoft Edge, Playwright headless |
| Primary platform | Windows, AMD64 |

No destructive cleanup, history rewrite, reset or deployment was performed.

---

## 3. Product registry baseline

The live registry in `apps/apos-web/src/lib/tools.ts` was the authoritative
inventory.

| Measure | Count |
| --- | ---: |
| studios | 15 |
| registered tools | 43 |
| Available | 40 |
| Conditional | 1 |
| Planned | 2 |
| In development | 0 |

The Conditional tool is `office-to-pdf`. The Planned tools are `compress-pdf`
and `translate-document`. The exact 43/15 totals were preserved throughout the
audit.

### Studio distribution

| Studio | Tools |
| --- | ---: |
| PDF Essentials | 5 |
| PDF Conversion | 6 |
| PDF Editor | 3 |
| PDF Organizer & Layout | 3 |
| PDF Security & Signature | 3 |
| PDF Repair & Optimization | 3 |
| Image Studio | 3 |
| OCR & Scanning Studio | 1 |
| Document Studio | 3 |
| Spreadsheet Studio | 2 |
| Presentation Studio | 1 |
| AI Studio | 2 |
| Automation Studio | 2 |
| Utility Studio | 3 |
| Developer Studio | 3 |
| **Total** | **43** |

The registry has no hidden extra tools, duplicate IDs or unregistered studio
pages. All tool IDs and routes were preserved.

---

## 4. Existing implementation architecture

### Frontend

- React 19 + TypeScript + Vite 6.
- Tailwind CSS 4 design tokens with light, dark and system themes.
- React Router routes for `/`, `/tools`, `/studios`, `/studios/:id`,
  `/tools/:id` and development pages.
- Browser-local PDF processing uses `pdf-lib`, `pdfjs-dist` and `fflate`.
- Image processing uses browser canvas and image decoding code.
- OCR uses bundled Tesseract.js worker/core/language assets under `/tesseract`.
- Markdown/CSV/Text rendering uses browser libraries including `markdown-it`,
  `pdfmake` and `pdf-lib`.
- Local-service operations use same-origin `/api/convert`, `/api/security` and
  `/api/inspect` calls through the Vite proxy during development.

### Backend

- Python 3.12, FastAPI, Uvicorn.
- Modular monolith: routers for conversion, security and inspection.
- In-memory `JobStore`; no database, Redis or persistent job store.
- Temporary input/output directories under the OS temp root, configurable with
  `APOS_CONVERSION_TEMP`.
- Single-use, expiring download tokens.
- File-signature validation, bounded request sizes, rate limiting, bounded
  concurrency and timeouts.
- LibreOffice adapter is present but disabled and conditional.

### Infrastructure

- No Dockerfile, Compose file or production reverse-proxy configuration exists
  in the workspace.
- Development services are launched by `scripts/development/launcher.mjs`.
- APOS web runs on `127.0.0.1:5173`; APOS API on `127.0.0.1:8000`.
- Acquired projects run on separate loopback ports and are not part of the APOS
  document-processing path.
- `scripts/development/static-server.mjs` provides CSP and security headers for
  the static Parchment acquisition, not for the APOS Vite application.

---

## 5. Pre-audit test evidence

The following results were recorded before Phase 9 changes. They are the
baseline, not the final results.

| Suite | Baseline |
| --- | --- |
| Unit tests | 68/68 passed |
| API/pytest | 41/41 passed |
| Phase 3 tool checks | 138/138 passed |
| Phase 3 security checks | 3/3 passed |
| Phase 4 tool checks | 175/175 passed |
| Phase 4 security checks | 13/13 passed |
| Phase 5 tool checks | 152/152 passed |
| Phase 5 security checks | 24/24 passed |
| Phase 6 checks | 121/121 passed |
| Phase 7 checks | 139/139 passed |
| Phase 8 checks | 120/120 passed |
| Browser regression | 84/84 passed |
| Main verification | 279/280, 0 failed, 1 skipped |

The single skipped verification item was `Parchment: dependencies installed`,
with the reason `no package manager; static files only`. It does not represent
an untested APOS tool.

---

## 6. Existing processing limits and safety controls

Key limits found during inspection:

| Control | Value |
| --- | --- |
| Browser PDF file size | 100 MB per PDF |
| Browser total operation size | 250 MB |
| Merge files | 20 maximum |
| Split outputs | 100 maximum |
| Compare | 50 MB per PDF, 100 pages |
| PDF to JSON | 50 MB, 300 pages, 100,000 text items |
| OCR | 25 pages, 25 MB, maximum rendered side 5,000 px |
| Local-service upload | 50 MB |
| Local-service pages | 300 |
| Local-service timeout | 120 seconds |
| Local-service concurrency | 2 (configurable) |
| Conversion rate limit | 20 jobs per 60 seconds |
| Job TTL | 600 seconds |
| Inspector cap (new in Phase 9) | 300 pages, 500 fonts, 1,000 images, 2,000-character metadata values |

These are product limits, not engine capability claims. Phase 9 did not raise
them to make tests pass.

---

## 7. Security and privacy baseline observations

Before remediation:

- CORS allowed only the local development/preview origins.
- No wildcard CORS origin was configured.
- API binds to loopback by design.
- Host-header validation was absent; a request with a spoofed `Host` header was
  accepted by the running service.
- Upload validation checked PDF headers and Office ZIP/OLE signatures.
- Password and certificate fields were not placed in URLs or local storage.
- Temporary output directories were not cleaned after an API restart because
  the in-memory job registry was lost.
- The PDF Inspector had no page/resource caps.
- Batch cancellation left `processing` items in a state that could block a
  retry.
- The dark-theme primary button and faint text tokens had contrast ratios below
  WCAG AA in measured combinations.
- The mobile navigation drawer had no focus trap, Escape handling or focus
  restoration.
- No APOS analytics, external OCR endpoint or external AI provider was found in
  executable frontend code. The only external URLs in source were repository
  links and acquired-project descriptions.

These observations were converted into the remediation log and verified after
correction.

---

## 8. Known registry exceptions at audit start

### `compress-pdf`

- Status: Planned.
- No APOS implementation.
- Existing design references: Parchment compress page, PDF Toolkit `compress`,
  OffPDF compress path, PDF Master compress service.
- Recommended safe path: a lossless structural optimization implementation
  using permissively licensed components, clearly labelled as structural
  cleanup rather than image downsampling. Do not introduce AGPL/GPL engines.
- Phase 9 did not implement it.

### `translate-document`

- Status: Planned.
- No approved local model, external provider, credentials or consent flow.
- A dictionary-only or fabricated translation is not acceptable.
- Recommended path: an approved local model or an explicitly configured,
  consent-gated provider with a documented data-transfer and retention policy.
- Phase 9 did not implement it.

### `office-to-pdf`

- Status: Conditional.
- LibreOffice is not installed in the audit environment.
- The adapter is disabled unless `APOS_ENABLE_LIBREOFFICE=1` is set and a
  `soffice` binary is found.
- The UI correctly reports the missing prerequisite and does not produce a fake
  conversion.
- It remains Conditional.

---

## 9. Audit environment limitations

The following were not available and are reported as unverified rather than
passed:

- Real iOS or Android hardware.
- Firefox and WebKit browser engines.
- Dedicated screen-reader testing (NVDA, JAWS, VoiceOver, TalkBack).
- Public DNS, TLS certificate, reverse-proxy and production hosting tests.
- LibreOffice, Ghostscript, Poppler, PyMuPDF or other system conversion
  software.
- Long-duration soak testing beyond the measured stress scenarios.

Automated browser checks used Microsoft Edge (Chromium) under Playwright.

---

## 10. Pre-audit conclusion

APOS had a real, working 43-tool registry and broad test coverage. The audit
identified genuine reliability, security and accessibility defects, but no
evidence of fake tool implementations or silent external document transfer.
The next reports record the tool-by-tool results, the confirmed findings and
the remediation evidence.
