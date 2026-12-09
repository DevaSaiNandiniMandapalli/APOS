# APOS Phase 9 — Tool-by-Tool QA Report

**Date:** 22–23 November 2026  
**Scope:** 43 registered tools across 15 studios; 40 Available, 1 Conditional, 2 Planned.  
**Result:** 40/40 Available tools passed their functional checks; 1 Conditional tool was assessed and remains Conditional; 2 Planned tools are blocked and documented.

---

## 1. Method

Every Available and Conditional tool was checked for:

- correct registry ID, name, studio assignment and route;
- correct availability badge and honest limitation disclosure;
- actual UI integration and file input;
- file-signature validation and unsupported-format handling;
- real processing through the advertised engine;
- output generation, download and independent reopening;
- source-file integrity before/after processing;
- error handling, limits and cancellation where supported;
- browser-local versus local-service mode;
- external network requests;
- responsive layout and accessibility.

A successful HTTP response was not treated as proof of processing. Outputs were
reopened and inspected independently with `pypdf`, `python-docx`, `openpyxl`,
`python-pptx`, image parsers, JSON parsing and ZIP inspection as appropriate.

Evidence suites:

| Suite | Current result |
| --- | --- |
| `npm run test:tools` | 138/138 |
| `npm run test:conversion` | 175/175 |
| `npm run test:editor` | 152/152 |
| `npm run test:phase6` | 121/121 |
| `npm run test:phase7` | 139/139 |
| `npm run test:phase8` | 123/123 |
| Phase 9 route audit | 58/58 |
| Phase 9 responsive/accessibility | 708/708 layout, 177/177 theme, 118/118 contrast |
| Phase 9 network audit | 41/41 routes, 8/8 operations, 0 external requests |
| Phase 9 performance/stress | 9/9 scenarios |

---

## 2. Result summary

| Category | Count |
| --- | ---: |
| Registered tools | 43 |
| Audited Available tools | 40 |
| Available tools passing | 40 |
| Available tools failing | 0 |
| Conditional tools assessed | 1 |
| Conditional tools remaining Conditional | 1 |
| Planned tools with documented blockers | 2 |
| Tools with documented product limitations (not failures) | 7 |

The seven Available tools with documented limitations are PDF to Word, PDF to
Excel, PDF to PowerPoint, OCR PDF, PDF to JSON, PDF Inspector and PDF to Images
(page/DPI caps are shared conversion limits). Office to PDF is Conditional and
is counted separately, not as a passing Available tool.

---

## 3. Complete 43-tool matrix

