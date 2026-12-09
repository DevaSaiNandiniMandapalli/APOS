# APOS Phase 4 Implementation Report

**Date:** 22 November 2026
**Phase:** 4 — PDF Conversion Studio
**Status:** Phase 4 complete. Six conversion tools are Available; Office to PDF is Conditional.

---

## 1. Objective

Implement real PDF conversion capabilities in APOS without fake output, hidden
uploads, external conversion APIs, PyMuPDF/MuPDF, Ghostscript, Poppler, pdf2docx
or AGPL/GPL components.

Scope:

1. PDF to Word.
2. PDF to Excel.
3. PDF to PowerPoint.
4. PDF to Images.
5. Images to PDF.
6. Office to PDF (conditional).
7. Markdown to PDF.

The existing 15 studios, 43-tool directory, six Phase 3 tools, routes, branding,
themes and responsive layout were preserved.

---

## 2. Safe backup

A preflight backup was created before any Phase 4 source modification:

```text
backups/2026-11-22_phase4-preflight/
```

The backup excludes `node_modules`, Python `.venv`, `dist` and TypeScript build
caches, but includes application source, scripts and documentation.

---

## 3. Final tool availability

| Tool | ID | Mode | Status | Real output |
| --- | --- | --- | --- | --- |
| PDF to Word | `pdf-to-word` | Local APOS service | **Available** | Editable DOCX |
| PDF to Excel | `pdf-to-excel` | Local APOS service | **Available** | Editable XLSX |
| PDF to PowerPoint | `pdf-to-powerpoint` | Local APOS service | **Available** | Editable PPTX |
| PDF to Images | `pdf-to-images` | Browser-local | **Available** | PNG/JPEG + ZIP |
| Images to PDF | `images-to-pdf` | Browser-local | **Available** | PDF |
| Office to PDF | `office-to-pdf` | Local APOS service | **Conditional** | Blocked: LibreOffice absent |
| Markdown to PDF | `markdown-to-pdf` | Browser-local | **Available** | PDF |

Directory totals remain **43 tools**:

- **12 Available** (6 Phase 3 + 6 Phase 4).
- **1 Conditional** (Office to PDF).
- **30 Planned**.
- **15 studios** unchanged.

Office to PDF is not counted as Available. It is not possible to convert
DOCX/XLSX/PPTX because LibreOffice is not installed and the adapter is
deliberately disabled.

---

## 4. Processing modes

### Browser-local

- PDF to Images: PDF.js parses in its own worker; canvas renders in the tab.
- Images to PDF: browser decodes PNG/JPEG/WebP; pdf-lib writes the PDF.
- Markdown to PDF: markdown-it parses; pdfmake renders with bundled Roboto/Courier
  fonts. No external resources are fetched.

Browser-local tools never send document bytes to `/api/convert`.

### Local APOS service

- PDF to Word/Excel/PowerPoint: the browser uploads to the FastAPI service on
  `127.0.0.1:8000` after an explicit disclosure checkbox.
- Office to PDF: same architecture, but disabled until LibreOffice is approved.
- The service writes to isolated temporary directories, returns a one-time
  download token and deletes output after download or TTL expiry.

The UI labels these tools **Local APOS service**, not browser-local.

---

## 5. Architecture

```text
Browser
├── Conversion shell / dropzone / options / progress / warnings / summary / download
├── Browser engines
│   ├── PDF.js → canvas → PNG/JPEG → fflate ZIP
│   ├── Canvas → pdf-lib (PNG/JPEG/WebP)
│   └── markdown-it → pdfmake → PDF
└── Local-service client (XHR upload progress, cancel, JSON contract)
        │
        ▼
FastAPI local service
├── validation (extension, PDF header, Office ZIP/OLE, size, pages)
├── PDF → DOCX  (pypdf + pdfplumber + python-docx)
├── PDF → XLSX  (pdfplumber + openpyxl)
├── PDF → PPTX  (pdfplumber + python-pptx + Pillow)
├── Office → PDF (LibreOffice adapter, disabled)
├── temp job directories + one-time tokens + TTL cleanup
└── no database, no Redis, no document persistence
```

The local service is a modular monolith. There is no job database, Redis, cloud
storage or external conversion API.

---

## 6. Source locations

### Frontend

