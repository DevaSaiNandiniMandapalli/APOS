# APOS P1.2 — Compress PDF

**Date:** 24 November 2026  
**Scope:** New APOS Vite/FastAPI repository only  
**Status:** Implemented, tested and marked **Available**  
**Live APOS:** Untouched

---

## 1. Summary

Compress PDF is implemented at:

```text
Tool ID: compress-pdf
Route:   /tools/compress-pdf
Studio:  PDF Essentials
Primary: browser-local Web Worker
API:     optional structural-only local parity endpoint
```

The tool combines:

- A pdf-lib structural rewrite using object streams.
- Conservative downsampling/re-encoding of large, safely supported JPEG images.
- Honest before/after measurement, including larger/equal output.
- Page-count and page-dimension validation before download.

It does not rasterize the whole document, flatten forms, upload documents, or call an external service.

---

## 2. Compression modes

| Mode | Image handling | Structural handling | Intended use |
| --- | --- | --- | --- |
| **Low compression / high quality** | Images untouched | Object-stream structural rewrite | Keep photos exactly as encoded; small structural savings only |
| **Recommended compression** | DeviceRGB JPEGs larger than 2200 px, ≥100 KB and ≥1 MP, quality 0.82 | Object-stream structural rewrite | General documents with large photos |
| **High compression / smaller file** | DeviceRGB JPEGs larger than 1500 px, ≥48 KB and ≥400k pixels, quality 0.65 | Object-stream structural rewrite | Image-heavy PDFs where smaller size matters more |

Image downsampling is applied only when:

- The image is a JPEG (`/DCTDecode`).
- It is a single `/DeviceRGB` image.
- `/BitsPerComponent` is 8.
- It has no `/SMask`, `/Mask`, `/Decode`, `/DecodeParms`, `/ImageMask` or `/Alternates`.
- It is larger than the mode’s pixel and byte thresholds.
- The re-encoded JPEG is at least 5% smaller than the original stream.
- The browser supports `createImageBitmap` + `OffscreenCanvas`.

Otherwise the image is skipped. Text, fonts, vector content and page geometry are not rasterized.

---

## 3. Structural optimization

The browser engine:

- Loads the PDF with pdf-lib (`updateMetadata: false`).
- Replaces only eligible image XObjects.
- Saves with:
  - `useObjectStreams: true`
  - `addDefaultPage: false`
  - `updateFieldAppearances: false`
  - `objectsPerTick: 50`

It does **not** perform aggressive orphan/duplicate-object removal in the browser. The optional local API uses pypdf `compress_content_streams()` plus `compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)` as a structural-only fallback.

---

## 4. Results reporting

The UI shows:

- Original file size.
- Compressed file size.
- Bytes saved (or growth).
- Percentage reduction.
- Selected compression mode.
- Processing duration.
- Images optimized/skipped.
- Page count.

If output is larger, the heading becomes **“Output is larger than the source”** and warns that the source is unchanged.

If output is equal or not smaller, the heading becomes **“No reduction achieved”**.

No success percentage is fabricated.

---

## 5. Preservation and limitations

Preserved/passed through by pdf-lib in the tested cases:

- Text and fonts (not rasterized).
- Page count and page dimensions (validated after compression).
- Standard metadata (unit-tested title/author).
- Forms, links, annotations, bookmarks and attachments (not flattened by APOS; not independently verified for every complex PDF).
- Source file remains unchanged.

Not guaranteed:

- **Existing digital signatures are invalidated** by any byte-changing compression. APOS does not preserve signature validity.
- CMYK, grayscale, indexed, masked and non-JPEG images are skipped.
- PDF/A or other conformance profiles may be altered by a structural rewrite.
- Complex bookmarks/forms/attachments may not survive every third-party PDF structure; users should verify archival documents.
- Low mode may not reduce size.
- Already-compressed files can grow or stay equal.
- Browser support for `OffscreenCanvas`/`createImageBitmap` affects image optimization; structural compression still runs.
- The local API is structural-only and does not re-encode images.
- Encrypted PDFs must be unlocked first.
- Compression is bounded by 100 MB/2,000 pages in the browser and 50 MB/300 pages in the local API.

---

## 6. Architecture

