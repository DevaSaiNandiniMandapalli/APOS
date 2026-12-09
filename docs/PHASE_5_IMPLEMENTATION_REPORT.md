# APOS Phase 5 Implementation Report

**Date:** 22 November 2026
**Phase:** 5 — PDF Editor and Organizer & Layout
**Status:** Complete. All six Phase 5 tools are Available.

---

## 1. Objective

Implement six real browser-local PDF editing and organization tools using the
existing APOS pdf-lib/PDF.js engine and Web Worker:

1. Edit PDF Text.
2. Watermark PDF.
3. Add Page Numbers.
4. Reorder Pages.
5. N-up Layout.
6. Crop PDF.

No new PDF engine, no server upload, no PyMuPDF/MuPDF, no Ghostscript, no
Poppler, no AGPL/GPL dependency and no commercial API was introduced.

The existing 15 studios, 43-tool directory, Phase 3 tools, Phase 4 conversion
tools and the conditional Office to PDF status were preserved.

---

## 2. Safe backup

Created before any Phase 5 source modification:

```text
backups/2026-11-22_phase5-preflight/
```

The backup excludes `node_modules`, `.venv`, `dist` and build caches, and contains
253 source, script and documentation files.

---

## 3. Final availability

| Tool | ID | Studio | Status | Mode |
| --- | --- | --- | --- | --- |
| Edit PDF Text | `edit-pdf-text` | PDF Editor | **Available** | Browser-local |
| Watermark PDF | `watermark-pdf` | PDF Editor | **Available** | Browser-local |
| Add Page Numbers | `page-numbers` | PDF Editor | **Available** | Browser-local |
| Reorder Pages | `reorder-pages` | PDF Organizer | **Available** | Browser-local |
| N-up Layout | `nup-layout` | PDF Organizer | **Available** | Browser-local |
| Crop PDF | `crop-pdf` | PDF Organizer | **Available** | Browser-local |

Directory totals:

- **18 Available** (6 Phase 3 + 6 Phase 4 + 6 Phase 5).
- **1 Conditional** (Office to PDF).
- **24 Planned**.
- **43 total tools, 15 studios** unchanged.

---

## 4. Architecture

```text
React tools
  ├── PdfDocumentViewer (PDF.js canvas + DOM overlay)
  ├── shared editor chrome / page selection / undo-redo
  ├── useEditorHistory (bounded 50 snapshots)
  └── usePdfJob → PdfWorkerClient
        │
        ▼
Dedicated Web Worker
  ├── pdf-editor-processor.ts
  │   ├── addTextOverlays
  │   ├── addWatermark
  │   ├── addPageNumbers
  │   ├── reorderPdfPages
  │   ├── nupPdf
  │   └── cropPdf
  ├── pdf-geometry.ts
  └── pdf-lib 1.17.1
        │
        ▼
New PDF → reopened/validated → Blob download
```

All six tools are browser-local. No `/api/convert` request is made.

---

## 5. Coordinate system

`apps/apos-web/src/core/pdf/pdf-geometry.ts` is the single coordinate boundary:

- PDF user space: bottom-left origin, unrotated.
- Editor display space: top-left origin, after page `/Rotate`.
- CropBox origin/dimensions are respected, not just MediaBox.
- Display point/rectangle → PDF point/rectangle.
- Clockwise display rotation → counter-clockwise pdf-lib text rotation.
- Crop insets in displayed orientation → CropBox coordinates.

This utility is unit-tested for rotations 0°, 90°, 180° and 270°, non-zero
CropBox origins, rectangle mapping and text rotation.

The exported PDFs were also rendered to PNG with a test-only PDFium renderer to
visually confirm that overlays and page numbers remain horizontal/upright on
rotated pages.

---

## 6. Editing state

- `useEditorHistory<T>` stores at most 50 snapshots.
- Snapshots contain overlay/page-order state only, never PDF bytes.
- Undo/redo works for text overlays and reorder operations.
- Text overlay drag/resize creates one history step per gesture.
- Unsaved state displays a badge and registers `beforeunload`; replacing an
  unsaved text edit asks for confirmation.
- Reorder reset/clear is explicit and warns when discarding changes.

---

## 7. Source locations

### Core

```text
apps/apos-web/src/core/pdf/pdf-geometry.ts
apps/apos-web/src/core/pdf/pdf-geometry.test.ts
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.test.ts
apps/apos-web/src/core/pdf/pdf-editor-performance.test.ts
apps/apos-web/src/core/pdf/pdf-thumbnails.ts
apps/apos-web/src/core/editor/useEditorHistory.ts
apps/apos-web/src/core/workers/pdf.worker.ts
```

### Shared UI

```text
apps/apos-web/src/components/pdf-editor/PdfDocumentViewer.tsx
apps/apos-web/src/components/pdf-editor/PdfEditorChrome.tsx
apps/apos-web/src/components/pdf-editor/PdfPageSelection.tsx
apps/apos-web/src/components/pdf-preview/usePdfThumbnails.ts
```

### Tools

```text
apps/apos-web/src/features/pdf-editor/EditPdfTextTool.tsx
apps/apos-web/src/features/pdf-editor/WatermarkPdfTool.tsx
apps/apos-web/src/features/pdf-editor/PageNumbersTool.tsx
apps/apos-web/src/features/pdf-editor/ReorderPagesTool.tsx
apps/apos-web/src/features/pdf-editor/NupLayoutTool.tsx
apps/apos-web/src/features/pdf-editor/CropPdfTool.tsx
apps/apos-web/src/features/pdf-editor/PdfEditorWorkspace.tsx
apps/apos-web/src/features/pdf-editor/ids.ts
```

