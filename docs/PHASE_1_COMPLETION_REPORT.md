# APOS — Phase 1 Completion Report

**Date:** 22 November 2026
**Boundary:** acquisition, inspection, local deployment, APOS foundation.
**Not included:** engine integration, rebranding of upstream code, or APOS tool
implementation.

---

## 1. Deliverables checklist

| # | Deliverable | Status | Evidence |
| ---: | --- | --- | --- |
| 1 | Five complete GitHub clones | Done | `acquisitions/*`, each with `.git` |
| 2 | Original source available locally | Done | verified by inventory scripts |
| 3 | Original Git histories preserved | Done | commits/remotes recorded |
| 4 | Individual installations | Done where supported | npm/pip/Go trees installed |
| 5 | Unified local development launcher | Done | `scripts/development/launcher.mjs` |
| 6 | Local APOS development dashboard | Done | `/development/dashboard`, API-backed |
| 7 | Running apps on localhost | Done | 9 processes, all `running` |
| 8 | Responsive APOS workspace | Done | 84/84 browser checks |
| 9 | White/black/red identity | Done | design tokens + screenshots |
| 10 | Light/dark/system themes | Done | persisted preference, theme tests |
| 11 | Laptop/desktop/tablet/mobile | Done | 360–1920 px tests |
| 12 | Repository inventory | Done | combined + 5 detailed files |
| 13 | Dependency and licence audit | Done with documented gaps | Node/Python/Go audited; Rust blocked |
| 14 | Functionality test reports | Done | 38 API passes, 2 blocked; 4 Parchment ops |
| 15 | Phase 1 completion report | This document | — |

---

## 2. What is running

All applications were verified at the end of Phase 1:

| Application | URL | State | Mode |
| --- | --- | --- | --- |
| APOS workspace | http://127.0.0.1:5173 | Running | React/Vite |
| APOS API | http://127.0.0.1:8000/api/docs | Running | FastAPI |
| S-PDF | http://127.0.0.1:5174 | Running | React/Vite |
| S-PDF API | http://127.0.0.1:4000/health | Running | Express |
| S-PDF converter | http://127.0.0.1:8001/health | Running | FastAPI/PyMuPDF (AGPL research) |
| Parchment | http://127.0.0.1:5175 | Running | Static + CSP |
| PDF Master | http://127.0.0.1:5176 | Running | FastAPI |
| PDF Toolkit | http://127.0.0.1:5177 | Running | Go/pdfcpu |
| OffPDF UI | http://127.0.0.1:1420 | Running | Vite UI only; native tools blocked |

**Command:** `npm run dev:all` (foreground) or `npm run dev:all:background`
(optional hidden supervisor on Windows). **Stop:** `npm run stop:all`.
**Status:** `npm run status`.

---

## 3. Verification results

### Browser / responsive

- **APOS responsive: 84/84 passed**, 0 failed, 0 skipped.
- Viewports: 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920 px.
- No horizontal overflow on `/`, `/tools`, `/studios`, `/tools/merge-pdf`,
  `/development/projects`, `/development/dashboard`.
- Mobile drawer and desktop sidebar verified.
- Light and dark themes verified.
- 43 tool links and 15 studio links verified.
- Development dashboard: 9/9 processes running, launcher active.
- **Parchment: 7/7 passed**, including 4 real PDF operations and blocked
  GoatCounter contact.

### PDF/API

- **38 passed, 0 failed, 2 blocked** on the generated fixtures.
- S-PDF: 11 passed, 1 blocked (Word→PDF, LibreOffice).
- PDF Master: 21 checks passed (20 tool operations + upload), 1 blocked
  (Compress, Ghostscript); OCR/Office/PDF-A also blocked by missing binaries.
- PDF Toolkit: 6/6 passed.
- Environment verifier: 72/73 passed, 0 failed, 1 skipped (Parchment install is
  not applicable). No real user documents were used.

### Builds

| Build | Result |
| --- | --- |
| APOS typecheck | Pass |
| APOS production build | Pass (401.32 kB JS / 32.97 kB CSS) |
| OffPDF frontend build | Pass (858.19 kB JS / 50.90 kB CSS) |
| OffPDF Tauri build | **Blocked** (no cargo) |
| S-PDF API + web build | Pass |
| PDF Master import | Pass |
| PDF Toolkit Go build | Pass (20,954,112 bytes) |
| Parchment build | Not applicable |