| # | Tool | ID | Studio | Status | Functional evidence | Result |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | Merge PDF | `merge-pdf` | PDF Essentials | Available | 5-page output; source hashes unchanged; 20-PDF UI limit | **Pass** |
| 2 | Split PDF | `split-pdf` | PDF Essentials | Available | 2 ZIP entries with page counts 2 and 1; ranges validated | **Pass** |
| 3 | Compress PDF | `compress-pdf` | PDF Essentials | Planned | No APOS implementation; design review only | **Planned / blocked** |
| 4 | Rotate PDF | `rotate-pdf` | PDF Essentials | Available | Page rotations 90/0/0 verified in reopened output | **Pass** |
| 5 | Extract Pages | `extract-pages` | PDF Essentials | Available | Selected pages 3 then 1; output sizes match sources | **Pass** |
| 6 | PDF to Word | `pdf-to-word` | PDF Conversion | Available | Reopened DOCX: 15 paragraphs, 2 tables, 1 image; editable, not page screenshots | **Pass with limitations** |
| 7 | PDF to Excel | `pdf-to-excel` | PDF Conversion | Available | Reopened XLSX: 3 sheets, typed cells, currency/percent formats; no-tables case returns 422 | **Pass with limitations** |
| 8 | PDF to PowerPoint | `pdf-to-powerpoint` | PDF Conversion | Available | Reopened PPTX: 3 slides, 12 text shapes, 1 picture; editable objects | **Pass with limitations** |
| 9 | PDF to Images | `pdf-to-images` | PDF Conversion | Available | PNG/JPEG plus ZIP; dimensions checked; 100-page/50 MP caps | **Pass with limitations** |
| 10 | Images to PDF | `images-to-pdf` | PDF Conversion | Available | 3 pages from PNG/JPEG/WebP; image count and dimensions checked | **Pass** |
| 11 | Office to PDF | `office-to-pdf` | PDF Conversion | Conditional | Correct missing-LibreOffice state; convert control disabled; no fake output | **Conditional** |
| 12 | Edit PDF Text | `edit-pdf-text` | PDF Editor | Available | Overlay drag/resize/delete/undo/redo; exported text found; source unchanged | **Pass** |
| 13 | Watermark PDF | `watermark-pdf` | PDF Editor | Available | Text watermark on all pages; image watermark on first page | **Pass** |
| 14 | Add Page Numbers | `page-numbers` | PDF Editor | Available | Start offset, rotation, custom format and skip-cover checked | **Pass** |
| 15 | Reorder Pages | `reorder-pages` | PDF Organizer & Layout | Available | Reorder, duplicate, delete, undo/redo; output order and rotation checked | **Pass** |
| 16 | N-up Layout | `nup-layout` | PDF Organizer & Layout | Available | 4-up and 16-up; partial final sheet; sheet sizes checked | **Pass** |
| 17 | Crop PDF | `crop-pdf` | PDF Organizer & Layout | Available | CropBox/MediaBox preserved on rotated pages; source unchanged | **Pass** |
| 18 | Protect PDF | `protect-pdf` | PDF Security & Signature | Available | AES-256 V=5/R=6 AESV3; blank/wrong passwords rejected; fields cleared | **Pass** |
| 19 | Unlock PDF | `unlock-pdf` | PDF Security & Signature | Available | Encryption removed; 3 pages; text preserved; no external requests | **Pass** |
| 20 | Sign PDF | `sign-pdf` | PDF Security & Signature | Available | Cryptographic signature intact; self-signed trust reported honestly | **Pass** |
| 21 | Repair PDF | `repair-pdf` | PDF Repair & Optimization | Available | Damaged xref repaired; 3 pages reopen; no external requests | **Pass** |
| 22 | Optimize PDF | `optimize-pdf` | PDF Repair & Optimization | Available | 3 pages preserved; measured bytes and reduction reported | **Pass** |
| 23 | Flatten PDF | `flatten-pdf` | PDF Repair & Optimization | Available | AcroForm fields removed; visible field text preserved | **Pass** |
| 24 | Image Converter | `image-convert` | Image Studio | Available | PNG alpha preserved; GIF/BMP accepted; batch ZIP valid; renamed input rejected | **Pass** |
| 25 | Image Compressor | `image-compress` | Image Studio | Available | JPEG 450×300 at 20,007 bytes from a 1,272,237-byte source | **Pass** |
| 26 | Image Resize | `image-resize` | Image Studio | Available | EXIF orientation applied; percentage mode; WebP output | **Pass** |
| 27 | OCR PDF | `ocr-pdf` | OCR & Scanning Studio | Available | 1-page, 2-page and 25-page searchable PDFs; extracted text verified | **Pass with limitations** |
| 28 | Word to PDF | `word-to-pdf` | Document Studio | Available | Headings, paragraphs, tables and appendix rendered; local API only | **Pass** |
| 29 | Markdown to PDF | `markdown-to-pdf` | Document Studio | Available | Text, tables, code and footer; raw HTML/script not executed | **Pass** |
| 30 | Extract Text | `extract-text` | Document Studio | Available | 988 characters and page markers; encrypted PDF rejected | **Pass** |
| 31 | Excel to PDF | `excel-to-pdf` | Spreadsheet Studio | Available | Two sheets and formula text; 1,001-row stress produced 41 pages | **Pass** |
| 32 | CSV to PDF | `csv-to-pdf` | Spreadsheet Studio | Available | Quoted fields/newlines; repeated header across 7 pages | **Pass** |
| 33 | PowerPoint to PDF | `powerpoint-to-pdf` | Presentation Studio | Available | Slide order/content and aspect ratio; 20-slide stress passed | **Pass** |
| 34 | Summarize Document | `summarize-document` | AI Studio | Available | TXT/PDF/DOCX summaries with source sentences; browser-local | **Pass** |
| 35 | Translate Document | `translate-document` | AI Studio | Planned | No model, provider, consent flow or approved credentials | **Planned / blocked** |
| 36 | Batch Convert | `batch-convert` | Automation Studio | Available | Failure isolation, retry, ZIP; 20-file stress produced 20 PDFs | **Pass** |
| 37 | Workflow Builder | `workflow-builder` | Automation Studio | Available | Ordered rotate/watermark/page-number PDF pipeline; fixed allowlist | **Pass** |
| 38 | PDF Metadata | `pdf-metadata` | Utility Studio | Available | Title, author, page count and dates visible; no external requests | **Pass** |
| 39 | Verify & Compare | `verify-compare` | Utility Studio | Available | Changed-pixel report; 100-page stress produced a 101-page report | **Pass with limitations** |
| 40 | Page Counter | `page-counter` | Utility Studio | Available | 5 pages across two files; encrypted PDF not assigned a fabricated count | **Pass** |
| 41 | PDF to JSON | `pdf-to-json` | Developer Studio | Available | Schema v1; 36 positioned items; 300-page stress produced 300 page objects | **Pass with limitations** |
| 42 | PDF Inspector | `pdf-inspector` | Developer Studio | Available | Forms/structure inspected without text; 300-page cap enforced with `page-limit` | **Pass with limitations** |
| 43 | API Playground | `api-playground` | Developer Studio | Available | Allowlisted GET; bounded JSON echo; invalid JSON rejected before send | **Pass** |

