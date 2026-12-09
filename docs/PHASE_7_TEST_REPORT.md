# APOS Phase 7 Test Report

**Date:** 22 November 2026
**Scope:** Image Converter, Image Compressor, Image Resize, Word to PDF,
Extract Text, Excel to PDF, CSV to PDF, PowerPoint to PDF.
**Evidence:** `docs/verification/phase7-tools-results.json`,
`docs/verification/phase7-performance.json`, pytest and unit-test output.

---

## 1. Test environment

- Windows desktop.
- Node v24.21.0.
- Python 3.12.10.
- Microsoft Edge via Playwright.
- APOS web `http://127.0.0.1:5173`; API `http://127.0.0.1:8000`.
- ReportLab 5.1.0.

---

## 2. Fixtures

Created by `scripts/verification/create-phase7-fixtures.py`:

| Fixture | Purpose |
| --- | --- |
| `phase7-sample.docx` | Headings, bold/italic runs, lists, table, image, page break |
| `phase7-sample.xlsx` | Two sheets, dates, booleans, formulas, merge, widths |
| `phase7-sample.pptx` | Two 16:9 slides, text, table, picture, speaker notes |
| `phase7-sample.csv` | Quoted comma, embedded newline, formula-looking text |
| `phase7-sample.tsv` | Tab delimiter |
| `phase7-long.csv` | 180 rows for pagination/header repetition |
| `phase7-encrypted.pdf` | AES-256 encrypted PDF for Extract Text rejection |
| `phase7-alpha.png` | Transparent RGBA image |
| `phase7-photo.png` / `.jpg` | Large noisy photo-like image for compression |
| `phase7-exif.jpg` | EXIF orientation 6 fixture |
| `phase7-oversize.png` | 7000×20 image for rejection |
| `phase7-sample.gif` / `.bmp` | Additional format inputs |
| `phase7-sample.png` | Small valid image |

---

## 3. Unit tests

Command: `npm run test:unit`

Result: **65/65 passed**, 9 test files.

New Phase 7 unit tests:

- CSV quoted commas and embedded newlines.
- Tab delimiter and escaped quotes.
- Formula-like value counting without evaluation.
- Unclosed quote rejection.
- UTF-8 BOM and blank trailing rows.
- CSV PDF page generation and reopening.
- Formula warning.
- Empty CSV rejection.

---

## 4. API/pytest

Command: `npm run test:api`

Result: **37/37 passed**, 6 warnings, 0 failed.

New Phase 7 API tests:

- Capabilities expose all three office renderers as available.
- DOCX → PDF content, page count, table, image and appendix.
- XLSX → PDF two sheets, formula text, merged range, dates/booleans.
- PPTX → PDF two slides, text, table, picture, notes warning.
- Wrong extension rejection.
- Malformed ZIP rejection.
- Cross-format container rejection (XLSX as PPTX; PPTX as DOCX).
- Legacy `.doc/.xls/.ppt`, macro `.docm`, and ODP rejection.
- Path-traversal filename neutralization.
- Single-use download tokens.

Existing Phase 4 regression tests continue to pass inside the same 37-test
suite.

---

## 5. Phase 7 browser E2E

Command: `node scripts/verification/phase7-tools-check.mjs`

Result: **139/139 passed**, 0 failed (Microsoft Edge).

Coverage:

### Images

- PNG alpha preserved (RGBA, alpha extrema 0–160).
- GIF and BMP input converted to PNG.
- JPEG compression at 50% and quality 40 produced 450×300 / 20,007 bytes from
  1,272,237 bytes.
- EXIF orientation applied (100×200 display resized to 30×60).
- Percentage resize + WebP output (450×300).
- Batch ZIP with two valid PNG entries.
- Renamed PNG rejected.
- 7000×20 image rejected.
- Source unchanged; no upload; no external request; no console errors.

### Document

- Extract Text produced 988 characters with three page markers.
- Encrypted PDF rejected with unlock-first message.
- Word to PDF produced 2 pages with headings, lists, table, image, appendix.
- Source unchanged; local endpoint used; no external request; no console error.

### Spreadsheet

- Excel to PDF produced 2 pages with both sheets, formula text and merged
  heading.
- Formula recalculation limitation visible.
- CSV produced quoted-comma/embedded-newline/formula-like content.
- 180-row CSV produced 7 pages with repeated header.
- Source unchanged; browser/local mode correct; no external request.

### Presentation

- PPTX produced 2 pages in slide order.
- Native 16:9 size 959.98×540 pt.
- Text, table and picture summary checks.
- Notes warning shown.
- Source unchanged; local endpoint used; no external request.

### Presentation/UX

- 8 tools × 9 viewports = **72/72** responsive checks.
- 8 tools × 2 themes = **16/16** theme checks.
- Mobile file pickers present at 360–430 px.

---

## 6. Regression suites

| Suite | Command | Result |
| --- | --- | --- |
| Unit | `npm run test:unit` | **65/65** |
| Phase 3 E2E | `npm run test:tools` | **138/138** |
| Phase 3 security | `npm run test:security` | **3/3** |
| Phase 4 E2E | `npm run test:conversion` | **175/175** |
| Phase 4 security | `npm run test:conversion:security` | **13/13** |
| Phase 5 E2E | `npm run test:editor` | **152/152** |
| Phase 5 security | `npm run test:editor:security` | **24/24** |
| Phase 6 E2E | `npm run test:phase6` | **121/121** |
| Browser suite | `npm run verify:browser` | **84/84 APOS + 7/7 Parchment** |
| Typecheck | `npm run typecheck` | Pass |
| Build | `npm run build` | Pass |
| Verify | `npm run verify` | **247/248, 0 failed, 1 N/A** |

---

## 7. Independently reopened outputs

| Output | Independent check |
| --- | --- |
| `image-convert.png` | Pillow: PNG RGBA 420×240, alpha |
| `image-compress.jpg` | Pillow: JPEG RGB 450×300, smaller than source |
| `image-resize-exif.png` | Pillow: 30×60, orientation applied |
| `image-resize-percent.webp` | Pillow: WebP 450×300 |
| `image-batch.zip` | Two PNG entries |
| `word-to-pdf.pdf` | pypdf: 2 pages, text/table/appendix extracted |
| `excel-to-pdf.pdf` | pypdf: 2 pages, sheets/formula/merge text extracted |
| `csv-to-pdf.pdf` | pypdf: quoted values and formula text extracted |
| `csv-to-pdf-long.pdf` | pypdf: 7 pages, header repeated |
| `powerpoint-to-pdf.pdf` | pypdf: 2 pages, 960×540 pt, slide text extracted |
| `extract-text.txt` | UTF-8 text with 3 page markers |

---

## 8. Test gaps

- 50 MB office stress files not tested.
- 5,000-row × 80-column Excel limit not stress-tested.
- 20-image batch memory profile not measured.
- Real iOS/Android hardware not tested.
- No public certificate path involved in Phase 7.
- Charts, SmartArt and media fixtures are not rendered by design, so only
  warnings were exercised.
- No external OCR in Phase 7; scanned Extract Text behavior directs to OCR.

These gaps are stated explicitly and do not affect the tested capabilities.
