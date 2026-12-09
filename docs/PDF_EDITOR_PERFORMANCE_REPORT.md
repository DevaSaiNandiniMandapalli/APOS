# APOS PDF Editor Performance Report

**Phase:** 5
**Status:** Measured engine operations on a 100-page fixture.
**Evidence:** `docs/verification/phase5-performance.json`

---

## 1. Architecture performance choices

- PDF transformations run in the existing dedicated Web Worker, not React.
- PDF.js uses its own worker for page rendering.
- Every Phase 5 tool is lazy-loaded as a separate small chunk.
- Only the current page is rendered at full resolution; thumbnails are bounded.
- The PDF.js document is loaded once per file and reused for page/zoom changes;
  zoom/page changes render a page, not a full document reload.
- Thumbnails are cached in component state (max 80) and invalidated when the file
  changes.
- Undo/redo stores small JSON-like state arrays, max 50, never PDF bytes.
- The source PDF is held once and copied only on export.
- Canvas/loading tasks are destroyed on unmount.
- Text overlay drag updates live without recording every pointer move.
- N-up vector-embeds pages rather than rendering screenshots.
- Crop changes boxes only; no content re-encoding.

---

## 2. Measured engine timings

Fixture: 100 pages, A4 595.28 × 841.89 pt, one text line per page. Node v24.21.0,
pdf-lib 1.17.1. These are engine measurements, not a browser or mobile benchmark.

| Operation | Time |
| --- | ---: |
| 20 text overlays across 100-page PDF | **94.97 ms** |
| Text watermark on 100 pages | **125.15 ms** |
| Page numbers on 100 pages | **157.92 ms** |
| Reverse/reorder 100 pages | **138.34 ms** |
| 4-up N-up of 100 pages → 25 sheets | **174.07 ms** |
| Crop all 100 pages | **109.64 ms** |

These include loading, drawing, saving and reopening the output in the test.
Actual browser performance includes PDF.js page rendering and DOM work, which are
not represented by these numbers.

---

## 3. Page rendering and thumbnails

- PDF.js renders thumbnails at a scale capped to 190 × 250 px.
- Up to 80 thumbnails are cached per tool.
- Reorder/N-up show placeholders for pages beyond 80.
- Full page render scale:
  - fit-width based on the container width,
  - or user zoom 40–300%.
- Canvas dimensions match CSS display dimensions; no hidden full-resolution
  rendering of all pages.
- PDF.js loading tasks are destroyed on unmount or file change.

---

## 4. Undo/redo memory

`useEditorHistory`:

- max 50 snapshots,
- text overlays: only text/style/coordinate fields,
- reorder: only `{id, sourceIndex, rotation}`,
- no document bytes, no thumbnails, no canvas data.

This keeps history proportional to edit count, not PDF size.

---

## 5. Limits

| Resource | Limit |
| --- | ---: |
| PDF file | 100 MB |
| Editor pages | 500 |
| N-up source pages | 500 |
| Overlays | 200 |
| Watermark tiles/page | 400 |
| Thumbnails | 80 |
| Undo history | 50 |
| Preview render | one page at current zoom |

Reaching a limit produces a typed error or a visible note; the UI does not claim
unlimited processing.

---

## 6. Build size

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial app JS | 417.81 kB | 120.55 kB |
| PDF selection/pdf-lib | 504.15 kB | 151.36 kB |
| Markdown tool (pdfmake) | 2,013.03 kB | 885.03 kB |
| PDF.js worker | 1,271.92 kB | — |
| APOS PDF worker | 463.06 kB | — |
| CSS | 42.02 kB | — |

Phase 5 tool chunks:

| Tool | Size |
| --- | ---: |
| Edit PDF Text | 14.61 kB |
| Watermark PDF | 17.73 kB |
| Page Numbers | 12.73 kB |
| Reorder Pages | 10.12 kB |
| N-up Layout | 10.42 kB |
| Crop PDF | 8.09 kB |

The editor operations share the worker/pdf-lib chunk; no editor is loaded in the
initial app bundle.

---

## 7. Optimization opportunities

1. Virtualize the thumbnail grid for PDFs over 80 pages.
2. Add an offscreen-canvas render worker for very large pages.
3. Reuse a single PDF.js document instance across viewer and thumbnails.
4. Add requestIdleCallback thumbnail generation on low-end devices.
5. Add real Chrome DevTools memory profiles on mobile.
6. Consider incremental save for overlay-only exports (pdf-lib support depends on
   the source document structure).
7. Add a page-level render cache keyed by file/page/zoom.

---

## 8. Unresolved performance questions

- Real mobile memory behavior for 100–500-page PDFs.
- Large image watermark memory.
- N-up of 500 pages near the page cap.
- Browser timing on Firefox/Safari.
- Effect of 50-step undo with 200 overlays.

These are documented gaps, not benchmark claims.

---

## 9. Verdict

The editor keeps heavy PDF transformations off the React thread, bounds thumbnail
and history memory, and processes a 100-page fixture in roughly 95–175 ms in Node
engine measurements. The build remains lazy and the initial bundle is ~418 kB.
Real-device memory profiling remains future work.

