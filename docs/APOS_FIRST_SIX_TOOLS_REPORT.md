# APOS First Six Tools Report

**Status:** all six implemented, integrated, tested against real PDFs and marked
**Available** in the APOS registry.

| Tool | Route | Mode | Status | Test |
| --- | --- | --- | --- | --- |
| Merge PDF | `/tools/merge-pdf` | Browser | Available | Pass — 5-page output |
| Split PDF | `/tools/split-pdf` | Browser | Available | Pass — 2 ZIP outputs |
| Rotate PDF | `/tools/rotate-pdf` | Browser | Available | Pass — page rotations 90,0,0 |
| Extract Pages | `/tools/extract-pages` | Browser | Available | Pass — ordered 2-page output |
| Page Counter | `/tools/page-counter` | Browser | Available | Pass — 5 pages, encrypted handling |
| PDF Metadata | `/tools/pdf-metadata` | Browser | Available | Pass — real fields |

Full evidence: `docs/verification/phase3-tools-results.json`.

---

## 1. Merge PDF

**Source:** `apps/apos-web/src/features/pdf-tools/MergePdfTool.tsx`
**Engine:** `pdf-lib` in the APOS worker.

- Multiple file picker and drag/drop.
- File name, page count, size and first-page thumbnail.
- Drag-and-drop reorder on desktop, up/down buttons on touch.
- Remove files; at least 2; max 20.
- Merge copies all pages in list order and preserves dimensions/orientation.
- Output name: `<first>-merged.pdf`.
- Original file hashes are compared before/after; unchanged.
- E2E output: 5 pages from 3-page + 2-page fixtures.

**Limitations:** no password-protected PDFs; 100 MB/file, 250 MB total, 5,000
output pages. Preview only shows the first page per source.

---

## 2. Split PDF

**Source:** `apps/apos-web/src/features/pdf-tools/SplitPdfTool.tsx`
**Engine:** `pdf-lib` + `fflate` ZIP.

Four modes:

1. **Every page** — one PDF per page.
2. **Custom ranges** — `1-2, 3-5` creates two outputs.
3. **Equal groups** — every N pages.
4. **At boundaries** — `2,5` creates 1–2, 3–5, 6–end.

- Validates 1-based ranges/boundaries against actual page count.
- Rejects backwards/out-of-range/empty rules.
- Preview highlights included pages and shows output count/ranges.
- Always returns individual PDFs plus a ZIP; output names are unique.
- E2E output: 2 ZIP entries with page counts 2 and 1.
- No pages are silently removed; the source is unchanged.

**Limitations:** max 100 outputs; PDFs over 80 pages skip visual preview but can
still be split by rule.

---

## 3. Rotate PDF

**Source:** `apps/apos-web/src/features/pdf-tools/RotatePdfTool.tsx`
**Engine:** `pdf-lib`.

- Page thumbnails with actual current orientation.
- Select pages by clicking previews.
- Rotate all pages by +90°, +180°, +270°.
- Rotate selected pages.
- Individual page rotate button (90° per click).
- Reset all changes.
- Output page geometry changes, not raster content.
- E2E output: page rotations `90,0,0` for a selected page-1 rotation.
- The UI uses 1-based page keys and converts to the worker's 0-based contract.

**Limitations:** password-protected PDFs unsupported; preview is capped at 80
pages; rotation is applied as an additional rotation to existing page geometry.

---

## 4. Extract Pages

**Source:** `apps/apos-web/src/features/pdf-tools/ExtractPagesTool.tsx`
**Engine:** `pdf-lib`.

- Single PDF upload and page thumbnails.
- Click individual pages to add/remove.
- Custom range application.
- Select all / deselect all.
- Ordered selection list with up/down reordering and remove.
- One output containing selected pages in the chosen order.
- Distinct from Split: split creates multiple outputs by rules; extract creates
  one output.
- E2E output: source pages 3 then 1 → sizes `320x420` then `300x400`.

**Limitations:** max 500 selected pages; duplicate page selections rejected;
no password-protected PDFs.

---

## 5. Page Counter

**Source:** `apps/apos-web/src/features/pdf-tools/PageCounterTool.tsx`
**Engine:** `pdf-lib` inspection.

- Multiple PDFs (max 20).
- Actual page tree count, page dimensions, first-page rotation, PDF version,
  file size.
- Total page/size summary.
- Password-protected file shows a clear error, not a fake count.
- No output file; no upload.
- E2E: two files reported 5 total pages; encrypted fixture handled.
- Unit: single-page and 100-page PDF; malformed PDF rejected.

**Limitations:** page counter runs inspection on the main thread (not the
transform worker); password entry is not supported; max shared page/size limits.

---

## 6. PDF Metadata

**Source:** `apps/apos-web/src/features/pdf-tools/PdfMetadataTool.tsx`
**Engine:** `pdf-lib` + PDF header parsing.

Displays:

- Title, Author, Subject, Creator, Producer.
- Creation date, modification date (ISO-8601, from actual PDF dates).
- Page count.
- PDF version from `%PDF-x.y`.
- Unique page dimensions and per-page rotation (first 20 list).
- File size.

States are distinguished:

- **value** — actual stored value.
- **empty** — the field exists but is an empty string.
- **unavailable** — no value in the PDF.

E2E fixture `phase3-metadata.pdf` shows title “APOS Phase 3 Fixture”, author
“APOS QA”, 2 pages and a creation date. Unit tests cover empty vs unavailable
metadata and malformed/encrypted files.

**Limitations:** read-only in Phase 3; metadata editing is deferred; no
password-protected PDFs.

---

## 7. Shared interface behavior

- Shared `ToolShell`, `ToolStep`, `PdfDropzone`, `PdfThumbnailGrid`,
  `ProcessingProgressPanel`, `ToolErrorPanel`, `DownloadPanel`.
- Consistent white/black/red APOS identity in light/dark themes.
- No upstream interface copied.
- Every tool is lazy-loaded through `ToolWorkspace`.
- All tools use a “Private by default” disclosure and explicit limits.
- Outputs are new downloads; originals are never overwritten.
- Download object URLs are revoked.

## 8. Known unimplemented parts of these tools

- Merge does not support per-file page-range selection yet.
- Split does not support password-protected input.
- Rotate does not support numeric page entry, only preview/all/selected.
- Extract preview is limited to 80 pages; range entry covers larger files.
- Page Counter/Metadata do not support password entry.
- Metadata editing is not included.
- Cancellation is wired but not separately timed in E2E because fixture jobs
  finish quickly.
