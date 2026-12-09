# APOS P1.1 — Test Report

**Date:** 24 November 2026  
**Scope:** Delete PDF Pages, Duplicate PDF Pages, Add Blank PDF Pages  
**Environment:** Windows, Node 24, Python 3.12, Edge/Chromium, local Docker `http://127.0.0.1:8080`  
**Result:** All P1.1 tests passed; existing PDF suites passed; one broader suite was interrupted by a pre-existing dev-only API Playground gate.

---

## 1. Summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **80/80** |
| Page-ops unit tests | **12/12** |
| API tests (all) | **56/56** |
| Page-ops API tests | **10/10** |
| P1.1 browser E2E on local Docker (`:8080`) | **23/23** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **43 checks passed before a dev-only API Playground step aborted** |
| Local Docker health/readiness | **PASS** |
| Live APOS | **HTTP 200, untouched** |

---

## 2. Commands run

```powershell
npm run typecheck
npm run build
npm run test:unit
npm run test:api
node scripts/verification/p1_1-page-ops-check.mjs

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:tools
npm run test:conversion
npm run test:editor
npm run test:phase6
npm run test:phase7
npm run test:phase8
```

The existing suites were given an `APOS_BASE_URL` override so they could run against the production-like local Docker URL instead of the dev port. No assertions were weakened.

---

## 3. Unit tests

File: `apps/apos-web/src/core/pdf/page-ops.test.ts`

| Area | Checks |
| --- | --- |
| Delete | Removes selected pages; preserves order; rejects all-page deletion, empty selection, out-of-range and duplicate indices |
| Duplicate | After-each, at-end, before and after orders; valid output; invalid copies; invalid placement; 500-page output limit |
| Add blank | Start insertion, empty content, A4 dimensions, landscape Letter, Legal end insertion, invalid count, invalid reference page, output limit |
| Selection | Sorting, uniqueness, empty/out-of-range rejection |

Result: **12/12 passed**.  
Full unit suite: **80/80 passed** (11 files).

---

## 4. API tests

File: `apps/apos-api/tests/test_page_ops.py`

| Test | Result |
| --- | --- |
| Capabilities | PASS |
| Delete pages + single-use download | PASS |
| Delete every page rejected | PASS |
| Duplicate after each | PASS |
| Duplicate multiple pages at end | PASS |
| Duplicate before/after reference page | PASS |
| Add blanks at beginning (A4 landscape) | PASS |
| Add blanks middle/end (Legal) | PASS |
| Invalid indices/counts/sizes | PASS |
| Malformed/empty upload | PASS |

Result: **10/10 passed**.  
Full API suite: **56/56 passed** (includes existing conversion/security/inspection tests).

### Live local API through nginx

| Check | Result |
| --- | --- |
| `GET /api/pages/capabilities` | 200; limits and 3 engines |
| `POST /api/pages/delete` with 3-page PDF, page 2 | 200; 3 → 2 pages |
| Download token | 200; 2-page PDF reopened |
| `POST /api/pages/add-blank` start, A4 landscape | 200; 3 → 4 pages |
| Download token | 200; first page empty, 4 pages |

---

## 5. Browser E2E — P1.1

Script: `scripts/verification/p1_1-page-ops-check.mjs`  
Target: `http://127.0.0.1:8080`  
Report: `docs/verification/p1_1-page-ops-results.json`

