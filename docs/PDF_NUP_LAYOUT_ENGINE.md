# APOS N-up Layout Engine

**Tool ID:** `nup-layout`
**Route:** `/tools/nup-layout`
**Mode:** Browser-local
**Engine:** pdf-lib 1.17.1 + PDF.js 6.5.438
**Status:** Available

---

## 1. What N-up does

N-up places multiple source PDF pages on each output sheet.

Supported pages-per-sheet:

- 2-up
- 4-up
- 6-up
- 8-up
- 9-up
- 16-up

The source pages are embedded as **vector PDF page XObjects** using
`PDFDocument.embedPages()` and `PDFPage.drawPage()`. They are not rasterized
screenshots.

---

## 2. Options

- Paper: A4, A3, Letter, Legal, custom width/height in PDF points.
- Orientation: portrait or landscape.
- Grid: explicit columns × rows, required to equal pages per sheet.
- Page order: row-major (left→right) or column-major (top→bottom).
- Margin and gutter in PDF points.
- Scaling: contain (preserve aspect) or stretch.
- Background colour.
- Centered page placement.
- Partial final sheet support.

---

## 3. Layout math

Paper dimensions:

| Paper | Points |
| --- | --- |
| A4 | 595.28 × 841.89 |
| A3 | 841.89 × 1190.55 |
| Letter | 612 × 792 |
| Legal | 612 × 1008 |

Landscape swaps width/height.

For `columns` and `rows`:

```text
cellWidth  = (paperWidth  - 2*margin - gutter*(columns-1)) / columns
cellHeight = (paperHeight - 2*margin - gutter*(rows-1)) / rows
```

Row-major slot mapping:

```text
row = floor(slot / columns)
column = slot % columns
```

Column-major:

```text
row = slot % rows
column = floor(slot / rows)
```

Cell coordinates use PDF bottom-left origin; row 0 is at the top.

Sheet count:

```text
ceil(sourcePageCount / pagesPerSheet)
```

The final sheet keeps empty slots; it is not dropped or padded with fake pages.

---

## 4. Source scaling and rotation

For each source page:

- `sourceSize = page.getSize()` (MediaBox dimensions).
- Source rotation is read from `/Rotate`.
- Displayed dimensions swap when rotation is 90° or 270°.
- Contain: scale = min(cellWidth/displayWidth, cellHeight/displayHeight).
- Stretch: unrotated draw width/height are swapped for 90°/270° so the rotated
  bbox fills the cell.
- pdf-lib `drawPage` rotates counter-clockwise; a clockwise page `/Rotate θ` is
  baked by drawing at `(360 - θ) % 360`.
- The rotated bounding box is centered in the cell with explicit x/y offsets.

Mixed source page sizes are fitted independently.

---

## 5. Preview

The UI renders PDF.js thumbnails and computes an HTML sheet preview using the same
paper/grid/margin/gutter math. It shows:

- the selected output sheet,
- page thumbnails in the expected cells,
- page numbers,
- empty slots on partial sheets.

Preview uses `object-contain` for contain scaling and `object-fill` for stretch.
Thumbnails are capped at 80 for preview; processing still uses all pages up to the
500-page limit.

---

## 6. Validation evidence

Unit tests:

| N-up | Grid | Pages | Output sheets |
| --- | --- | --- | --- |
| 2 | 2×1 | 20 | 10 |
| 4 | 2×2 | 20 | 5 |
| 6 | 3×2 | 20 | 4 |
| 8 | 4×2 | 20 | 3 |
| 9 | 3×3 | 20 | 3 |
| 16 | 4×4 | 20 | 2 |

For every case the opened output had a first page of 841.89 × 595.28 pt
(A4 landscape).

E2E:

- 20-page fixture → 4-up: 5 sheets, 842×595 pt.
- 20-page fixture → 16-up: 2 sheets; second sheet starts at source page 17.
- Reopened text contains source page text in both the first and partial final
  sheet.
- No console/page errors.
- Source SHA-256 unchanged.

---

## 7. Limitations

- Only 2/4/6/8/9/16 pages per sheet; arbitrary N is not exposed.
- Grid must contain exactly pages-per-sheet cells.
- This is not a saddle-stitch/booklet pagination engine.
- One source document per job.
- Source pages are placed in source order; reorder them first if needed.
- Page content uses each page's MediaBox; existing CropBox cropping is not applied
  to N-up placement.
- Up to 500 source pages.
- Very dense 16-up layouts may be unreadable at small paper sizes; the UI notes
  this.
- Background is a vector rectangle; no bleed/crop marks.

---

## 8. Source

```text
apps/apos-web/src/features/pdf-editor/NupLayoutTool.tsx
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-thumbnails.ts
apps/apos-web/src/components/pdf-preview/usePdfThumbnails.ts
apps/apos-web/src/core/workers/pdf.worker.ts
```
