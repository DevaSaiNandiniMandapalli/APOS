# APOS Phase 3 Implementation Report

**Date:** 22 November 2026
**Phase:** 3 — native engine + first six real tools
**Status:** complete for the six defined tools.

## 1. Objective

Build APOS's own browser-local PDF engine and implement six real tools:

1. Merge PDF.
2. Split PDF.
3. Rotate PDF.
4. Extract Pages.
5. Page Counter.
6. PDF Metadata.

No upstream application, iframe, server engine, AGPL/GPL library, or fake
placeholder was used.

## 2. Existing APOS preservation

A preflight backup was created at:

`backups/2026-11-22_phase3-preflight/`

- Existing 15 studios preserved.
- Existing 43-tool directory preserved.
- Existing APOS routes, layout, themes, navigation and development dashboard
  preserved.
- No upstream repository, licence, or tool count was modified.
- No AGPL/GPL dependency was added.
- Six tools changed from `planned` to `available` after tests passed; 37 remain
  planned.

## 3. Architecture delivered

```text
React UI
  → shared tool shell/dropzone/preview/progress/errors/downloads
  → PDF feature pages
  → usePdfJob / PdfWorkerClient
  → dedicated Web Worker
  → pdf-lib transformations + fflate ZIP
  → output validation + Blob download

PDF.js rendering worker
  → page thumbnails and selection previews
```

Core directories:

- `apps/apos-web/src/core/engine`
- `apps/apos-web/src/core/files`
- `apps/apos-web/src/core/pdf`
- `apps/apos-web/src/core/workers`
- `apps/apos-web/src/components/files`
- `apps/apos-web/src/components/pdf-preview`
- `apps/apos-web/src/components/processing`
- `apps/apos-web/src/components/downloads`
- `apps/apos-web/src/features/pdf-tools`

Detailed reference: `docs/APOS_NATIVE_ENGINE_DOCUMENTATION.md` and
`docs/APOS_ENGINE_ADAPTER_REFERENCE.md`.

## 4. Dependencies introduced

| Dependency | Version | Licence | Purpose |
| --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | PDF transform engine |
| pdfjs-dist | 6.5.438 | Apache-2.0 | PDF previews |
| fflate | 0.8.3 | MIT | Split ZIP |
| vitest | 5.1.1 | MIT | Unit tests (dev) |

`npm audit --omit=dev` after install: 0 vulnerabilities.

No PyMuPDF, MuPDF, Ghostscript, Poppler, LibreOffice, or server engine was added.

## 5. Tool implementations

| Tool | Source directory | Actual operation |
| --- | --- | --- |
| Merge | `features/pdf-tools/MergePdfTool.tsx` + `pdf-processor.ts` | Copy all pages in file order into one PDF |
| Split | `SplitPdfTool.tsx` + `pdf-processor.ts` + `fflate` | Every-page/ranges/groups/boundaries; ZIP |
| Rotate | `RotatePdfTool.tsx` + `pdf-processor.ts` | Page geometry rotation, all/selected/individual |
| Extract | `ExtractPagesTool.tsx` + `pdf-processor.ts` | One PDF from ordered selected pages |
| Page Counter | `PageCounterTool.tsx` + `pdf-inspector.ts` | Real page tree, dimensions, version, size |
| Metadata | `PdfMetadataTool.tsx` + `pdf-inspector.ts` | Real Info dictionary fields + dates |

Routes are the existing `/tools/:toolId` URLs. `ToolDetailPage` lazy-loads
available workspaces. Planned tools still show their specification page.

## 6. Shared UI

- `PdfDropzone`: file picker, drag/drop, PDF-only, mobile-friendly.
- `PdfThumbnailGrid`: PDF.js thumbnails, selection, rotation preview, cap/note.
- `ToolShell`/`ToolStep`: consistent APOS tool layout.
- `ProcessingProgressPanel`: progress and cancel.
- `ToolErrorPanel`: typed, plain-language errors.
- `DownloadPanel`: individual downloads, ZIP, object URL cleanup.
- Tool-specific rules cards and privacy disclosure.

The design uses existing APOS colors, typography, cards, badges, icons and
responsive shell. No upstream UI was copied.

## 7. Limits and error handling

Shared limits:

- 100 MB/file, 250 MB total.
- 20 merge files; 20 counter files.
- 2,000 pages/input; 5,000 merged pages; 500 extracted pages.
- 100 split outputs; 80 preview thumbnails.
- 120 s worker timeout.

Validation:

- `.pdf` extension + PDF MIME + `%PDF-x.y` signature.
- empty, oversized, malformed, encrypted and invalid-range rejection.
- sanitized unique output names.
- output reopened/validated in tests.

## 8. Verification

| Check | Result |
| --- | --- |
| Unit/engine | 31/31 |
| Browser tools | 138/138 |
| Security/network | 3/3 |
| Typecheck | pass |
| Production build | pass |
| Existing APOS responsive | 84/84 |
| Parchment regression | 7/7 |

Reports:

- `docs/APOS_PHASE_3_TEST_REPORT.md`
- `docs/APOS_RESPONSIVE_VERIFICATION.md`
- `docs/APOS_PDF_SECURITY_REPORT.md`
- `docs/APOS_PERFORMANCE_REPORT.md`

## 9. Unresolved limitations

- Password-protected PDFs are rejected, not opened.
- Metadata editing is not implemented.
- Cancellation is wired but not separately timed in E2E.
- Real mobile device memory and Safari behavior are untested.
- Large scanned/image-heavy PDFs are bounded but not benchmarked.
- No server adapter, OCR, Office, compression, or conversion was enabled.
- Drag reordering has touch-friendly arrow fallback; no touch drag gesture.

## 10. How to run

```powershell
npm run dev
# open http://127.0.0.1:5173/tools/merge-pdf
# and the other five tool routes
```

Tests:

```powershell
npm run test:unit
npm run test:tools
npm run test:security
npm run typecheck
npm run build
npm run verify
```

Phase 4 has not started.