| Check | Result |
| --- | --- |
| Delete-all disabled in UI | PASS |
| Delete page count | PASS — 2 pages |
| Delete order/content | PASS — page 2 removed, pages 1 and 3 remain |
| Delete source unchanged | PASS |
| Delete no external requests | PASS — no external origins |
| Delete console | PASS — no errors |
| Duplicate preview | PASS — 4 output pages |
| Duplicate page count | PASS — 4 pages |
| Duplicate order | PASS — 1, 2, 3, 2 |
| Duplicate source unchanged | PASS |
| Duplicate no external requests | PASS — no external origins |
| Duplicate console | PASS |
| Blank preview | PASS — 5-page result, A4 landscape |
| Blank page count | PASS — 5 pages |
| Blank dimensions | PASS — 842 × 595 pt |
| Blank pages empty | PASS — no text on inserted pages |
| Original pages remain | PASS — pages 1, 2, 3 in order |
| Blank source unchanged | PASS |
| Blank no external requests | PASS — no external origins |
| Blank console | PASS |
| Mobile delete-pages | PASS — overflow 0 px |
| Mobile duplicate-pages | PASS — overflow 0 px |
| Mobile add-blank-pages | PASS — overflow 0 px |

Result: **23/23 passed, 0 failed**.

---

## 6. Existing regression suites

### Phase 3 — PDF tools

Target: `:8080`  
Result: **138/138 passed**  
Covered merge, split, rotate, extract, page counter, metadata, themes, responsiveness, source preservation.

### Phase 4 — Conversion

Target: `:8080`  
Result: **175/175 passed**  
Covered PDF-to-images, images-to-PDF, Markdown-to-PDF, PDF-to-Word/Excel/PowerPoint, Office conditional gate, validation, themes, responsiveness, source preservation.

### Phase 5 — Editor/organizer

Target: `:8080`  
Result: **152/152 passed**  
Covered text overlays, watermark, page numbers, reorder, N-up, crop, themes, responsiveness, source preservation.

### Phase 6 — Security/repair/OCR

Target: `:8080`  
Result: **121/121 passed**  
Covered protect, unlock, sign, repair, optimize, flatten, image OCR, OCR PDF, no external requests, passwords absent from storage/URLs.

### Phase 7 — Image/document/Office

Target: `:8080`  
Result: **139/139 passed**  
Covered image convert/compress/resize, extract text, Word/Excel/CSV/PowerPoint to PDF, themes, responsiveness, source preservation.

### Phase 8 — Automation/developer

Target: `:8080`  
Result: **43 checks passed, then the run aborted** at the API Playground step because the production-like build intentionally disables the dev-only endpoint selector. This is a test-environment/feature-gate mismatch, not a P1.1 regression. The existing Phase 8 report in `docs/verification/phase8-tools-results.json` is older and is **not** presented as the result of this run.

P1.1 did not modify API Playground, Batch Convert, Workflow Builder, Verify & Compare, PDF-to-JSON or PDF Inspector.

---

## 7. Build and deployment checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| Local Docker rebuild | PASS |
| `apos-web-1` healthy | PASS |
| `apos-api-1` healthy | PASS |
| `http://127.0.0.1:8080/healthz` | 200 `ok` |
| `/api/pages/capabilities` through nginx | 200 |
| API port 8000 published? | No — internal only |
| Live APOS | 200, Cloudflare, untouched |

---

## 8. Tool counts after acceptance

| Item | Before | After |
| --- | ---: | ---: |
| Tools | 43 | **46** |
| Available | 40 | **43** |
| Conditional | 1 | **1** |
| Planned | 2 | **2** |

The three new entries have `testStatus: "verified"`. No existing status was changed.

---

## 9. Known test limitations

- Phase 8 could not complete against the production-like build because API Playground is dev-only; this is documented rather than hidden.
- Browser E2E uses the existing synthetic `sample-3page.pdf` fixture, not user documents.
- API tests use FastAPI `TestClient` plus one live nginx/API smoke check.
- No load/stress test was run for 500-page outputs; unit/API boundary tests cover rejection above the limit.
- No mobile real-device test; Playwright viewport checks at 390 px passed.

---

## 10. Conclusion

All P1.1 acceptance tests passed. Existing PDF tool, conversion, editor, security and image/document suites passed on the production-like local Docker deployment. The only incomplete broader suite is Phase 8's dev-only API Playground step, which is unrelated to the page tools.