### Licence/dependency

- APOS npm audit: 0 vulnerabilities.
- OffPDF: 116 npm packages; 2 moderate advisories; Rust unaudited.
- S-PDF: 382 npm packages; 10 advisories (1 critical/3 high/6 moderate);
  AGPL converter.
- PDF Master: 74 Python distributions; PyMuPDF AGPL; `pip check` clean.
- Parchment: CDN libraries + GoatCounter; reviewed and partially blocked.
- PDF Toolkit: 17 Go modules, all permissive; `go vet` clean; no upstream tests.

---

## 4. What remains blocked

| Blocker | Impact | Resolution |
| --- | --- | --- |
| Rust/Cargo absent | OffPDF native build and all 23 tools | Install Rust 1.85+ and audit 596 crates |
| LibreOffice absent | S-PDF Word→PDF; PDF Master Office/HTML | Install LibreOffice, re-test |
| Ghostscript absent | PDF Master Compress/PDF-A | Install Ghostscript, re-test |
| Tesseract absent | PDF Master OCR; Parchment AI OCR | Install Tesseract/ocrmypdf, re-test |
| PyMuPDF AGPL | S-PDF converter, PDF Master | Licence decision or replacement engine |
| Parchment CDNs | Offline/self-contained operation | Mirror libraries locally with hashes |
| Parchment GoatCounter | Privacy | Blocked by CSP; remove in a future fork |
| PDF Master persistent outputs | APOS storage rule | Adapter must delete/rewrite output flow |
| APOS tools not implemented | 43 tools remain planned | Phase 2+, one real tool at a time |

---

## 5. Licensing restrictions at a glance

- **AGPL / commercial:** PyMuPDF and dependencies built on it (S-PDF converter,
  PDF Master core). Do not embed in a distributable APOS build without approval.
- **MPL-2.0:** pikepdf, ocrmypdf, lightningcss. File-level obligations.
- **LGPL-3.0:** fpdf2, img2pdf. Review static bundling.
- **Unknown:** pymupdf4llm, pymupdf_layout, clr_loader. Treat conservatively.
- **Rust:** 596 Cargo.lock entries unaudited.
- **Clean:** PDF Toolkit's Go modules; APOS's own dependencies.

See `docs/LICENSE_AUDIT.md`.

---

## 6. How to edit each source project

| Project | Frontend | Backend / engine |
| --- | --- | --- |
| APOS | `apps/apos-web/src` | `apps/apos-api/app` |
| OffPDF | `acquisitions/offpdf/src` | `acquisitions/offpdf/src-tauri/src` |
| S-PDF | `acquisitions/s-pdf/apps/web/src` | `apps/api/src`, `services/converter` |
| PDF Master | `acquisitions/pdf-master/static` | `acquisitions/pdf-master/app` |
| Parchment | `acquisitions/parchment/*.html`, `js/` | browser-only |
| PDF Toolkit | `acquisitions/pdf-toolkit/web` | `internal/` |

Each upstream keeps its own Git history and licence. Edit upstream files in
place only when intentionally researching that project; do not merge their
package trees into APOS.

---

## 7. Honest limitations of the APOS product

- APOS currently has **0 implemented document tools**. The 43-tool directory is a
  specification, not a working product.
- The APOS dashboard links to acquired implementations; it does not process
  documents itself.
- APOS's API has no upload endpoint, no job engine, and no database. That is
  intentional for Phase 1.
- The development dashboard is gated and is not a production feature.
- Browser tests used headless Edge, not real iOS/Android devices.
- No security fuzzing or malicious-PDF testing was performed.

---

## 8. Recommendation for Phase 2

Approve a narrow Phase 2 vertical slice:

1. Start with **PDF Toolkit / pdfcpu** (Apache-2.0) or **pdf-lib/pikepdf** with a
   clear licence decision.
2. Implement one real APOS tool end-to-end (merge or split) with validation,
   temporary workspace, output validation, cleanup, and tests.
3. Add the reusable batch engine only after the single-tool contract is proven.
4. Keep AGPL engines out of the distributable build until a licence decision.
5. Do not import upstream UI or branding; use APOS's own identity.

**Awaiting approval before any Phase 2 integration.**