---

## 4. Tool-family findings

### PDF Essentials and conversion

- Merge, split, rotate and extract operate on real PDF structures with source
  integrity checks.
- PDF to Word produces a genuinely editable DOCX with reconstructed text,
  tables and images. It is a content reconstruction, not Word-identical layout.
- PDF to Excel produces real cells and types, but only when extractable tables
  exist. It correctly returns a clear no-tables error instead of an empty file.
- PDF to PowerPoint produces editable slide objects; positioning is approximate.
- PDF to Images and Images to PDF are browser-local. Page/DPI limits are
  enforced and output files are valid.
- Office to PDF remains Conditional. LibreOffice is absent, the adapter is
  disabled, and no online fallback is used.

### PDF editor, organizer and security

- The editor is overlay-based. It does not claim native text-object editing.
- Crop, N-up and reorder preserve page geometry and rotations in tested cases.
- Protect uses AES-256. Password values are not written to storage, URLs or
  logs; fields are cleared after processing.
- Unlock requires the correct password and does not fabricate a decryption.
- Sign PDF creates a real cryptographic signature. Self-signed certificates are
  reported as untrusted, not as trusted identities.
- Repair rebuilds cross-reference structure; it does not reconstruct missing
  content.
- Optimize is lossless structural optimization, not lossy image compression.
- Flatten removes AcroForm fields while preserving visible values.

### Images, OCR and office documents

- Image tools are browser-local and validate image signatures, dimensions and
  EXIF orientation.
- OCR is browser-local and uses bundled Tesseract assets. The 25-page maximum
  was exercised successfully; output is rasterized with an invisible text layer.
- Word, Excel, CSV and PowerPoint rendering use the APOS local service or
  browser libraries. Source files remain unchanged. Formatting fidelity is
  explicitly limited and disclosed.

### AI, automation, utility and developer tools

- Summarize Document is extractive and browser-local. It does not call a model,
  provider or external service.
- Batch Convert isolates failures, retries failed files, skips PDFs already in
  PDF form and produces a valid ZIP.
- Workflow Builder executes a fixed allowlist of PDF operations; no arbitrary
  shell, script or URL execution is exposed.
- Verify & Compare is a raster comparison. It reports changed pixels and page
  differences but does not claim semantic text diffing.
- PDF to JSON and PDF Inspector are bounded and do not return raw document text
  from the Inspector.
- API Playground is a fixed endpoint explorer, not an HTTP proxy. It cannot set
  arbitrary hosts, headers or credentials.

---

## 5. Documented limitations (not failures)

| Tool | Limitation |
| --- | --- |
| PDF to Word | Approximate layout reconstruction; complex layouts may shift. |
| PDF to Excel | Best on ruled/digitally generated tables; merged cells may not be exact. |
| PDF to PowerPoint | Approximate positioning; one slide size for the deck. |
| PDF to Images | 100 pages and 50 MP per run. |
| OCR PDF | 25 pages per run; output is rasterized with a new text layer. |
| PDF to JSON | 300 pages, 100,000 text items, 10 MB JSON output cap. |
| PDF Inspector | 300 pages, 500 fonts, 1,000 images; metadata values capped. |
| Office to PDF | Conditional; requires LibreOffice plus explicit enablement. |
| Compress PDF | Planned; no implementation in Phase 9. |
| Translate Document | Planned; no approved model/provider/consent flow. |

---

## 6. Conditional and planned tools

### Office to PDF — Conditional

Verified:

- `soffice` is not present on this machine.
- The adapter is disabled unless `APOS_ENABLE_LIBREOFFICE=1` is set.
- The UI reports the missing prerequisite and leaves the convert control
  disabled.
- No external conversion service is used as a fallback.
- LibreOffice licensing is MPL-2.0/LGPL-3.0 and requires review before
  enablement.
- The tool cannot be marked Available without real DOCX/XLSX/PPTX conversion
  tests.

Remaining work before promotion is recorded in the Phase 10 checklist.

### Compress PDF — Planned

- No APOS page implementation exists beyond the planned specification.
- The existing design references pdfcpu lossless optimization, pdf-lib re-save
  and AGPL/GPL engines. The safe APOS path must avoid AGPL/GPL and must not
  mislabel lossless structural cleanup as lossy image compression.
- No implementation was added in Phase 9.

### Translate Document — Planned

- No local model is bundled.
- No external provider, credentials, consent flow, retention policy or licence
  review exists.
- No fake translation was generated.
- The tool remains Planned until a genuine and privacy-reviewed implementation
  is approved.

---

## 7. Conclusion

All 40 Available tools were exercised against real files and independently
validated outputs. No Available tool is a fake button or an unimplemented page.
One Conditional tool is honestly blocked by a missing system dependency. Two
Planned tools remain blocked for documented reasons. The registry remains
exactly 43 tools across 15 studios.
