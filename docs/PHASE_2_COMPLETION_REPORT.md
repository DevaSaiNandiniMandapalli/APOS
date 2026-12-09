# APOS — Phase 2 Completion Report

**Date:** 22 November 2026
**Phase:** tool intelligence, source analysis and integration architecture.
**Integration status:** **NONE.** No upstream engine was added to APOS. No APOS tool was rewritten. The product directory remains 15 studios / 43 planned tools.
**Phase 3:** not started; awaiting approval.

---

## 1. Required reports

| # | Report | Status |
| ---: | --- | --- |
| 1 | `docs/PHASE_2_TOOL_INTELLIGENCE_REPORT.md` | Complete |
| 2 | `docs/APOS_43_TOOL_SOURCE_MAPPING.md` | Complete — all 43 tools |
| 3 | `docs/PDF_TOOLKIT_ENGINE_ANALYSIS.md` | Complete |
| 4 | `docs/PARCHMENT_BROWSER_ENGINE_ANALYSIS.md` | Complete |
| 5 | `docs/OFFPDF_RUST_ENGINE_ANALYSIS.md` | Complete |
| 6 | `docs/AGPL_DEPENDENCY_IMPACT_REPORT.md` | Complete |
| 7 | `docs/LICENSE_COMPATIBILITY_MATRIX.md` | Complete |
| 8 | `docs/PROCESSING_ENGINE_COMPARISON.md` | Complete |
| 9 | `docs/APOS_NATIVE_ARCHITECTURE_PROPOSAL.md` | Complete |
| 10 | `docs/APOS_INTEGRATION_ROADMAP.md` | Complete |
| 11 | `docs/PHASE_2_COMPLETION_REPORT.md` | This file |

Supporting evidence:

- `docs/licenses/offpdf-rust-crates.json` / `.md` — 596-crate audit
- `docs/verification/upstream-mobile-results.json` — five upstream UIs at 360/390
- `docs/verification/pdf-smoke-results.json` — 38 passes / 2 blocked
- `docs/verification/parchment-browser-results.json` — 7/7
- `docs/verification/responsive-results.json` — 84/84 APOS
- `docs/verification/verify-results.json` — 90/91 (0 failed, 1 N/A)
- `docs/repository-inventory/tool-matrix.md` — 87 upstream tool entries

---

## 2. What was inspected

### Source and architecture

- All five repositories, not just READMEs.
- APOS `tools.ts` / studio catalogue (43 tools).
- PDF Toolkit Go packages, pdfcpu calls, HTTP/SSE API, job registry, paths.
- Parchment every core tool page, `common.js`, CSS breakpoints, CDN scripts,
  analytics, custom encryption, file handling.
- OffPDF Tauri commands, Rust engine modules, native-tool scripts, Cargo.lock,
  Tauri resources, CSP, validation paths.
- S-PDF Express routes, converter routes, upload limits, PyMuPDF usage, config.
- PDF Master API, operations, config/storage, native engine detection, error
  handling, file retention, URL/HTML path.

### Additional non-destructive tests

| Test | Result |
| --- | --- |
| OffPDF Cargo.lock licence audit via crates.io cache | 596 entries: 588 permissive, 8 weak, 0 unresolved |
| Upstream UIs at 360 × 800 | S-PDF, PDF Master, PDF Toolkit, OffPDF pass; Parchment home overflows 63 px |
| Upstream UIs at 390 × 844 | S-PDF, PDF Master, PDF Toolkit, OffPDF pass; Parchment home overflows 33 px |
| Parchment 17 pages at 390 px | 16 tool pages fit; `index.html` overflows |
| Parchment mobile merge | Pass — 2,261-byte PDF at 390 px |
| PDF Toolkit `OPTIONS /api/jobs` | HTTP 405, no CORS headers |
| Tauri dev | Fails: `cargo metadata: program not found` |

No destructive test was run against real user documents. All PDF fixtures are
generated test files under `.apos/fixtures`.

---

## 3. Key conclusions

1. **PDF Toolkit is the first engine candidate.** Clean Go/pdfcpu code,
   Apache-2.0, all six operations verified, loopback-only. It needs APOS-level
   auth/limits/queue/cancel/validation before exposure.
2. **Parchment is the browser reference.** pdf-lib/PDF.js are licence-compatible,
   but the implementation is CDN-dependent, analytics-bearing, unbounded and
   uses weak RC4 encryption. Use libraries, not copied pages.
3. **OffPDF is blocked and legally risky for distribution.** No Cargo; empty
   native resource directories; Poppler GPL and x265 GPL are decisive; libheif
   LGPL conditions apply.
4. **S-PDF's Node layer is clean; its converter is AGPL.** Use pdf-lib patterns;
   do not integrate PyMuPDF/pdf2docx.
