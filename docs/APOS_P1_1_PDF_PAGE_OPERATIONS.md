# APOS P1.1 — PDF Page Operations

**Date:** 24 November 2026  
**Scope:** New APOS Vite/FastAPI repository only  
**Status:** Implemented, tested and marked **Available**  
**Live APOS:** Untouched

---

## 1. Summary

Three page-operation tools were implemented in the new APOS repository:

| Tool | Tool ID | Route |
| --- | --- | --- |
| Delete PDF Pages | `delete-pages` | `/tools/delete-pages` |
| Duplicate PDF Pages | `duplicate-pages` | `/tools/duplicate-pages` |
| Add Blank PDF Pages | `add-blank-pages` | `/tools/add-blank-pages` |

Features:

- PDF upload through the existing secure dropzone and signature validation.
- Local page thumbnails and page-number labels.
- Multi-page selection, Select All and Clear Selection.
- Delete with empty-PDF rejection.
- Duplicate with copy count, insertion placement and expected-order preview.
- Add genuinely empty pages at beginning/end/before/after a page.
- A4, A3, Letter and Legal sizes in portrait or landscape.
- Before/after page counts.
- Progress, cancellation, error, download and reset states.
- Responsive 390 px layout with no horizontal overflow.
- Optional local FastAPI parity endpoints for API clients/tests.

No external AI, cloud converter or third-party document service is used.

---

## 2. Processing architecture

### Primary path — browser-local

```text
PdfDropzone
  -> validatePdfFile (signature, size, MIME-independent)
  -> inspectSelectedPdf (PDF.js page count + dimensions)
  -> PdfThumbnailGrid (first 80 pages rendered locally)
  -> selection/options model
  -> PdfWorkerClient
       -> pdf.worker.ts
       -> core/pdf/page-ops.ts
       -> pdf-lib copy/insert/save
       -> output reopened and page count validated
  -> DownloadPanel (Blob download)
```

The document never leaves the browser tab on the primary path.

### Optional parity path — local FastAPI

```text
POST multipart PDF
  -> validate signature (existing validator)
  -> bounded temp input directory
  -> pypdf page operation
  -> output reopened/validated
  -> in-memory job + single-use token
  -> GET /api/pages/download/{job}/{token}
  -> output directory deleted after download or TTL
```

The UI does not require the API. The endpoints exist for local API clients and automated API tests.

---

## 3. Shared page-operation core

New module:

```text
apps/apos-web/src/core/pdf/page-ops.ts
```

Exports:

- `deletePages`
- `duplicatePages`
- `addBlankPages`
- `buildDuplicateOrder`
- `validatePageSelection`
- `validateDuplicateCount`
- `validateBlankPageCount`
- `validateBlankPageSize`
- `BLANK_PAGE_SIZES`
- `DUPLICATE_PLACEMENT_LABELS`
- `pageOpsSummary`

Design decisions:

- 0-based page indices internally, matching the existing PDF engine.
- Ascending selected-page order for deterministic output.
- Output is always reopened with `loadPdfDocument` and page count checked.
- Source bytes are never mutated.
- Blank pages are created with `PDFDocument.insertPage` and no content stream.
- Duplicate copies are independent copied pages, not links.

### Duplicate placement semantics

| Mode | Result |
| --- | --- |
| After each selected page | Original page order, with `copies` copies immediately after each selected page |
| At the end | Original pages, then `copies` rounds of selected pages in ascending order |
| Before page N | Copies inserted immediately before source page N |
| After page N | Copies inserted immediately after source page N |

The UI shows the exact resulting source-page sequence before processing.

---

## 4. Limits

| Limit | Browser | Local API |
| --- | --- | --- |
| Source PDF size | 100 MB (`maxFileBytes`) | 50 MB (`MAX_PDF_BYTES`) |
| Source pages | 2,000 (`maxPagesPerFile`) | 300 (`MAX_PDF_PAGES`) |
| Output pages | 500 (`maxPageOpsOutput`) | 500 |
| Duplicate copies per page | 20 | 20 |
| Blank pages per run | 50 | 50 |
| Thumbnails | 80 | N/A |
| Worker/API timeout | 120 s | 120 s |
| Encrypted PDFs | Rejected; unlock first | Rejected; unlock first |

The API uses 1-based page numbers in its JSON form fields. The browser converts 1-based thumbnail selections to the engine’s 0-based indices.

---

## 5. File changes

