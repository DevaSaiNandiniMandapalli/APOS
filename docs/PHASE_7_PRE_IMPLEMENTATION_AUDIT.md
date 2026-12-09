# APOS Phase 7 Pre-Implementation Audit

**Date:** 22 November 2026
**Phase:** 7 — Image, Document, Spreadsheet and Presentation Studios
**Status:** Investigation complete. Implementation authorized by the Phase 7 brief.
**Backup:** `backups/2026-11-22_phase7-preflight/` (347 files, source/docs/scripts
excluding node_modules, .venv, dist and caches).

---

## 1. Baseline before changes

| Check | Result |
| --- | --- |
| Registered tools | **43** |
| Registered studios | **15** |
| Available | **25** |
| Conditional | **1** — Office to PDF |
| Planned | **17** |
| API/pytest | **30/30 passed** |
| Unit tests | **57/57 passed** |
| Phase 6 browser evidence | **121/121 passed** |
| Latest production build | Pass (Phase 6) |

No working Phase 3–6 tool was replaced or removed during this audit.

---

## 2. Existing architecture relevant to Phase 7

### Frontend

- `apps/apos-web/src/lib/tools.ts` — 43-tool registry.
- `apps/apos-web/src/lib/studios.ts` — 15 studios.
- `apps/apos-web/src/pages/ToolDetail.tsx` — lazy workspace routing.
- `apps/apos-web/src/features/conversion/` — conversion workspaces and
  server-client hooks.
- `apps/apos-web/src/core/conversion/` — browser converters, limits, errors.
- `apps/apos-web/src/core/pdf/` — PDF.js helpers and PDF inspectors.
- `apps/apos-web/src/components/conversion/` — shared dropzone, progress,
  error, summary, download and warning components.
- `apps/apos-web/src/core/workers/` — existing PDF Web Worker.
- There is no dedicated image-studio, document-studio, spreadsheet-studio or
  presentation-studio feature directory yet.

### Backend

- FastAPI application at `apps/apos-api/app/main.py`.
- `/api/convert/*` — bounded conversion service with:
  - file signature and extension validation;
  - isolated temp input/output directories;
  - semaphore, timeout, rate limit;
  - single-use download tokens;
  - output reopening where implemented.
- `/api/security/*` — Phase 6 security service.
- Existing Office/OpenDocument signature validation in
  `app/conversion/validation.py`.
- Existing `python-docx`, `openpyxl`, `python-pptx`, Pillow.
- `reportlab` was **not** installed and is proposed for Phase 7 PDF rendering.

### Existing tools that must be reused, not duplicated

- `markdown-to-pdf` already renders Markdown to PDF browser-locally.
- `images-to-pdf` already assembles images into PDFs.
- `office-to-pdf` is the LibreOffice adapter and remains **Conditional**.
- `pdf-to-word`, `pdf-to-excel`, `pdf-to-powerpoint` remain unchanged.
- `pdf-to-images` remains unchanged.
- No new studio or tool may be added.

---

## 3. Exact Phase 7 planned-tool inventory

Only eight registered tools are Planned in the four target studios.

| Studio | Tool | ID | Inputs | Output | Processing mode (proposed) |
| --- | --- | --- | --- | --- | --- |
| Image | Image Converter | `image-convert` | PNG, JPEG, WebP, GIF, BMP | PNG, JPEG, WebP | Browser-local |
| Image | Image Compressor | `image-compress` | PNG, JPEG, WebP, GIF, BMP | PNG, JPEG, WebP | Browser-local |
| Image | Image Resize | `image-resize` | PNG, JPEG, WebP, GIF, BMP | PNG, JPEG, WebP | Browser-local |
| Document | Word to PDF | `word-to-pdf` | DOCX | PDF | Local APOS service |
| Document | Extract Text | `extract-text` | PDF | TXT, MD | Browser-local |
| Spreadsheet | Excel to PDF | `excel-to-pdf` | XLSX | PDF | Local APOS service |
| Spreadsheet | CSV to PDF | `csv-to-pdf` | CSV, TSV | PDF | Browser-local |
| Presentation | PowerPoint to PDF | `powerpoint-to-pdf` | PPTX | PDF | Local APOS service |

The other Planned tools belong to AI, Automation, Utility and Developer
studios. They are **out of Phase 7 scope**.

---

## 4. Capabilities deliberately excluded

The brief lists potential office capabilities (creating DOCX/XLSX/PPTX,
editing workbooks, adding slides, charts, etc.). Those operations have **no
registered APOS tool** in the 43-tool directory, so Phase 7 will not invent new
tools or routes for them.

The existing registry entries are conversion tools. Phase 7 will implement
real conversion/renderers, not a general Office editor.

Office-to-PDF remains **Conditional**. LibreOffice is still absent. The new
Word/Excel/PowerPoint tools use original APOS content renderers, not
LibreOffice, and will disclose that they are not layout-identical clones.

---

## 5. Format decisions and unsupported formats