5. **PDF Master is broad but AGPL-bound.** Its 20 passing operations are useful
   evidence, not an integration licence. It also has storage/security gaps.
6. **No clean high-fidelity PDF→Word/PPTX engine exists in the set.** Those
   tools require a commercial/AGPL decision or original work.
7. **The first APOS slice should be browser pdf-lib + server pdfcpu/qpdf** for
   page operations, not a broad conversion suite.

---

## 4. Recommended first implementation (Phase 3 proposal)

1. Merge PDF — browser pdf-lib, server pdfcpu fallback.
2. Split PDF — browser pdf-lib, server pdfcpu ZIP.
3. Rotate PDF — browser pdf-lib.
4. Extract Pages — browser pdf-lib.
5. Page Counter / Metadata — PDF.js / pdf-lib.
6. Repair / Optimize — qpdf/pdfcpu.
7. Protect / Unlock — pdfcpu AES-256.
8. Watermark / Page Numbers / visual Sign / Flatten — pdf-lib.
9. PDF→Images / Images→PDF / Extract Text — PDF.js/pdf-lib.
10. Office/OCR — conditional LibreOffice/Tesseract; defer AGPL paths.

No tool should be marked Available until its contract tests, limits, cleanup and
mobile layout pass. The roadmap is in `docs/APOS_INTEGRATION_ROADMAP.md`.

---

## 5. Unresolved blockers and decisions

| Topic | Status |
| --- | --- |
| PyMuPDF/MuPDF AGPL or commercial licence | Decision needed |
| Ghostscript AGPL/commercial | Decision needed; not installed |
| Poppler GPL in OffPDF | Do not bundle; replace/avoid |
| x265 GPL in static heif-rs | Rebuild/avoid; legal review |
| LibreOffice MPL/LGPL packaging | Review needed; not installed |
| Tesseract/OCR scope | Optional; not installed |
| pdfcpu crop/N-up/watermark/PDF-A support | Verify against pinned version |
| Large-file memory/performance budgets | Not benchmarked |
| Real iOS Safari/Android Chrome | Not tested |
| Parchment model licences | Unreviewed; AI pages out of scope |
| PDF→Word/Excel/PPTX high fidelity | No clean engine |
| APOS proprietary/source-available/AGPL posture | Business/legal decision |

Unknowns are explicitly marked in the specialist reports. No benchmark or
capability was invented.

---

## 6. Preservation checks

- Five acquisition repositories remain in place with `.git`, `LICENSE`, `README`.
- Upstream source was not rebranded or merged.
- No upstream licence file was modified.
- APOS tool count remains **43**; studios remain **15**; all APOS tools remain
  **planned**.
- Existing APOS UI, themes, responsive shell and development dashboard were not
  rewritten.
- No AGPL/GPL engine was added to APOS.
- No database, cloud storage, account system, telemetry or hidden upload was
  introduced.

---

## 7. Files added in Phase 2

Reports:

- `docs/PHASE_2_TOOL_INTELLIGENCE_REPORT.md`
- `docs/APOS_43_TOOL_SOURCE_MAPPING.md`
- `docs/PDF_TOOLKIT_ENGINE_ANALYSIS.md`
- `docs/PARCHMENT_BROWSER_ENGINE_ANALYSIS.md`
- `docs/OFFPDF_RUST_ENGINE_ANALYSIS.md`
- `docs/AGPL_DEPENDENCY_IMPACT_REPORT.md`
- `docs/LICENSE_COMPATIBILITY_MATRIX.md`
- `docs/PROCESSING_ENGINE_COMPARISON.md`
- `docs/APOS_NATIVE_ARCHITECTURE_PROPOSAL.md`
- `docs/APOS_INTEGRATION_ROADMAP.md`
- `docs/PHASE_2_COMPLETION_REPORT.md`

Evidence/analysis scripts:

- `scripts/analysis/rust-license-audit.mjs`
- `scripts/analysis/upstream-mobile-check.mjs`
- `docs/licenses/offpdf-rust-crates.json`
- `docs/licenses/offpdf-rust-crates.md`
- `docs/verification/upstream-mobile-results.json`

No production APOS code was changed in Phase 2.

---

## 8. Approval gate

Phase 3 has **not** started. Before implementation, approve:

1. Default engine set (recommended: pdf-lib, PDF.js, pdfcpu, qpdf).
2. Licence strategy for PyMuPDF/Ghostscript/Poppler/x265.
3. First tool slice (recommended: merge/split/rotate/extract/page count).
4. Whether browser-first or server-first orchestration is the priority.
5. Whether OCR and Office conversion are in scope.
6. Whether a commercial engine budget exists.

**Awaiting explicit approval before Phase 3.**