### Created

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/pdf/page-ops.ts` | Shared page-operation engine |
| `apps/apos-web/src/core/pdf/page-ops.test.ts` | Unit tests |
| `apps/apos-web/src/features/pdf-editor/page-ops/PageOpsShared.tsx` | Shared file card, selection toolbar, privacy note, page-count preview |
| `apps/apos-web/src/features/pdf-editor/page-ops/DeletePagesTool.tsx` | Delete UI |
| `apps/apos-web/src/features/pdf-editor/page-ops/DuplicatePagesTool.tsx` | Duplicate UI |
| `apps/apos-web/src/features/pdf-editor/page-ops/AddBlankPagesTool.tsx` | Add-blank UI |
| `apps/apos-api/app/pages/__init__.py` | API package |
| `apps/apos-api/app/pages/ops.py` | pypdf page operations |
| `apps/apos-api/app/pages/router.py` | Local API endpoints |
| `apps/apos-api/tests/test_page_ops.py` | API tests |
| `scripts/verification/p1_1-page-ops-check.mjs` | Browser E2E verification |
| `docs/APOS_P1_1_PDF_PAGE_OPERATIONS.md` | This document |
| `docs/APOS_P1_1_TEST_REPORT.md` | Test evidence |
| `docs/APOS_P1_1_SECURITY_REVIEW.md` | Security review |

### Modified

| File | Change |
| --- | --- |
| `apps/apos-web/src/core/engine/processing-limits.ts` | Added page-ops output/copy/blank limits |
| `apps/apos-web/src/core/engine/engine-adapter.ts` | Added three processing operations |
| `apps/apos-web/src/core/workers/pdf.worker.ts` | Added worker dispatch |
| `apps/apos-web/src/lib/tools.ts` | Added 3 registry entries, statuses and verified test status |
| `apps/apos-web/src/features/pdf-editor/ids.ts` | Added 3 tool IDs |
| `apps/apos-web/src/features/pdf-editor/PdfEditorWorkspace.tsx` | Added lazy tool routes |
| `apps/apos-api/app/main.py` | Included pages router; body-size guard |
| `apps/apos-api/app/conversion/jobs.py` | Added page-job orphan prefix |
| `apps/apos-api/tests/conftest.py` | Added page API rate-limit test setting |
| `package.json` | Added `test:page-ops` script |
| `README.md` | Updated current tool counts/status |
| `scripts/verification/phase3-tools-check.mjs` | Added `APOS_BASE_URL` override |
| `scripts/verification/phase5-tools-check.mjs` | Added `APOS_BASE_URL` override |
| `scripts/verification/phase4-tools-check.mjs` | Added `APOS_BASE_URL` override |
| `scripts/verification/phase5-security-check.mjs` | Added `APOS_BASE_URL` override |
| `scripts/verification/phase6-tools-check.mjs` | Added `APOS_BASE_URL` override |
| `scripts/verification/phase7-tools-check.mjs` | Added `APOS_BASE_URL` override |
| `scripts/verification/phase8-tools-check.mjs` | Added `APOS_BASE_URL` override |

The test harness changes only allow the existing suites to target the local production-like URL; no assertions were weakened.

### Backup

Preflight source backup:

```text
backups/2026-11-24_p1_1-page-ops-preflight/source-preflight.tar.gz
SHA-256: 660861e853be53d2094d7c841e0169a69fb7b9491d73d4780bd7f55dd07fda6c
```

---

## 6. Registry and counts

| Item | Before | After |
| --- | ---: | ---: |
| Registered tools | 43 | **46** |
| Available | 40 | **43** |
| Conditional | 1 | **1** |
| Planned | 2 | **2** |
| PDF Organizer & Layout tools | 3 | **6** |

New entries are `available` with `testStatus: "verified"` after the tests in this task passed. `office-to-pdf` remains Conditional; `compress-pdf` and `translate-document` remain Planned.

---

## 7. Dependencies and licenses

No new dependency was added.

| Dependency | Use | License |
| --- | --- | --- |
| `pdf-lib` 1.17.1 | Browser page copy/insert/save | MIT |
| `pdfjs-dist` 6.5.438 | Thumbnail rendering/page inspection | Apache-2.0 |
| `pypdf` 7.1.1 | Optional API page operations | BSD-3-Clause |

Existing notices remain unchanged. No AGPL/GPL dependency was introduced.

---

## 8. Known limitations

- Encrypted PDFs are rejected; unlock first.
- Thumbnails show only the first 80 pages; Select All still selects all pages.
- Browser processing is bounded by device memory and the 500-output-page limit.
- Duplicate placement is deterministic but does not support arbitrary per-copy drag placement in this phase.
- Add Blank supports A4, A3, Letter and Legal only; custom dimensions are deferred.
- The local API accepts 50 MB/300 pages versus the browser’s 100 MB/2,000-page source limit.
- Blank pages are empty by design; no headers, footers, images or page numbers are added.
- No undo/redo history in the dedicated page tools; reset/replace is available.
- No batch page operations across multiple PDFs.
- Document-level outlines/bookmarks, AcroForm fields, attachments and page labels may not be preserved when pages are copied into a rebuilt document. Standard document metadata (title, author, subject, keywords, creator, producer, dates) is copied where available. Verify complex documents before archival use.
- The API is local-only and not exposed publicly.

---

## 9. Deferred work

Not implemented in P1.1:

- Compress PDF.
- Fill PDF Forms.
- Redact PDF.
- Document Passport.
- AI features.
- Custom blank-page dimensions.
- Arbitrary per-copy drag placement.
- Batch page operations.

---

## 10. Verification

- Unit tests: `apps/apos-web/src/core/pdf/page-ops.test.ts` — 12/12.
- API tests: `apps/apos-api/tests/test_page_ops.py` — 10/10.
- Full API suite: 56/56.
- Browser E2E: `scripts/verification/p1_1-page-ops-check.mjs` — 23/23.
- Existing PDF tools: Phase 3 138/138; Phase 5 152/152.
- Conversion regression: Phase 4 175/175.
- Security/repair/OCR: Phase 6 121/121.
- Image/document/Office: Phase 7 139/139.
- Local Docker: `http://127.0.0.1:8080` healthy; `/api/pages/capabilities` 200.

See `docs/APOS_P1_1_TEST_REPORT.md` and `docs/APOS_P1_1_SECURITY_REVIEW.md`.