| Area | Location |
| --- | --- |
| Conversion contracts, registry, limits, errors | `apps/apos-web/src/core/conversion/` |
| Server client and hooks | `apps/apos-web/src/core/conversion/server-client.ts`, `useConversion.ts` |
| PDF to Images engine | `apps/apos-web/src/core/conversion/pdf-to-images.ts` |
| Images to PDF engine | `apps/apos-web/src/core/conversion/images-to-pdf.ts` |
| Markdown document builder | `apps/apos-web/src/core/conversion/markdown-document.ts` |
| Markdown PDF renderer | `apps/apos-web/src/core/conversion/markdown-to-pdf.ts` |
| Shared conversion UI | `apps/apos-web/src/components/conversion/` |
| Seven tool workspaces | `apps/apos-web/src/features/conversion/` |
| Route integration | `apps/apos-web/src/pages/ToolDetail.tsx` |
| Tool registry | `apps/apos-web/src/lib/tools.ts` |
| Shared PDF.js worker config | `apps/apos-web/src/core/pdf/pdfjs.ts` |

### Local service

| Area | Location |
| --- | --- |
| Conversion package | `apps/apos-api/app/conversion/` |
| Endpoints, upload limits, rate limit, job download | `apps/apos-api/app/conversion/router.py` |
| PDF parsing helpers | `apps/apos-api/app/conversion/pdf_common.py` |
| DOCX / XLSX / PPTX converters | `pdf_to_word.py`, `pdf_to_excel.py`, `pdf_to_powerpoint.py` |
| Conditional Office adapter | `apps/apos-api/app/conversion/office_to_pdf.py` |
| Temporary job store | `apps/apos-api/app/conversion/jobs.py` |
| Signature and filename validation | `apps/apos-api/app/conversion/validation.py` |

### Tests

| Suite | Location |
| --- | --- |
| Frontend unit tests | `apps/apos-web/src/core/**/*.test.ts` |
| Local service pytest | `apps/apos-api/tests/` |
| Phase 4 E2E | `scripts/verification/phase4-tools-check.mjs` |
| Phase 4 security | `scripts/verification/phase4-security-check.mjs` |
| Output inspector | `scripts/verification/phase4-inspect.py` |
| Fixture generator | `scripts/verification/create-phase4-fixtures.mjs` |

---

## 7. Dependencies added

### Frontend

| Package | Version | Licence | Use |
| --- | --- | --- | --- |
| markdown-it | 15.0.3 | MIT | Markdown parsing |
| pdfmake | 0.3.15 | MIT | PDF rendering |
| react-markdown | 10.1.0 | MIT | Live preview |
| remark-gfm | 4.0.1 | MIT | GFM tables/task lists |
| @types/markdown-it | 14.x | MIT | Types (dev) |
| @types/pdfmake | 0.3.3 | MIT | Types (dev) |

Existing Phase 3 packages remain: pdf-lib 1.17.1 (MIT), PDF.js 6.5.438
(Apache-2.0), fflate 0.8.3 (MIT), Vitest 5.1.1 (MIT).

### Local service

| Package | Version | Licence | Use |
| --- | --- | --- | --- |
| pypdf | 7.1.1 | BSD-3-Clause | PDF pages, images, validation |
| pdfplumber | 0.11.11 | MIT | Text, positions, tables |
| python-docx | 1.2.0 | MIT | DOCX generation |
| openpyxl | 3.1.5 | MIT | XLSX generation |
| python-pptx | 1.0.2 | MIT | PPTX generation |
| Pillow | 13.0.0 | MIT-CMU | Embedded image decoding/normalization |
| python-multipart | 0.0.34 | Apache-2.0 | Multipart upload parsing |

Transitive dependencies and licence findings are in
`docs/CONVERSION_LICENSE_AUDIT.md`.

`npm audit --omit=dev`: **0 vulnerabilities**.

---

## 8. Shared conversion UI

Created reusable components:

- `ConversionDropzone`
- `ConversionFileList`
- `ConversionPreview`
- `ConversionOptions` (`OptionField`, `SegmentedOptions`, `ToggleOption`)
- `ConversionProgress`
- `ConversionWarnings`
- `ConversionSummary`
- `ConversionDownload`
- `ConversionError`
- `ConversionPrivacyDisclosure`

`ToolShell` was extended with explicit `status`, `mode` and `limits` props so a
tool cannot be labelled browser-local when it uses the local service.

