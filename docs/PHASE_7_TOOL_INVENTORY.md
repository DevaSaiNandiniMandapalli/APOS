# APOS Phase 7 Tool Inventory

**Date:** 22 November 2026
**Scope:** The eight registered Planned tools in Image, Document, Spreadsheet
and Presentation studios.

---

## 1. Summary

| # | Tool | ID | Studio | Route | Proposed status |
| ---: | --- | --- | --- | --- | --- |
| 1 | Image Converter | `image-convert` | Image Studio | `/tools/image-convert` | Available |
| 2 | Image Compressor | `image-compress` | Image Studio | `/tools/image-compress` | Available |
| 3 | Image Resize | `image-resize` | Image Studio | `/tools/image-resize` | Available |
| 4 | Word to PDF | `word-to-pdf` | Document Studio | `/tools/word-to-pdf` | Available |
| 5 | Extract Text | `extract-text` | Document Studio | `/tools/extract-text` | Available |
| 6 | Excel to PDF | `excel-to-pdf` | Spreadsheet Studio | `/tools/excel-to-pdf` | Available |
| 7 | CSV to PDF | `csv-to-pdf` | Spreadsheet Studio | `/tools/csv-to-pdf` | Available |
| 8 | PowerPoint to PDF | `powerpoint-to-pdf` | Presentation Studio | `/tools/powerpoint-to-pdf` | Available |

Status is provisional until the completion gate in the final report passes.

---

## 2. Image Studio

### 2.1 Image Converter — `image-convert`

- **Route:** `/tools/image-convert`
- **Input:** PNG, JPEG, WebP, GIF (first frame), BMP. Maximum 25 MB per image,
  maximum 6,000 px per side, maximum 40 MP decoded.
- **Output:** PNG, JPEG, WebP. Multiple outputs; ZIP for batches.
- **Engine:** Browser `createImageBitmap` with EXIF orientation, Canvas 2D,
  `canvas.toBlob`.
- **Mode:** Browser-local.
- **Options:** output format; JPEG/WebP quality; batch.
- **Preservation:** PNG/WebP retain alpha where the source has it; JPEG flattens
  transparency onto white and warns.
- **Limitations:** TIFF, HEIC, SVG and animated-GIF playback are unsupported.
  GIF conversion uses the first decoded frame. PNG quality control is not
  available because Canvas PNG encoding is lossless.
- **Tests:** all supported inputs, extension/signature mismatch, transparent
  output, batch ZIP, oversize rejection, actual size report.

### 2.2 Image Compressor — `image-compress`

- **Route:** `/tools/image-compress`
- **Input:** PNG, JPEG, WebP, GIF, BMP under the same limits.
- **Output:** PNG, JPEG or WebP; default keeps the source format where possible.
- **Engine:** Browser Canvas re-encode, optional maximum-dimension downscale.
- **Mode:** Browser-local.
- **Options:** quality 10–100 for JPEG/WebP; optional max dimension percentage;
  batch.
- **Reporting:** original bytes, output bytes, bytes saved and whether output
  grew. No guaranteed reduction claim.
- **Limitations:** PNG re-encoding may not reduce size; lossy quality applies only
  to JPEG/WebP. Transparency is preserved for PNG/WebP.
- **Tests:** real size comparison, low-quality JPEG, PNG behavior, transparency,
  invalid images, batch.

### 2.3 Image Resize — `image-resize`

- **Route:** `/tools/image-resize`
- **Input:** PNG, JPEG, WebP, GIF, BMP.
- **Output:** PNG, JPEG, WebP.
- **Engine:** Browser Canvas `drawImage` with high-quality smoothing.
- **Mode:** Browser-local.
- **Options:** exact width/height, percentage, maintain aspect ratio, output
  format, JPEG/WebP quality, batch.
- **Preservation:** EXIF orientation applied before sizing; PNG/WebP alpha is
  preserved; JPEG flattens alpha onto white.
- **Limitations:** no pixel-level resampling control beyond browser smoothing;
  no TIFF; no upscaling guarantee of quality.
- **Tests:** exact pixel dimensions, percentage, aspect-ratio lock, EXIF
  orientation, batch, oversize.

---

## 3. Document Studio

### 3.1 Word to PDF — `word-to-pdf`