```text
PdfDropzone
  -> inspectSelectedPdf (signature, page count, dimensions)
  -> PdfThumbnailGrid preview
  -> mode selection
  -> usePdfJob
       -> PdfWorkerClient
       -> pdf.worker.ts "compress-pdf"
       -> core/pdf/compress-pdf.ts
            -> load PDF
            -> enumerate indirect image XObjects
            -> safe JPEG candidate filter
            -> createImageBitmap + OffscreenCanvas re-encode
            -> replace image stream/dict
            -> save with object streams
            -> reopen, verify page count/dimensions
       -> summary + PDF bytes
  -> measured result card + DownloadPanel
```

### Optional API

```text
POST /api/pages/compress (multipart file + mode)
  -> pypdf structural compression
  -> output validation
  -> in-memory job + single-use token
  -> GET /api/pages/download/{job}/{token}
```

The UI does not require this endpoint. It is a local-only structural fallback/parity surface.

---

## 7. File changes

### Created

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/pdf/compress-pdf.ts` | Browser compression engine |
| `apps/apos-web/src/core/pdf/compress-pdf.test.ts` | Unit tests |
| `apps/apos-web/src/features/pdf-repair/CompressPdfTool.tsx` | Compress UI |
| `scripts/verification/p1_2-compress-check.mjs` | Browser E2E verification |
| `docs/APOS_P1_2_COMPRESS_PDF.md` | This document |
| `docs/APOS_P1_2_TEST_REPORT.md` | Test evidence |
| `docs/APOS_P1_2_SECURITY_REVIEW.md` | Security review |

### Modified

| File | Change |
| --- | --- |
| `apps/apos-web/src/core/engine/engine-adapter.ts` | Added `compress-pdf` operation; optional result summary |
| `apps/apos-web/src/core/workers/pdf.worker.ts` | Added compression worker dispatch |
| `apps/apos-web/src/lib/tools.ts` | Compress status planned → available; limitations; verified |
| `apps/apos-web/src/features/pdf-repair/ids.ts` | Added `compress-pdf` |
| `apps/apos-web/src/features/pdf-repair/PdfRepairWorkspace.tsx` | Added lazy Compress route |
| `apps/apos-api/app/pages/ops.py` | Added structural `compress_pdf` |
| `apps/apos-api/app/pages/router.py` | Added `POST /api/pages/compress` + capability |
| `apps/apos-api/tests/test_page_ops.py` | Added compression API tests |
| `package.json` | Added `test:compress-pdf` |
| `README.md` | Updated counts/status |

### Backup

```text
backups/2026-11-24_p1_2-compress-preflight/source-preflight.tar.gz
SHA-256: 7d56031c804f644dccf489ea8b5e0f1013f68f613f3e708b997fd31d3143380b
```

---

## 8. Registry and counts

| Item | Before P1.2 | After P1.2 |
| --- | ---: | ---: |
| Registered tools | 46 | **46** |
| Available | 43 | **44** |
| Conditional | 1 | **1** |
| Planned | 2 | **1** (`translate-document`) |
| Compress status | Planned | **Available** |

Compress PDF is in PDF Essentials, not a new tool count. `testStatus` is `verified` after the checks in this task.

---

## 9. Dependencies and licenses

No new dependency was added.

| Dependency | Role | License |
| --- | --- | --- |
| `pdf-lib` 1.17.1 | Load/save, XObject replacement | MIT |
| Browser `createImageBitmap` / `OffscreenCanvas` | JPEG decode/downsample/encode | Platform API |
| `pypdf` 7.1.1 | Optional API structural compression | BSD-3-Clause |
| `pdfjs-dist` 6.5.438 | File preview | Apache-2.0 |

No AGPL/GPL dependency was introduced.

---

## 10. Verification

- Unit: **4/4** new compression tests; full unit suite **84/84**.
- API: **3/3** new compression tests; full API suite **59/59**.
- Browser E2E: **24/24** on local Docker.
- P1.1 page ops: **23/23**.
- Phase 3 PDF tools: **138/138**.
- Phase 4 conversion: **175/175**.
- Phase 5 editor/organizer: **152/152**.
- Phase 6 security/repair/OCR: **121/121**.
- Phase 7 image/document/Office: **139/139**.
- Phase 8 automation/developer: 43 checks passed before the dev-only API Playground step aborted (environment gate; not a P1.2 regression).

See `docs/APOS_P1_2_TEST_REPORT.md`.

---

## 11. Deferred work

- PNG/Flate image recompression.
- CMYK/grayscale/indexed image optimization.
- Object-level orphan/duplicate cleanup in the browser engine.
- PDF/A conformance preservation.
- Digital-signature-preserving incremental updates.
- Server-side image recompression.
- Batch compression workflows.
- PDF Forms, Redact PDF, Document Passport and AI features.
