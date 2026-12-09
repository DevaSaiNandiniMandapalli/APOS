# Acquired tool comparison matrix

Generated from `apps/apos-web/src/lib/inventory.ts` on 2026-12-09.

**Status key**

- **Verified** - the operation was executed locally against generated fixtures and produced the expected output.
- **Runs, unverified** - the implementation is present and the app starts, but this operation was not exercised in Phase 1.
- **Needs binary** - the code path is present but a required native engine (LibreOffice, Ghostscript, Tesseract) is missing.
- **Blocked** - the operation cannot run in this environment at all (for example OffPDF needs a Rust/Tauri build).

Do not read an interface as proof of functionality. Only **Verified** has test evidence.

## Summary

| Project | Observed tools | Verified | Runs, unverified | Needs binary | Blocked |
| --- | ---: | ---: | ---: | ---: | ---: |
| OffPDF | 23 | 0 | 0 | 0 | 23 |
| S-PDF | 12 | 11 | 0 | 1 | 0 |
| PDF Master | 30 | 20 | 5 | 5 | 0 |
| Parchment | 16 | 4 | 12 | 0 | 0 |
| PDF Toolkit | 6 | 6 | 0 | 0 | 0 |
| **Total** | **87** | **41** | **17** | **6** | **23** |

## Matrix