- **Route:** `/tools/word-to-pdf`
- **Input:** `.docx` only, up to 50 MB.
- **Output:** PDF.
- **Engine:** `python-docx` parsing + ReportLab 5.1.0 layout; pypdf output
  validation.
- **Mode:** Local APOS service.
- **Preserved:** headings and paragraph text, basic run formatting (bold, italic,
  underline), simple lists, tables, inline images, page breaks, alignment.
- **Not preserved:** exact Word pagination, columns, headers/footers, footnotes,
  text boxes, tracked changes, comments, fields, SmartArt, macros, embedded
  objects, advanced numbering.
- **Limitations disclosed in UI.**
- **Tests:** DOCX with headings/paragraphs/table/image; output text and page
  count; invalid ZIP; wrong extension; unsupported features warning.

### 3.2 Extract Text — `extract-text`

- **Route:** `/tools/extract-text`
- **Input:** PDF.
- **Output:** TXT or Markdown.
- **Engine:** PDF.js `getTextContent`; browser-local.
- **Options:** output format; page separators.
- **Preserved:** page order and readable text position order as returned by
  PDF.js.
- **Limitations:** scanned/image-only PDFs produce little or no text; use OCR.
  Complex multi-column order and vector glyphs can differ from visual order.
- **Tests:** known fixture text, page count, TXT/MD download, encrypted PDF
  rejection, empty-text reporting.

---

## 4. Spreadsheet Studio

### 4.1 Excel to PDF — `excel-to-pdf`

- **Route:** `/tools/excel-to-pdf`
- **Input:** `.xlsx` only, up to 50 MB.
- **Output:** PDF.
- **Engine:** `openpyxl` parsing + ReportLab table layout; pypdf validation.
- **Mode:** Local APOS service.
- **Preserved:** sheet names, cell values, dates, booleans, merged ranges, row
  heights/column widths where practical, basic bold headers and table grid.
- **Formulas:** never executed. Cached values are used when present; otherwise
  the formula text is displayed. No calculation engine is claimed.
- **Not preserved:** macros, pivot tables, external links, charts, embedded
  objects, conditional formatting, full Excel print layout.
- **Limits:** 5,000 rows and 80 columns per sheet; additional rows/columns are
  reported and omitted.
- **Tests:** two sheets, dates/booleans/formulas, merged cells, output reopen,
  invalid workbook, wrong extension.

### 4.2 CSV to PDF — `csv-to-pdf`

- **Route:** `/tools/csv-to-pdf`
- **Input:** CSV or TSV up to 5 MB.
- **Output:** PDF.
- **Engine:** APOS CSV parser + pdf-lib table layout; browser-local.
- **Options:** delimiter auto/comma/tab, first-row header, repeat header on each
  page.
- **Safety:** formula-looking text is rendered literally, not evaluated. No CSV
  formula execution. No file upload.
- **Limits:** 20,000 rows, 100 columns, 200 PDF pages.
- **Tests:** quoted commas, embedded newlines, TSV, header repetition, malformed
  rows, oversized input, formula-looking text.

---

## 5. Presentation Studio

### 5.1 PowerPoint to PDF — `powerpoint-to-pdf`

- **Route:** `/tools/powerpoint-to-pdf`
- **Input:** `.pptx` only, up to 50 MB.
- **Output:** PDF.
- **Engine:** `python-pptx` parsing + ReportLab slide rendering; pypdf
  validation.
- **Mode:** Local APOS service.
- **Preserved:** slide order, slide dimensions/aspect ratio, text boxes, basic
  font size/bold/italic/alignment/colour, pictures, simple tables, autoshape
  text.
- **Not preserved:** animations, transitions, SmartArt, charts, embedded media,
  notes/handouts, master/layout fidelity, exact PowerPoint typography.
- **Limitations disclosed in UI.**
- **Tests:** two-slide deck with text, table, image; page count, text/table
  content, slide aspect; invalid PPTX; wrong extension.

---

## 6. Shared tests

- 8 tools × 9 viewports (63 responsive checks).
- 8 tools × light/dark (16 theme checks).
- No external request during browser-local tools.
- Local-service tools disclose loopback processing.
- Source files unchanged after every operation.
- Output downloads are reopened independently.
- API tests for wrong extension, malformed OOXML, oversize and path traversal
  filename.
- Temp cleanup after downloads and failures.