| Tool | Claimed now | Implementable now | Phase 7 registry decision |
| --- | --- | --- | --- |
| Image Converter | PNG/JPEG/WebP/TIFF/BMP/GIF → PNG/JPEG/WebP/TIFF | PNG/JPEG/WebP/GIF/BMP → PNG/JPEG/WebP | Remove TIFF; disclose first-frame GIF |
| Image Compressor | PNG/JPEG/WebP | Same | Keep |
| Image Resize | PNG/JPEG/WebP/TIFF | PNG/JPEG/WebP/GIF/BMP | Remove TIFF; add GIF/BMP input |
| Word to PDF | DOC/DOCX/ODT/RTF | DOCX | DOCX only; remove DOC/ODT/RTF |
| Extract Text | PDF | PDF | Keep |
| Excel to PDF | XLS/XLSX/ODS/CSV | XLSX | XLSX only; CSV has its own tool |
| CSV to PDF | CSV/TSV | CSV/TSV | Keep |
| PowerPoint to PDF | PPT/PPTX/ODP | PPTX | PPTX only; remove PPT/ODP |

No TIFF decoder, legacy `.doc`/`.xls`/`.ppt` reader, ODF renderer or RTF engine
is added. A renamed file is rejected by signature validation.

---

## 6. Proposed engines and licenses

| Engine | Version | License | Purpose |
| --- | --- | --- | --- |
| Canvas + `createImageBitmap` | Browser built-in | Browser platform | Decode, orient, scale, re-encode images |
| PDF.js | 6.5.438 (existing) | Apache-2.0 | PDF text extraction |
| pdf-lib | 1.17.1 (existing) | MIT | CSV table PDF |
| fflate | 0.8.3 (existing) | MIT | Optional image batch ZIP |
| python-docx | 1.2.0 (existing) | MIT | DOCX parsing |
| openpyxl | 3.1.5 (existing) | MIT | XLSX parsing |
| python-pptx | 1.0.2 (existing) | MIT | PPTX parsing |
| Pillow | 13.0.0 (existing) | MIT-CMU | Image handling inside office renderers |
| pypdf | 7.1.1 (existing) | BSD-3-Clause | Output PDF validation |
| ReportLab | 5.1.0 (proposed, installed for Phase 7) | BSD-3-Clause | PDF layout/render |
| charset-normalizer | 3.5.2 (existing transitive) | MIT | ReportLab text handling |

ReportLab has no AGPL/GPL requirement. PyMuPDF, MuPDF, Ghostscript, Poppler,
LibreOffice and cloud conversion APIs remain outside the default build.

---

## 7. Planned implementation structure

```text
apps/apos-web/src/core/image/
  image-types.ts
  image-engine.ts
apps/apos-web/src/features/image-studio/
  ImageStudioWorkspace.tsx
  ImageTool.tsx / ImageConvertTool.tsx etc.
  ids.ts

apps/apos-web/src/core/document/
  extract-text.ts
apps/apos-web/src/features/document-studio/
  DocumentWorkspace.tsx
  WordToPdfTool.tsx
  ExtractTextTool.tsx
  ids.ts

apps/apos-web/src/core/spreadsheet/
  csv-parser.ts
  csv-to-pdf.ts
apps/apos-web/src/features/spreadsheet-studio/
  SpreadsheetWorkspace.tsx
  ExcelToPdfTool.tsx
  CsvToPdfTool.tsx
  ids.ts

apps/apos-web/src/features/presentation-studio/
  PresentationWorkspace.tsx
  PowerPointToPdfTool.tsx
  ids.ts

apps/apos-web/src/core/office/
  office-client.ts
  office-types.ts

apps/apos-api/app/conversion/
  pdf_render_common.py
  word_to_pdf.py
  excel_to_pdf.py
  powerpoint_to_pdf.py
  router.py (new endpoints, shared security plumbing)
```

---

## 8. Security requirements for new local-service tools

- `.docx`, `.xlsx`, `.pptx` only, with OOXML ZIP manifest validation.
- 50 MB upload limit and 120-second timeout, using the existing conversion
  service controls.
- No macros executed. `.docm`, `.xlsm`, `.pptm` are not accepted by these tools.
- No external relationships fetched from OOXML packages.
- Embedded images are read from the package only; remote images are not fetched.
- Output PDF is written to an isolated temp directory and validated with pypdf.
- Single-use token download; temp files cleaned after download/TTL.
- No document text in logs.
- No shell execution.

---

## 9. Testing requirements

- API: DOCX/XLSX/PPTX valid/invalid, output reopen, content assertions, limits.
- Browser image: PNG/JPEG/WebP/GIF/BMP inputs, invalid signatures, transparency,
  EXIF orientation, dimensions, compression size, oversize rejection, batch ZIP.
- Extract Text: PDF text, page order, TXT/MD output, encrypted rejection.
- CSV: quoting, delimiters, header repetition, invalid rows, oversized input.
- Responsive: 8 tools × 9 viewports.
- Themes: 8 tools × light/dark.
- Regression: Phase 3–6 suites, API, unit, typecheck, build.
- Security: no external requests, path traversal attempts, temp cleanup,
  wrong extensions, malformed OOXML.

---

## 10. Acceptance position

A tool will move to **Available** only after real output generation, independent
reopening, content verification, invalid-input rejection, responsive/theme
checks and regression tests. If any proposed engine or capability proves unsafe
or incomplete, the affected tool stays Planned or Conditional and the blocker is
reported.

No Phase 8 work is authorized by this phase.