| Project | Tool | Source | Engine | In → Out | Mode | Status | Note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OffPDF | Merge PDFs | `src/features/merge` | Rust (lopdf) | PDF → PDF | native | Blocked | Needs Rust build |
| OffPDF | Split PDF | `src/features/split` | Rust (lopdf) | PDF → PDF | native | Blocked | — |
| OffPDF | Organize pages | `src/features/reorder` | Rust (lopdf) | PDF → PDF | native | Blocked | — |
| OffPDF | Page numbers | `src/features/page-numbers` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Watermark | `src/features/watermark` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Crop pages | `src/features/crop` | Rust (lopdf) | PDF → PDF | native | Blocked | — |
| OffPDF | Stamp / Sign | `src/features/stamp` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Edit PDF | `src/features/edit-pdf` | Rust + PDF.js | PDF → PDF | native | Blocked | — |
| OffPDF | Poster / tile print | `src/features/poster` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | N-up / Booklet | `src/features/nup` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Compare | `src/features/compare` | Rust + PDF.js | PDF → PDF | native | Blocked | — |
| OffPDF | Compress | `src/features/compress` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Repair | `src/features/repair` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Protect | `src/features/protect` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Unlock | `src/features/unlock` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | OCR | `src/features/ocr` | Rust + OCR engine | PDF → PDF | native | Blocked | — |
| OffPDF | Images to PDF | `src/features/images` | Rust (image crate) | Images → PDF | native | Blocked | — |
| OffPDF | Office to PDF | `src/features/office` | Rust + LibreOffice | Office → PDF | native | Blocked | — |
| OffPDF | PDF to Office | `src/features/office` | Rust + LibreOffice | PDF → Office | native | Blocked | — |
| OffPDF | Text export | `src/features/text-export` | PDF.js | PDF → TXT | native | Blocked | — |
| OffPDF | Metadata | `src/features/metadata` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | PDF/A | `src/features/pdfa` | Rust | PDF → PDF | native | Blocked | — |
| OffPDF | Blank page | `src/features/blank` | Rust | — → PDF | native | Blocked | — |
| S-PDF | Organize / merge | `apps/api/src/routes/organize.ts` | pdf-lib | PDF → PDF | server | Verified | — |
| S-PDF | Split | `apps/api/src/routes/organize.ts` | pdf-lib | PDF → PDF | server | Verified | — |
| S-PDF | Watermark | `apps/api/src/routes/enhance.ts` | pdf-lib | PDF → PDF | server | Verified | — |
| S-PDF | Page numbers | `apps/api/src/routes/enhance.ts` | pdf-lib | PDF → PDF | server | Verified | — |
| S-PDF | Images to PDF | `apps/api/src/routes/utility.ts` | pdf-lib | Images → PDF | server | Verified | — |
| S-PDF | PDF info | `apps/api/src/routes/utility.ts` | pdf-lib | PDF → JSON | server | Verified | — |
| S-PDF | Read content | `apps/api/src/routes/edit.ts` | PDF.js | PDF → JSON | server | Verified | — |
| S-PDF | Edit | `apps/api/src/routes/edit.ts` | pdf-lib + fabric | PDF → PDF | server | Verified | — |
| S-PDF | PDF to Word | `services/converter/main.py` | pdf2docx + PyMuPDF | PDF → DOCX | server | Verified | Works locally; AGPL PyMuPDF. Research use only. |
| S-PDF | Word to PDF | `services/converter/main.py` | LibreOffice | DOCX → PDF | server | Needs binary | LibreOffice not installed; HTTP 503. |
| S-PDF | PDF to images | `services/converter/main.py` | PyMuPDF | PDF → PNG/ZIP | server | Verified | Works locally; AGPL PyMuPDF. |
| S-PDF | Compress | `services/converter/main.py` | PyMuPDF | PDF → PDF | server | Verified | Works locally; AGPL PyMuPDF. |
| PDF Master | Merge | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Split | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Remove pages | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Organize | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Compress | `app/ops.py` | Ghostscript | PDF → PDF | server | Needs binary | Ghostscript missing; HTTP 422. |
| PDF Master | Repair | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | OCR | `app/ops.py` | ocrmypdf + Tesseract | PDF → PDF | server | Needs binary | Tesseract/ocrmypdf missing. |
| PDF Master | Images to PDF | `app/ops.py` | img2pdf + Pillow | Images → PDF | server | Verified | — |
| PDF Master | Office to PDF | `app/ops.py` | LibreOffice | Office → PDF | server | Needs binary | LibreOffice missing. |
| PDF Master | HTML to PDF | `app/ops.py` | LibreOffice | HTML → PDF | server | Needs binary | LibreOffice missing; URL fetch also disabled by policy. |
| PDF Master | PDF to images | `app/ops.py` | PyMuPDF | PDF → JPG/ZIP | server | Verified | — |
| PDF Master | Extract images | `app/ops.py` | PyMuPDF | PDF → Images | server | Runs, unverified | Fixture has no embedded images; endpoint not exercised. |
| PDF Master | PDF to Word | `app/ops.py` | pdf2docx | PDF → DOCX | server | Verified | — |
| PDF Master | PDF to text | `app/ops.py` | PyMuPDF | PDF → TXT | server | Verified | — |
| PDF Master | PDF to PPTX | `app/ops.py` | python-pptx | PDF → PPTX | server | Verified | — |
| PDF Master | PDF to Excel | `app/ops.py` | pdfplumber + openpyxl | PDF → XLSX | server | Verified | — |
| PDF Master | PDF to Markdown | `app/ops.py` | pymupdf4llm | PDF → MD | server | Verified | — |
| PDF Master | PDF/A | `app/ops.py` | Ghostscript | PDF → PDF | server | Needs binary | Ghostscript missing. |
| PDF Master | Rotate | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Page numbers | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Watermark | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Crop | `app/ops.py` | PyMuPDF | PDF → PDF | server | Runs, unverified | Requires an interactive crop rectangle; not exercised. |
| PDF Master | Edit PDF | `app/ops.py` | PyMuPDF | PDF → PDF | server | Runs, unverified | Interactive editor; not exercised. |
| PDF Master | Metadata | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Protect | `app/ops.py` | pikepdf | PDF → PDF | server | Verified | — |
| PDF Master | Unlock | `app/ops.py` | pikepdf | PDF → PDF | server | Verified | — |
| PDF Master | Sign | `app/ops.py` | PyMuPDF | PDF → PDF | server | Runs, unverified | Requires a drawn/uploaded signature asset; not exercised. |
| PDF Master | Redact | `app/ops.py` | PyMuPDF | PDF → PDF | server | Runs, unverified | Requires interactive redaction selections; not exercised. |
| PDF Master | Compare | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| PDF Master | Flatten | `app/ops.py` | PyMuPDF | PDF → PDF | server | Verified | — |
| Parchment | Merge | `merge.html` | pdf-lib | PDF → PDF | browser | Verified | — |
| Parchment | Split / extract | `split.html` | pdf-lib | PDF → PDF | browser | Verified | — |
| Parchment | Rotate | `rotate.html` | pdf-lib | PDF → PDF | browser | Verified | — |
| Parchment | Protect | `protect.html` | custom RC4-128 (pdf-lib) | PDF → PDF | browser | Verified | Legacy RC4-128; cryptographically weak by current standards. |
| Parchment | Compress | `compress.html` | pdf-lib + PDF.js | PDF → PDF | browser | Runs, unverified | Medium/heavy modes rasterize pages; text and links are lost. |
| Parchment | Reorder | `reorder.html` | pdf-lib | PDF → PDF | browser | Runs, unverified | — |
| Parchment | Image to PDF | `image-to-pdf.html` | pdf-lib | Images → PDF | browser | Runs, unverified | — |
| Parchment | PDF to image | `pdf-to-image.html` | PDF.js + JSZip | PDF → PNG/JPEG | browser | Runs, unverified | — |
| Parchment | Watermark | `watermark.html` | pdf-lib | PDF → PDF | browser | Runs, unverified | — |
| Parchment | Page numbers | `page-numbers.html` | pdf-lib | PDF → PDF | browser | Runs, unverified | — |
| Parchment | Extract pages | `extract.html` | pdf-lib | PDF → PDF | browser | Runs, unverified | — |
| Parchment | Sign | `sign.html` | pdf-lib | PDF → PDF | browser | Runs, unverified | — |
| Parchment | Flatten | `flatten.html` | pdf-lib | PDF → PDF | browser | Runs, unverified | — |
| Parchment | PDF to text | `pdf-to-text.html` | PDF.js | PDF → TXT | browser | Runs, unverified | — |
| Parchment | Image overlay | `overlay.html` | pdf-lib + PDF.js | PDF + image → PDF | browser | Runs, unverified | — |
| Parchment | Unlock | `unlock.html` | PDF.js (rasterize) + pdf-lib | PDF → PDF | browser | Runs, unverified | Re-renders pages as images; text, links and forms are lost. |
| PDF Toolkit | Merge | `internal/engine/engine.go` | pdfcpu | PDF → PDF | native | Verified | — |
| PDF Toolkit | Split | `internal/engine/engine.go` | pdfcpu | PDF → PDF | native | Verified | — |
| PDF Toolkit | Reorder | `internal/engine/engine.go` | pdfcpu | PDF → PDF | native | Verified | — |
| PDF Toolkit | Rotate | `internal/engine/engine.go` | pdfcpu | PDF → PDF | native | Verified | — |
| PDF Toolkit | Compress | `internal/engine/engine.go` | pdfcpu | PDF → PDF | native | Verified | — |
| PDF Toolkit | Protect | `internal/engine/engine.go` | pdfcpu | PDF → PDF | native | Verified | — |

## Evidence

- API/engine results: [`docs/verification/pdf-smoke-results.json`](../../docs/verification/pdf-smoke-results.json)
- Parchment browser results: [`docs/verification/parchment-browser-results.json`](../../docs/verification/parchment-browser-results.json)
- Environment checks: [`docs/verification/verify-results.json`](../../docs/verification/verify-results.json)

Per-project inventories live in `docs/repository-inventory/`.
