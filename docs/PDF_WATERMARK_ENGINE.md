# APOS PDF Watermark Engine

**Tool ID:** `watermark-pdf`
**Route:** `/tools/watermark-pdf`
**Mode:** Browser-local
**Engine:** pdf-lib 1.17.1 + PDF.js 6.5.438
**Status:** Available

---

## 1. Capabilities

### Text watermark

- Custom text, including multiple lines.
- Font family: Helvetica, Times, Courier.
- Font size.
- Colour.
- Opacity.
- Rotation (including diagonal 45°, horizontal 0°, vertical 90°).
- Nine positions: top/middle/bottom × left/centre/right.
- Margin.
- Text alignment.
- Repeated/tiled watermark pattern with configurable spacing.
- Page selection: all, first, last, custom ranges, individual thumbnails.

### Image watermark

- PNG or JPEG.
- Width/height in PDF points.
- Maintain aspect ratio.
- Opacity.
- Rotation.
- Nine positions.
- Margin.
- Page selection.

### Preview

The page is rendered with PDF.js. A DOM overlay approximates the watermark with
the same position/rotation/opacity controls. Settings update the preview live.
The export uses real PDF text or an embedded image, not the preview screenshot.

---

## 2. Processing model

`addWatermark()` in `pdf-editor-processor.ts`:

```text
selected page indices
  → load PDF with pdf-lib
  → validate pages
  → text: embed standard font, measure lines, compute block size
    image: embed PNG/JPEG
  → for each page:
      resolve crop-box-aware page geometry
      compute display-space anchor box
      text: draw wrapped lines with pdf-lib text
      image: draw embedded image with rotation
  → save new PDF
```

Filename: `<source>-watermarked.pdf`.

Original pages are preserved. The watermark is added as new content.

---

## 3. Text placement

- Block width = widest measured line + 12 pt padding.
- Block height = line count × font size × 1.3 + 8 pt.
- Nine-position anchor uses displayed page width/height and margin.
- Multi-line text uses centre alignment within the block by default; the UI can
  choose left/centre/right.
- Rotation is applied around the block centre using display-coordinate rotation,
  then converted to PDF coordinates.
- Page rotation is compensated (`pageRotation - displayRotation`), so a diagonal
  watermark remains diagonal in the viewer on rotated pages.

### Repeated pattern

- Tile spacing is at least the block size + 16 pt.
- Columns = ceil(display width / spacing); rows = ceil(display height / spacing).
- Each tile is centered in its cell.
- The total tile count is capped at 400 per page; exceeding it fails with a clear
  page-limit error.
- Tiles may extend past the page edge; PDF rendering clips them naturally.

---

## 4. Image placement

- PNG and JPEG are embedded with pdf-lib.
- Aspect ratio:
  - If “Maintain aspect ratio” is on, height = width × natural height/width.
  - Otherwise width/height are used as entered.
- The image is centered in the anchor box and rotated around its center.
- pdf-lib rotation is counter-clockwise; display rotation is clockwise, so the
  processor uses `pageRotation - displayRotation`.
- Opacity is passed to `drawImage`.

The image is a separate embedded image object in the PDF, not flattened into a
page screenshot.

---

## 5. Page selection

`PdfPageSelection` supports:

- All pages.
- First page.
- Last page.
- Custom comma-separated ranges (`1-3, 5, 8`) using the shared `parseRangeList`.
- Individual thumbnail toggles.

Invalid ranges fail with a typed error. Selected pages are sorted ascending
before export.

---

## 6. Validation evidence

Unit tests:

- Text watermark on 3 pages.
- Image PNG watermark on page 1.
- Repeated tiled text watermark on 2 pages.
- Output page counts reopened with pdf-lib.

E2E:

- Text watermark “DRAFT COPY” applied to all 3 pages. pypdf extracted exactly one
  occurrence per page, while original document text remained.
- Image watermark on first page only: image counts `2,0,0` (the report fixture
  already had one image on page 1).
- No console/page errors.
- Source files unchanged.
- Security run: no `/api/convert` request and 0 external HTTP(S) requests.

Visual check: the text watermark rendered as a real text overlay and was
extractable by pypdf.

---

## 7. Limitations

- Standard fonts only; WinAnsi/Latin character coverage.
- Unsupported characters fail clearly.
- Image watermark accepts PNG/JPEG; WebP/TIFF/HEIC are not accepted.
- Tiled pattern is text-only in this phase.
- Tile cap: 400 per page.
- Preview uses browser font metrics, which can differ slightly from PDF standard
  font metrics.
- No per-page different watermark settings; one configuration applies to the
  selected pages.
- No watermark removal.
- Up to 500 pages.

---

## 8. Source

```text
apps/apos-web/src/features/pdf-editor/WatermarkPdfTool.tsx
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-geometry.ts
apps/apos-web/src/components/pdf-editor/PdfDocumentViewer.tsx
apps/apos-web/src/components/pdf-editor/PdfPageSelection.tsx
apps/apos-web/src/core/workers/pdf.worker.ts
```
