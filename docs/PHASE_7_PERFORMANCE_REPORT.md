# APOS Phase 7 Performance Report

**Date:** 22 November 2026
**Environment:** Windows, Node v24.21.0, Python 3.12.10, Microsoft Edge via
Playwright, APOS services on `127.0.0.1`.
**Raw data:** `docs/verification/phase7-performance.json`.

---

## 1. Measured operations

| Operation | Mode | Input | Output | Duration |
| --- | --- | ---: | ---: | ---: |
| Word to PDF | Local service | 38,239 B | 65,859 B | 119 ms |
| Excel to PDF | Local service | 5,754 B | 43,195 B | 60 ms |
| PowerPoint to PDF | Local service | 35,383 B | 24,409 B | 57 ms |
| Image Converter (1 image) | Browser | 1,019 B | 3,010 B | 415 ms |
| Image Compressor (JPEG 60%) | Browser | 1,272,237 B | 191,400 B | 290 ms |
| Image Resize (600×400) | Browser | 1,272,237 B | 363,765 B | 310 ms |
| Extract Text (3 pages) | Browser | 8,981 B | 990 B | 987 ms |
| CSV to PDF (180 rows) | Browser | 6,478 B | 39,576 B | 327 ms |

Server-side conversion times within the totals: Word 70 ms, Excel 46 ms,
PowerPoint 38 ms.

The measurements include upload, processing, PDF generation, download and, for
browser tools, page interaction and download. Image conversion output can be
larger than a tiny source because the source is a very small synthetic PNG and
the output is a full PNG re-encode; the UI reports the actual size.

---

## 2. Payload sizes

- Image compression reduced a 1.27 MB PNG to a 191 KB JPEG at 450×300.
- Image resize produced a 364 KB PNG at 600×400.
- Word output is 65,859 B for a 2-page DOCX with a table and image.
- Excel output is 43,195 B for two sheets including formulas displayed as text.
- PowerPoint output is 24,409 B for two 16:9 slides with a table and picture.
- CSV long-table output is 39,576 B for 7 pages / 180 rows.

---

## 3. Build impact

Production build: **pass**.

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial JS | 425.32 kB | 122.52 kB |
| Image Studio tool chunk | 18.37 kB | 6.62 kB |
| CSV to PDF tool chunk | 14.13 kB | 5.63 kB |
| Extract Text tool chunk | 9.89 kB | 3.88 kB |
| Word to PDF tool chunk | 6.57 kB | 2.58 kB |
| Excel to PDF tool chunk | 5.79 kB | 2.42 kB |
| PowerPoint to PDF tool chunk | 5.75 kB | 2.37 kB |
| Image/CSV/office workspaces | 1.07–1.48 kB each | — |
| PDF.js selection/pdf-lib | 500.15 kB | 149.79 kB |
| PDF.js worker | 1,271.92 kB | — |
| APOS PDF worker | 463.20 kB | — |
| CSS | 43.34 kB | 8.67 kB |

The existing Markdown/pdfmake chunk remains 2,013.08 kB (885.03 kB gzip). Vite
warns about chunks over 500 kB; this is unchanged from earlier phases and is
not caused by Phase 7.

---

## 4. Resource limits

| Limit | Value |
| --- | ---: |
| Office upload | 50 MB |
| Office render timeout | 120 s |
| Office concurrency | 2 |
| Office archive entries | 50,000 |
| Office uncompressed total | 500 MB |
| Office compression ratio | 200:1 |
| Image size | 25 MB |
| Image batch | 20 files / 150 MB |
| Image dimensions | 6,000 px side / 40 MP |
| OCR/Extract pages | 300 (extract) |
| CSV | 5 MB / 20,000 rows / 100 cols / 200 pages |
| PDF/Office output token | Single use, TTL |

---

## 5. Not measured

- 50 MB DOCX/XLSX/PPTX stress cases.
- Documents with thousands of embedded images.
- Browser heap/GPU profiling on 20-image batches.
- Real iOS/Android hardware.
- Large spreadsheets with 5,000 rows at 80 columns.
- ReportLab output under concurrent local-service load.

The measured fixtures are intentionally small and synthetic; no performance
claim is made beyond the values above.
