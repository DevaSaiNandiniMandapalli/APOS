# APOS PDF Crop Engine

**Tool ID:** `crop-pdf`
**Route:** `/tools/crop-pdf`
**Mode:** Browser-local
**Engine:** pdf-lib 1.17.1 + PDF.js 6.5.438
**Status:** Available

---

## 1. What crop changes

APOS Crop PDF changes the **CropBox** of selected pages.

It does **not** remove page content and it does **not** rewrite the MediaBox. A
PDF viewer or printer displays/clips to the CropBox, so the user sees a cropped
page while the original content remains available inside the file.

Box definitions:

| Box | Meaning | Phase 5 behavior |
| --- | --- | --- |
| MediaBox | Physical page medium | Preserved unchanged |
| CropBox | Region displayed/printed | Updated by this tool |
| BleedBox | Production bleed area | Preserved unchanged |
| TrimBox | Intended finished page | Preserved unchanged |
| ArtBox | Meaningful content extent | Preserved unchanged |

This is a lossless crop, not a raster crop.

---

## 2. Features

- Upload/open a PDF.
- Render page previews and thumbnails.
- Page selection: all, first, last, custom ranges, individual pages.
- Uniform presets (0/12/24/36/48 pt).
- Independent top/bottom/left/right margins.
- Reset margins.
- Live crop boundary preview with shaded excluded area.
- Rotated and mixed-size page support.
- Reopen/validate output.
- Source file never modified.

---

## 3. Crop math

Insets are interpreted in the **displayed** orientation (after `/Rotate`). The
conversion utility maps them to unrotated CropBox coordinates.

Let:

```text
W,H = unrotated CropBox width/height
x,y = CropBox origin
t,b,l,r = displayed top/bottom/left/right insets
```

Cases:

| Page rotation | New x | New y | New width | New height |
| --- | ---: | ---: | ---: | ---: |
| 0° | x+l | y+b | W-l-r | H-t-b |
| 90° | x+t | y+l | W-t-b | H-l-r |
| 180° | x+r | y+t | W-l-r | H-t-b |
| 270° | x+b | y+r | W-t-b | H-l-r |

If the new width/height ≤ 1 pt, the operation fails with a clear error.

A non-zero inherited CropBox origin is respected. `pdf-lib.getCropBox()` resolves
inherited page attributes; the result is used as the base for the new explicit
CropBox.

---

## 4. Preview

`PdfDocumentViewer` renders the page with its rotation. The crop overlay draws:

- semi-transparent top/bottom/left/right excluded regions,
- a red boundary around the retained area.

The shaded area uses the same displayed insets as the exported CropBox, so the
boundary represents the result (PDF viewers apply CropBox clipping).

---

## 5. Processing pipeline

```text
PDF
  → pdf-lib load
  → select pages (all if empty)
  → read crop-box-aware geometry
  → map displayed insets to unrotated CropBox
  → page.setCropBox(x, y, width, height)
  → save new PDF
```

Filename: `<source>-cropped.pdf`.

The page content stream is not rewritten. MediaBox is not changed.

---

## 6. Validation evidence

Unit tests:

- Rotated 90° page, 24 pt inset all sides:
  - CropBox `{x:24, y:24, width:352, height:552}`.
  - MediaBox remains 400×600.
  - Rotation remains 90°.
- Non-zero CropBox origin and asymmetric insets (10/20/30/40):
  - `{x:30, y:20, width:330, height:570}` for a 400×600 page.

E2E:

- Uploaded `phase5-rotated.pdf` (400×600 @90°, 600×400 @180°, 300×500 @270°).
- Applied 24 pt preset to all pages.
- Reopened with pypdf:
  - CropBoxes `352×552`, `552×352`, `252×452`.
  - MediaBoxes `400×600`, `600×400`, `300×500`.
  - Rotations `90,180,270`.
- Source SHA-256 unchanged.
- No console/page errors.

Security:

- No `/api/convert` request; 0 external HTTP(S) requests.

---

## 7. Limitations

- Only CropBox is changed; Trim/Bleed/Art boxes are intentionally untouched.
- Content outside CropBox remains in the PDF (lossless, not redacted).
- No visual drag handles on the page; numeric margins/presets are used.
- Crop is page-by-page/selected-page; no per-page different margins in one run.
- Cropped output opened in another editor may show/hide CropBox depending on that
  editor's UI; PDF viewers/printers normally honor it.
- Up to 500 pages.
- CropBox is not a security redaction mechanism.

---

## 8. Source

```text
apps/apos-web/src/features/pdf-editor/CropPdfTool.tsx
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-geometry.ts
apps/apos-web/src/components/pdf-editor/PdfDocumentViewer.tsx
apps/apos-web/src/components/pdf-editor/PdfPageSelection.tsx
apps/apos-web/src/core/workers/pdf.worker.ts
```
