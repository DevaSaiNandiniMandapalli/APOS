# APOS PDF Text Editor Engine

**Tool ID:** `edit-pdf-text`
**Route:** `/tools/edit-pdf-text`
**Mode:** Browser-local
**Engine:** pdf-lib 1.17.1 + PDF.js 6.5.438
**Status:** Available — overlay editing only

---

## 1. What this tool actually does

APOS adds new editable text objects on top of a PDF page. It does **not** remove,
extract, reflow or replace the PDF's original embedded text.

This limitation is deliberate and visible in the UI. Reliable original-text
replacement would require font/encoding reconstruction and text removal that the
approved pdf-lib/PDF.js stack does not provide safely. APOS does not pretend that
drawing over text equals editing the original text.

The exported PDF contains the original page content plus new text content streams.
The source file is never modified.

---

## 2. Features

- Upload and inspect a PDF locally.
- PDF.js page canvas with zoom, fit-width and page navigation.
- Page thumbnails for navigation.
- Add text overlays.
- Select an overlay.
- Edit its text.
- Move it with pointer drag.
- Resize it with a pointer handle or width/height fields.
- Change:
  - font family (Helvetica, Times, Courier),
  - font size,
  - colour,
  - opacity,
  - alignment (left/centre/right),
  - rotation (0/90/180/270),
  - bold,
  - italic,
  - line spacing.
- Delete overlays.
- Undo/redo (toolbar and Ctrl/Cmd+Z, Ctrl/Cmd+Y).
- Unsaved-change badge and beforeunload warning.
- Export a new PDF and validate it by reopening.

---

## 3. Data model

`TextOverlay` in `pdf-editor-types.ts`:

```ts
{
  id, pageIndex,
  x, y, width, height,     // displayed page coordinates in PDF points
  text, font, fontSize, color, opacity,
  rotation, align, bold, italic, lineHeight
}
```

Coordinates are stored in **display orientation**, top-left origin, independent
of zoom. The viewer multiplies by the current PDF.js scale for the DOM overlay.

The export layer converts them to unrotated PDF user space with the shared
geometry utility.

---

## 4. Coordinate handling

`pdf-geometry.ts` provides:

- `geometryForPage(page)` → CropBox origin, unrotated size, displayed size,
  rotation, MediaBox size.
- `displayPointToPdf(point, geometry)`.
- `displayRectToPdf(rect, geometry)`.
- `rotateDisplayPoint(point, centre, degrees)`.
- `pdfTextRotation(displayRotation, pageRotation)`.
- `cropBoxFromDisplayInsets`.

For each text line:

1. Wrap text to the overlay width.
2. Compute aligned display-space line origin.
3. Rotate that point around the overlay centre when the overlay is rotated.
4. Map to unrotated PDF coordinates.
5. Draw with `pdf-lib` rotation `pageRotation - overlayRotation` (counter-clockwise).

The result is that a horizontal overlay appears horizontal on a page with
`/Rotate 90`, 180 or 270. This was visually verified by rendering exported PDFs
with a test-only PDFium renderer; the overlay appears upright and centered on a
90°-rotated page.

---

## 5. Page rotation and CropBox

- PDF.js applies page rotation to the preview viewport.
- The editor uses displayed dimensions from `inspection.pages`, so portrait and
  landscape pages have correct limits.
- `geometryForPage` uses `getCropBox()` (which pdf-lib resolves through inherited
  page attributes) for page origin/size.
- A cropped PDF opened in the editor uses the visible CropBox origin. Overlays
  are placed relative to the visible page, not the MediaBox.

---

## 6. Fonts and encoding

Supported standard fonts:

| Family | Regular | Bold | Italic | Bold italic |
| --- | --- | --- | --- | --- |
| Helvetica | Helvetica | Helvetica-Bold | Helvetica-Oblique | Helvetica-BoldOblique |
| Times | Times-Roman | Times-Bold | Times-Italic | Times-BoldItalic |
| Courier | Courier | Courier-Bold | Courier-Oblique | Courier-BoldOblique |

These are PDF standard fonts and use WinAnsi/Latin character coverage. APOS
validates each line with `font.encodeText()` before drawing. Unsupported
characters produce:

```text
unsupported-character
“The selected PDF font cannot encode some characters in this text.”
```

No silent replacement or corrupt text is allowed.

---

## 7. Wrapping and layout

- Explicit newlines are preserved.
- Words are wrapped to the overlay width using the actual PDF font metrics.
- A word wider than the box is split by characters.
- Alignment controls each line's horizontal origin.
- Line spacing multiplies font size.
- The editor does not clip text to the box; overflow can extend beyond the visual
  box in both preview and export.

Text opacity uses pdf-lib graphics state opacity.

---

## 8. Undo/redo

`useEditorHistory` stores at most 50 snapshots of overlay state. It never stores
PDF bytes.

- Add/delete/property changes record a history entry.
- Dragging/resizing calls `pushHistory()` at gesture start and updates the live
  overlay without recording every mouse move.
- Undo/redo shortcuts are ignored while typing in inputs/textareas.

Cap: 50 states. Beyond that, oldest states are discarded.

---

## 9. Export pipeline

```text
overlays
  → validate page indices and non-empty text
  → load PDF with pdf-lib
  → group overlays by page
  → embed only needed fonts
  → wrap and validate text
  → draw each line with colour/opacity/rotation
  → save new PDF
  → return Blob
```

Filename: `<source>-edited.pdf`.

The output is not reopened in the worker because pdf-lib has no text-extraction
validator; the E2E suite reopens the downloaded PDF with pypdf and verifies:
- page count,
- overlay text presence,
- original text preservation,
- 3-page fixture integrity.

---

## 10. Validation evidence

E2E (`phase5-tools-check.mjs`):

- Uploaded a 3-page rotated fixture.
- Added “APOS overlay test”.
- Dragged the overlay 36×28 px.
- Resized it from 77 to 113 px.
- Deleted → undo → redo → undo.
- Exported and downloaded.
- Reopened with pypdf: 3 pages; overlay text exists.
- Source SHA-256 unchanged.
- No console/page errors.

Mobile at 390 px produced a valid 3-page PDF with “Mobile overlay”.

Unit tests:

- normal overlay,
- empty overlay rejection,
- unsupported emoji character rejection,
- styled Times bold/italic rotated overlay,
- geometry mapping for all rotations.

---

## 11. Limitations

- Original embedded text is not editable/replaceable.
- Standard fonts only; Unicode coverage is Latin/WinAnsi.
- No text extraction into an editable rich-text layer.
- No clipping to overlay box.
- No image/shape insertion in this phase.
- No flattening/rasterization option.
- Up to 200 overlays and 500 pages.
- Preview font metrics differ slightly from PDF font metrics.
- Browser memory limits apply.

---

## 12. Source

```text
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-geometry.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.test.ts
apps/apos-web/src/core/editor/useEditorHistory.ts
apps/apos-web/src/components/pdf-editor/PdfDocumentViewer.tsx
apps/apos-web/src/components/pdf-editor/PdfEditorChrome.tsx
apps/apos-web/src/features/pdf-editor/EditPdfTextTool.tsx
apps/apos-web/src/core/workers/pdf.worker.ts
apps/apos-web/src/core/engine/usePdfJob.ts
```
