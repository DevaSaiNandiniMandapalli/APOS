# APOS Phase 7 Security Report

**Date:** 22 November 2026
**Scope:** Image Studio, Document Studio, Spreadsheet Studio, Presentation
Studio.
**Tools:** eight Phase 7 tools.

---

## 1. Processing boundaries

| Tools | Boundary |
| --- | --- |
| Image Converter, Image Compressor, Image Resize, Extract Text, CSV to PDF | Browser-local |
| Word to PDF, Excel to PDF, PowerPoint to PDF | Local APOS service on loopback |

The local-service UI displays a **Local APOS service** badge and explains that
the file goes only to APOS on the same computer. Browser-local tools display
**Browser-local** and make no document upload.

No external conversion, image or OCR API is used.

---

## 2. File validation

### Images

- PNG, JPEG, WebP, GIF and BMP detected from binary signatures.
- Extension must match the detected format.
- 25 MB per image, 6,000 px per side, 40 MP decoded.
- 20 images / 150 MB per batch.
- Canvas decode failure produces a clear invalid-image error.
- EXIF orientation applied with `createImageBitmap({ imageOrientation:
  "from-image" })`.

### PDFs (Extract Text)

- `.pdf` extension plus `%PDF-` signature check.
- 50 MB and 300 pages.
- Encrypted PDFs return an unlock-first error; no text is fabricated.
- Source is read by PDF.js in the browser only.

### OOXML (DOCX/XLSX/PPTX)

- `.docx`, `.xlsx`, `.pptx` only.
- ZIP container + `[Content_Types].xml` + expected `word/`, `xl/` or `ppt/`
  prefix.
- Legacy `.doc/.xls/.ppt`, macro formats and ODF are rejected.
- OOXML archive limits:
  - 50,000 entries;
  - 500 MB uncompressed;
  - 200:1 compression ratio with a 16 MB floor.
- No external relationships are fetched.
- No macros or embedded objects are executed.

### CSV

- `.csv`/`.tsv` only; 5 MB, 20,000 rows, 100 columns, 200 pages.
- Unclosed quotes rejected.
- Formula-like values are rendered literally and never evaluated.
- No server upload.

---

## 3. Local-service controls

Existing Phase 4 conversion infrastructure is reused:

- Loopback-only service.
- Explicit CORS origins; no wildcard.
- Request-size middleware.
- Streaming upload limit.
- Semaphore concurrency cap.
- 120-second timeout.
- Rate limiting.
- Isolated temporary input/output directories.
- Safe filenames and output stems.
- Single-use token download.
- TTL cleanup.
- No shell execution.
- No arbitrary filesystem paths.
- No document text in logs.
- Output PDFs reopened with pypdf before job creation.

Word/Excel/PPTX endpoints are added to `/api/convert/*` using the same
`_execute` path, so they inherit the existing controls.

---

## 4. Renderer hardening

- ReportLab paragraph text from DOCX/XLSX is escaped before markup parsing.
- Word table cells and Excel worksheet titles/values are escaped.
- Embedded images are read from package bytes, not external URLs.
- Pillow `MAX_IMAGE_PIXELS` is capped at 40 MP.
- Excel formulas are displayed, never executed.
- Charts/pivots/notes/unsupported shapes produce warnings rather than fake
  content.
- Output validation requires correct page count and, for Word/Excel, non-empty
  extractable text.
- PowerPoint page count must equal slide count.

---

## 5. Verification evidence

API/pytest (37 total; Phase 7 portion 7 tests):

- Valid DOCX/XLSX/PPTX converted and reopened.
- Wrong extension rejected (`unsupported-format`).
- Malformed ZIP rejected (`invalid-signature`).
- XLSX uploaded as PPTX rejected (`invalid-signature`).
- PPTX uploaded as DOCX rejected (`invalid-signature`).
- Legacy/macro/ODF extensions rejected.
- Path-traversal filename neutralized; output contains no separator.
- Capabilities report Phase 7 renderers available and Office to PDF
  Conditional.

Browser E2E (139/139):

- Renamed PNG (`wrong.jpg`) rejected.
- Oversized 7000×20 image rejected.
- Source SHA-256 unchanged for image, DOCX, XLSX, PPTX, CSV, PDF.
- No external request for any of the eight tools.
- Browser-local tools made no `/api/convert` or `/api/security` request.
- Local-service tools used the expected endpoint only.
- No console errors on successful operations.
- Theme and responsive checks pass.

---

## 6. Residual risks

- OOXML parsers (`python-docx`, `openpyxl`, `python-pptx`) are third-party code
  processing untrusted packages. Archive limits reduce, but do not eliminate,
  parser resource risks.
- No antivirus or malware scanning is performed.
- PDF text extraction uses PDF.js; malicious PDFs rely on PDF.js sandboxing and
  browser isolation.
- ReportLab output can be large for very large office files; timeout and file
  limits apply.
- Word/Excel/PPT renderers are content renderers, not full fidelity or security
  validators for the source format.
- Temporary files are application-deleted; this is not forensic erasure from
  OS caches, backups or swap.
- No production HTTPS/CSP/HSTS is configured in this development phase.
- Formula-like CSV/Excel content is never executed, but downstream users should
  still treat untrusted spreadsheets carefully.
- No real mobile hardware or 50 MB office stress test was performed.
