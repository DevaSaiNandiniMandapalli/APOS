# Image Studio Implementation Report

**Phase:** 7
**Date:** 22 November 2026
**Tools:** Image Converter, Image Compressor, Image Resize
**Mode:** Browser-local

---

## 1. Tools and routes

| Tool | ID | Route | Status |
| --- | --- | --- | --- |
| Image Converter | `image-convert` | `/tools/image-convert` | **Available** |
| Image Compressor | `image-compress` | `/tools/image-compress` | **Available** |
| Image Resize | `image-resize` | `/tools/image-resize` | **Available** |

---

## 2. Source map

```text
apps/apos-web/src/core/image/image-types.ts
apps/apos-web/src/core/image/image-engine.ts
apps/apos-web/src/features/image-studio/ImageStudioTool.tsx
apps/apos-web/src/features/image-studio/ImageTools.tsx
apps/apos-web/src/features/image-studio/ImageStudioWorkspace.tsx
apps/apos-web/src/features/image-studio/ids.ts
apps/apos-web/src/pages/ToolDetail.tsx
apps/apos-web/src/lib/tools.ts
```

---

## 3. Engine

- `createImageBitmap(file, { imageOrientation: "from-image" })` decodes and
  applies EXIF orientation.
- Fallback `HTMLImageElement` decode for browsers that cannot use
  `createImageBitmap`.
- Canvas 2D high-quality smoothing for scaling.
- `canvas.toBlob()` for PNG, JPEG and WebP encoding.
- `fflate` ZIP for batch downloads.

No image is uploaded. There is no server endpoint for Image Studio.

---

## 4. Input/output formats

Input, verified:

- PNG
- JPEG
- WebP
- GIF (first frame)
- BMP

Output, verified:

- PNG (lossless, alpha preserved)
- JPEG (quality-controlled, alpha flattened onto white)
- WebP (quality-controlled, alpha preserved)

Rejected with clear errors:

- TIFF, HEIC, SVG.
- Files whose extension does not match their binary signature.
- Images above 25 MB, 6,000 px per side or 40 MP decoded.
- Output dimensions above 6,000 px per side or 40 MP.

The registry was corrected to remove the previous TIFF input/output claim.

---

## 5. Tool behavior

### Image Converter

- Output format selection.
- JPEG/WebP quality slider.
- Batch of up to 20 images / 150 MB.
- ZIP download when more than one output exists.
- Alpha preserved for PNG/WebP.
- Animated GIF limitation disclosed.

### Image Compressor

- Output format selection.
- Quality 10–100 for JPEG/WebP.
- Optional downscale to 100/75/50/25%.
- Reports original bytes, output bytes, bytes saved and whether output grew.
- PNG is lossless and may not shrink.

### Image Resize

- Exact pixel width/height or percentage.
- Optional aspect-ratio lock.
- Output format selection.
- Batch applies the same dimensions/percentage to each selected image.
- EXIF orientation is applied before sizing.

---

## 6. Real output evidence

All under `.apos/output/phase7/`:

- `image-convert.png` - 420×240 PNG, RGBA, alpha extrema `(0, 160)`.
- `image-compress.jpg` - 450×300 JPEG, 20,007 bytes from 1,272,237 bytes.
- `image-resize-exif.png` - 30×60 from an EXIF-oriented 100×200 display.
- `image-resize-percent.webp` - 450×300 WebP.
- `image-batch.zip` - two valid PNG entries.
- `image-formats.zip` - GIF and BMP converted to valid PNG entries.

---

## 7. Tests

| Check | Result |
| --- | --- |
| PNG alpha preservation | Pass |
| JPEG quality/size reduction | Pass (JPEG 450×300, 20 KB) |
| GIF input | Pass |
| BMP input | Pass |
| EXIF orientation | Pass (30×60, not 60×30) |
| Percentage resize | Pass |
| WebP output | Pass |
| Batch ZIP | Pass (2 entries) |
| Renamed input rejected | Pass |
| Oversized dimensions rejected | Pass |
| Source unchanged | Pass |
| Browser-local / no external request | Pass |
| No console errors | Pass |
| Responsive 3 tools × 9 viewports | Pass |
| Light/dark themes | Pass |

---

## 8. Limitations

- No TIFF or HEIC decoder.
- Animated GIFs use the first decoded frame, not animation.
- PNG quality control is not available because Canvas PNG encoding is
  lossless.
- Browser Canvas resampling is high quality but not a professional
  Lanczos/lab-color engine.
- JPEG cannot retain alpha.
- Batch processing is sequential and all-or-nothing for the current run; it
  does not provide per-file retry.
- Very large images are rejected rather than tiled.
- No image metadata editing (EXIF/XMP/IPTC) beyond orientation handling.