### Integration

```text
apps/apos-web/src/pages/ToolDetail.tsx
apps/apos-web/src/lib/tools.ts
```

### Verification

```text
scripts/verification/create-phase5-fixtures.mjs
scripts/verification/phase5-tools-check.mjs
scripts/verification/phase5-security-check.mjs
scripts/verification/phase5-inspect.py
scripts/verification/render-pdf-page.py
docs/verification/phase5-tools-results.json
docs/verification/phase5-security-results.json
docs/verification/phase5-performance.json
```

---

## 8. Dependencies and licensing

No new dependency was added in Phase 5.

| Component | Version | Licence | Role |
| --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | Overlay, watermark, numbering, reorder, N-up, CropBox |
| PDF.js | 6.5.438 | Apache-2.0 | Page/thumbnail rendering |
| fflate | 0.8.3 | MIT | Existing ZIP (not used by editor exports) |
| React | 19 | MIT | UI |
| TypeScript | 5.9 | Apache-2.0 | Types |

The PDFium renderer used only by the verification script is the existing
transitive `pypdfium2` package; it is not part of the APOS editor path.

No prohibited PDF engine or AGPL/GPL component was added.

---

## 9. Test results

| Suite | Result |
| --- | --- |
| `npm run test:unit` | **57/57 passed** |
| `npm run test:api` | **18/18 passed** |
| `npm run test:editor` | **152/152 passed** |
| `npm run test:editor:security` | **24/24 passed** |
| `npm run test:tools` (Phase 3) | **138/138 passed** |
| `npm run test:security` (Phase 3) | **3/3 passed** |
| `npm run test:conversion` (Phase 4) | **175/175 passed** |
| `npm run test:conversion:security` | **13/13 passed** |
| `npm run typecheck` | Pass |
| `npm run build` | Pass |
| `npm run verify` | **173/174 passed, 0 failed, 1 N/A** |
| `npm run verify:browser` | **84/84 APOS + 7/7 Parchment** |

---

## 10. Build

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial app JS | 417.81 kB | 120.55 kB |
| PDF selection/pdf-lib chunk | 504.15 kB | 151.36 kB |
| Markdown tool (pdfmake) | 2,013.03 kB | 885.03 kB |
| PDF.js worker | 1,271.92 kB | — |
| APOS PDF worker | 463.06 kB | — |
| CSS | 42.02 kB | — |
| Text editor chunk | 14.61 kB | 4.87 kB |
| Watermark chunk | 17.73 kB | 5.11 kB |
| Page numbers chunk | 12.73 kB | 3.96 kB |
| Reorder chunk | 10.12 kB | 3.83 kB |
| N-up chunk | 10.42 kB | 3.69 kB |
| Crop chunk | 8.09 kB | — |

Each Phase 5 tool is lazy-loaded. The editor engine is shared in the worker/pdf-lib
chunk; it does not inflate the initial app bundle materially.

---

## 11. Honest limitations

### Edit PDF Text

- **Overlay editing only.** Original embedded PDF text is preserved underneath;
  it is not extracted, deleted, reflowed or replaced.
- Standard PDF fonts only: Helvetica, Times, Courier; Latin/WinAnsi characters.
- Unsupported characters produce a clear error rather than silent corruption.
- Text box content can overflow its box visually; PDF clipping is not applied.

### Watermark

- Text uses standard PDF fonts.
- Image watermark supports PNG/JPEG only.
- Repeated patterns are capped at 400 tiles per page.
- Preview font metrics differ slightly from PDF standard-font metrics.

### Page numbers

- Standard PDF fonts only.
- Total-page numbering uses the full document count.
- Selected pages are numbered in ascending selection order.
- Numbering is an added overlay, not inserted into existing document text.

### Reorder

- Desktop drag-and-drop; touch uses explicit move/duplicate/delete/rotate controls.
- Thumbnails are capped at 80; later pages use numbered placeholders.
- Up to 500 output pages.
- Undo history capped at 50 steps.

### N-up

- Supports 2/4/6/8/9/16 pages per sheet with matching exact grids.
- Source pages are embedded as vector XObjects, not screenshots.
- Mixed source dimensions are fitted individually; this is not a booklet
  pagination engine.
- Up to 500 source pages.

### Crop

- Updates **CropBox** only. MediaBox is preserved; TrimBox/BleedBox/ArtBox are not
  recalculated.
- Underlying content outside the CropBox remains in the file (lossless crop).
- Crop insets are interpreted in displayed orientation and mapped for rotation.

### General

- Browser memory limits apply; files/pages are bounded.
- No OCR.
- No real iOS/Android hardware test.
- No production HTTPS/CSP yet.
- Office to PDF remains Conditional.

---

## 12. Local URLs

```text
http://127.0.0.1:5173/tools/edit-pdf-text
http://127.0.0.1:5173/tools/watermark-pdf
http://127.0.0.1:5173/tools/page-numbers
http://127.0.0.1:5173/tools/reorder-pages
http://127.0.0.1:5173/tools/nup-layout
http://127.0.0.1:5173/tools/crop-pdf
```

---

## 13. How to run

```powershell
npm run dev:all:background
npm run test:editor
npm run test:editor:security
npm run test:unit
npm run test:tools
npm run test:conversion
npm run verify
npm run verify:browser
```

Phase 6 has not started.



