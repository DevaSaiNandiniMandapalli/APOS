# APOS OCR Engine Architecture

**Runtime:** Tesseract.js 7.0.0 (Apache-2.0), tesseract.js-core 7.0.0,
PDF.js 6.5.438 (Apache-2.0), pdf-lib 1.17.1 (MIT)
**Mode:** Browser-local
**UI:** `apps/apos-web/src/features/pdf-ocr/OcrPdfTool.tsx`

---

## 1. Pipeline

```text
PDF or PNG/JPEG
      |
      v
PDF.js page render  ->  canvas at 150/200/300 DPI (max side 5000 px)
      |                  or image decode -> canvas (max 6000 px/side)
      v
Tesseract.js Web Worker (local worker.min.js + core.js + eng.traineddata.gz)
      |
      v
Line-level recognition results + confidence + bounding boxes
      |
      v
pdf-lib: page image + invisible Helvetica text layer
      |
      v
Searchable PDF (all selected pages) + UTF-8 text export
```

Source:

```text
apps/apos-web/src/core/ocr/ocr-engine.ts
apps/apos-web/src/core/ocr/language-registry.ts
apps/apos-web/src/features/pdf-ocr/OcrPdfTool.tsx
apps/apos-web/src/features/pdf-ocr/PdfOcrWorkspace.tsx
apps/apos-web/public/tesseract/worker.min.js
apps/apos-web/public/tesseract/core.js
apps/apos-web/public/tesseract/eng.traineddata.gz
```

---

## 2. Local-only asset loading

Tesseract.js is configured explicitly:

```ts
createWorker("eng", OEM.LSTM_ONLY, {
  workerPath: "/tesseract/worker.min.js",
  corePath: "/tesseract/core.js",
  langPath: "/tesseract",
  gzip: true,
  cacheMethod: "none",
  workerBlobURL: true,
})
```

`cacheMethod: "none"` avoids writing a second language cache into browser
storage. The bundled `core.js` is the SIMD LSTM WASM bundle. All assets are
served by the APOS origin; no CDN, external OCR API or remote language download
is used.

---

## 3. Input and page handling

Supported input:

- PDF (text, scanned, image-only and mixed).
- PNG.
- JPEG.

TIFF is **not** supported because no audited local TIFF decoder was integrated;
the UI and registry omit TIFF.

Page selection:

- Default selects all pages, capped at 25.
- Existing `PdfPageSelection` component supports ranges/selection.
- PDFs above 25 pages select the first 25 and show a limit warning.
- Page order follows source page order.

Limits:

- 25 pages per OCR run.
- 25 MB file.
- Image dimension 6,000 px per side.
- Rendered PDF page max side 5,000 px.
- 150/200/300 DPI.

---

## 4. Recognition and text layer

Tesseract.js 7 returns hierarchy `blocks -> paragraphs -> lines -> words`.
The engine flattens words for confidence/reporting and builds **line-level**
recognition data.

For each page:

1. Draw the rendered canvas onto a new PDF page at the original PDF point size.
2. For each recognized line, draw the line text with `opacity: 0` using
   Helvetica at an approximate baseline and size.
3. If a line contains a character the standard font cannot encode, fall back
   to drawing only the encodable words within that line.
4. Remove the canvas reference after the page is embedded; only the current
   canvas is retained.

Line-level text (rather than one text object per word) was chosen so extracted
text keeps word order and spaces. The real result:

```text
APOS OCR TEST 2026
Searchable local document
Reference line three
APOS OCR PAGE TWO
```

Searchable PDF output is rasterized for visual fidelity. It does not preserve
original vectors or an existing selectable text layer; the new invisible layer
provides searchability.

---

## 5. Progress and cancellation

Progress phases:

- `preparing` - engine/language loading and page rendering.
- `processing` - recognition per page.
- `finalizing` - building the PDF and verifying page count.

The UI shows a live percentage, current page and recognized word count.
Cancellation aborts between page operations. A Tesseract recognition already in
flight is not forcibly interrupted; the loop stops after that call returns.
Temporary worker/document objects are terminated/destroyed in `finally`.

---

## 6. Output verification in the browser

Before returning:

- `PDFDocument.load(pdfBytes)` is called again.
- Reopened page count must equal the selected page count.
- The text layer is generated from the same recognition results.
- The text export is UTF-8.

Independent verification in Phase 6 used pypdf to extract text from the
downloaded searchable PDFs:

- `browser-searchable.pdf` - 1 page, text extracted.
- `browser-searchable-pdf.pdf` - 2 pages, both pages extracted in order.

---

## 7. Privacy

- No document/image bytes are sent to `/api/convert` or `/api/security`.
- No external request was observed in E2E tests.
- Language data and WASM are local app assets.
- No analytics are attached to OCR.
- Outputs exist only in browser memory as object URLs and are revoked when the
  workspace is reset or unmounted.

---

## 8. Known limitations

- English only (`eng`).
- No TIFF, HEIC or SVG input.
- No layout/table reconstruction; approximate line placement only.
- Output pages are images; vector content is lost.
- SIMD WebAssembly support is required for the bundled core.
- 25-page and 25 MB limits are product limits, not hardware limits.
- OCR quality depends on scan resolution, skew, language and image quality.
- No per-word interactive correction UI in Phase 6.
