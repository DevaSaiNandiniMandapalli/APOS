# PDF and Image Conversion Engine

This document covers the two **browser-local** image tools:

- PDF to Images (`pdf-to-images`).
- Images to PDF (`images-to-pdf`).

Neither tool uploads the source document to a server.

---

## 1. PDF to Images

**Route:** `/tools/pdf-to-images`
**Engine:** PDF.js 6.5.438 + Canvas + fflate 0.8.3
**Mode:** Browser-local

### Pipeline

```text
PDF file
  → PDF signature and page inspection (pdf-lib)
  → PDF.js getDocument in its own worker
  → page.getViewport(scale = DPI / 72)
  → canvas render
  → canvas.toBlob(PNG or JPEG)
  → bytes + per-page download name
  → fflate ZIP (async)
  → individual file list + ZIP download
```

### Options

- Page selection:
  - Click thumbnails.
  - Page range (`1-5, 8`).
  - Select all / deselect all.
- Format: PNG (lossless) or JPEG.
- Resolution: 96, 150 or 300 DPI.
- JPEG quality: 50–100%.
- Output order follows ascending source page order.
- Individual image downloads and one ZIP.

### Limits

| Limit | Value |
| --- | ---: |
| Pages per export | 100 |
| Maximum canvas side | 6,000 px |
| Maximum page pixels | 50 MP |
| Preview thumbnails | 80 pages |
| Source PDF size | 100 MB (Phase 3 validation) |

If a page would exceed the pixel/dimension cap, the scale is reduced and a
warning is shown. The tool does not claim native 300 DPI for arbitrarily large
pages.

### Output validation

- ZIP is downloaded by Playwright and unpacked with fflate.
- PNG signature/dimensions are checked from the IHDR.
- JPEG SOF dimensions and `FF D8` signature are checked.
- A4 at 150 DPI produced 1240 × 1753 px (rounded down from 1753.94).
- Mixed PDF page 1 at 96 DPI produced a valid JPEG.

### Limitations

- Password-protected PDFs are rejected.
- 100-page export cap.
- Very large page dimensions are scaled down.
- PNG/JPEG encoding happens in the tab; no server fallback.
- Preview thumbnails are hidden above 80 pages but range selection still works.

### Source

- UI: `apps/apos-web/src/features/conversion/PdfToImagesTool.tsx`
- Engine: `apps/apos-web/src/core/conversion/pdf-to-images.ts`
- PDF.js config: `apps/apos-web/src/core/pdf/pdfjs.ts`
- Preview: `apps/apos-web/src/components/pdf-preview/PdfThumbnailGrid.tsx`

---

## 2. Images to PDF

**Route:** `/tools/images-to-pdf`
**Engine:** Canvas + pdf-lib 1.17.1
**Mode:** Browser-local

### Supported input

- PNG (`89 50 4E 47 0D 0A 1A 0A`).
- JPEG (`FF D8 FF`).
- WebP (`RIFF....WEBP`).

TIFF, HEIC, SVG and GIF are **not** decoded in this build. The tool registry was
corrected from the Phase 1 “TIFF/HEIC” claim to the actual supported formats.

### Pipeline

```text
Images
  → extension + magic-byte validation
  → browser decode (createImageBitmap; HTMLImageElement fallback)
  → apply rotation (0/90/180/270)
  → contain or cover crop
  → encode JPEG (quality) or PNG
  → pdf-lib embedJpg/embedPng
  → one page per image
  → save PDF
  → reopen with pdf-lib and compare page count
  → download
```

### Options

- Page size: A4, Letter, Legal, Fit to image.
- Orientation: portrait or landscape.
- Fit: contain (whole image) or cover (crop to fill).
- Margins: 0, 18, 36 or 54 pt.
- Encoding: JPEG or PNG.
- JPEG quality: 50–100%.
- Per-image rotation.
- Reorder with drag-and-drop or touch-friendly arrows.
- Remove individual images.

### Limits

| Limit | Value |
| --- | ---: |
| Images per PDF | 40 |
| Per-image size | 25 MB |
| Total selection | 150 MB |
| Prepared image side | 6,000 px |

Images are re-encoded to apply rotation/quality, so the original bytes are not
embedded unchanged. Source files are never modified.

### Output validation

- pdf-lib reopens the generated PDF and asserts page count equals image count.
- E2E uploaded PNG + JPEG + WebP, moved the JPEG first, rotated it 90°, chose
  Letter landscape, cover fit and small margins.
- Output: 3 pages, each 792 × 612 pt, one image per page.
- PNG/JPEG/WebP fixture hashes were unchanged after conversion.

### Limitations

- TIFF/HEIC not supported.
- Cover mode crops to fill; contain preserves the whole image.
- Very large images are resized to the 6,000 px cap.
- JPEG re-encoding can change fine detail.
- Transparency is composited onto a white PDF page.
- No OCR.

### Source

- UI: `apps/apos-web/src/features/conversion/ImagesToPdfTool.tsx`
- Engine: `apps/apos-web/src/core/conversion/images-to-pdf.ts`
- Limits: `apps/apos-web/src/core/conversion/conversion-limits.ts`

---

## 3. Browser privacy

- All processing stays in the tab.
- No `/api/convert` request is made by either tool.
- Object URLs are revoked on reset/unmount.
- Source files are opened read-only by the File API.
- No document bytes are written to LocalStorage, IndexedDB or a server.