All seven tools share the APOS white/black/red identity, light/dark themes and
single-column mobile layouts.

---

## 9. Output validation

Every converter reopens its output before returning it:

| Output | Validation |
| --- | --- |
| DOCX | `python-docx` reopen; paragraph/table/image counts |
| XLSX | `openpyxl` reopen; sheet count and summary presence |
| PPTX | `python-pptx` reopen; slide count, text shapes, pictures |
| PDF (Office) | `pypdf` reopen; page count |
| PDF (browser images) | pdf-lib reopen; page count equal to image count |
| PDF (Markdown) | pdf-lib reopen; page count ≥ 1 |
| Images/ZIP | Playwright download; ZIP unpack; PNG/JPEG headers and dimensions |

The E2E suite independently reopens downloaded files with `phase4-inspect.py`.

---

## 10. Test results

| Suite | Result |
| --- | --- |
| `npm run test:unit` | **36/36 passed** |
| `npm run test:api` | **18/18 passed** |
| `npm run test:conversion` | **175/175 passed** |
| `npm run test:conversion:security` | **13/13 passed** |
| `npm run test:tools` (Phase 3) | **138/138 passed** |
| `npm run test:security` (Phase 3) | **3/3 passed** |
| `npm run verify:browser` | **84/84 APOS + 7/7 Parchment** |
| `npm run verify` | **139/140 passed, 0 failed, 1 N/A** |
| `npm run typecheck` | Pass |
| `npm run build` | Pass |

Full details: `docs/CONVERSION_TEST_REPORT.md`.

---

## 11. Production build

After lazy-loading each conversion tool:

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial app JS | 413.71 kB | 119.59 kB |
| Markdown tool chunk (pdfmake) | 2,012.94 kB | 885.01 kB |
| PDF selection/pdf-lib chunk | 508.43 kB | 152.86 kB |
| PDF to Images chunk | 22.99 kB | 10.01 kB |
| Images to PDF chunk | 15.65 kB | 5.96 kB |
| PDF.js worker | 1,271.92 kB | — |
| APOS PDF worker | 449.46 kB | — |
| CSS | 38.57 kB | 8.02 kB |

The large pdfmake and pdf-lib chunks are lazy and load only when the relevant
tool is opened. The initial application bundle remains ~414 kB.

---

## 12. Known limitations and blockers

- **Office to PDF is Conditional.** LibreOffice is not installed. No DOCX/XLSX/
  PPTX conversion is claimed or enabled. See `docs/OFFICE_TO_PDF_ENGINE.md` for
  the exact activation requirement.
- PDF to Word/Excel/PowerPoint use a local service, not browser-local processing.
  The UI discloses this before upload.
- Scanned PDFs require OCR for editable Word/PowerPoint output. No OCR is
  included in Phase 4.
- PDF to Excel reports `no-tables` when no table is detected.
- Complex PDF layouts are reconstructed approximately. No converter claims
  pixel-perfect layout.
- Images to PDF does not decode TIFF or HEIC.
- Markdown to PDF does not load external images and may lack some emoji/CJK
  glyphs in bundled Roboto.
- Browser memory limits remain; large files are rejected rather than promising
  unlimited processing.
- Local service job registry is process-local; it assumes one Uvicorn worker
  (the documented development configuration).
- No real iOS/Android hardware testing. Headless Edge mobile viewports pass.
- No antivirus scanning of uploads; signature validation and bounded processing
  are the implemented controls.

These are documented limitations, not hidden failures.

---

## 13. How to run

```powershell
npm run dev:all:background
# APOS: http://127.0.0.1:5173
# API:  http://127.0.0.1:8000/api/docs
```

Tool URLs:

```text
http://127.0.0.1:5173/tools/pdf-to-word
http://127.0.0.1:5173/tools/pdf-to-excel
http://127.0.0.1:5173/tools/pdf-to-powerpoint
http://127.0.0.1:5173/tools/pdf-to-images
http://127.0.0.1:5173/tools/images-to-pdf
http://127.0.0.1:5173/tools/office-to-pdf
http://127.0.0.1:5173/tools/markdown-to-pdf
```

Tests:

```powershell
npm run test:unit
npm run test:api
npm run test:conversion
npm run test:conversion:security
npm run test:tools
npm run test:security
npm run typecheck
npm run build
npm run verify
npm run verify:browser
```

Phase 5 has not started.
