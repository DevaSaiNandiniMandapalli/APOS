# APOS — Processing Engine Comparison

**Scope:** engines actually present in the five acquisitions plus permissive
alternatives suitable for APOS. No integration was performed.

## 1. Comparison

| Engine | Where it runs | Licence | Proven operations in this workspace | Strengths | Limits / risks | APOS verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **pdf-lib** | Browser / Node | MIT | Merge, split, extract, rotate, watermark, page numbers, images-to-PDF, metadata read/write, forms (untested), page copy | Small, no native binary, mobile-friendly, pure JS | No encryption/decryption; loads whole PDF into memory; not a renderer; complex layout editing is hard | **Primary browser engine** |
| **PDF.js** | Browser / Node (rendering) | Apache-2.0 | Rendering, thumbnails, text extraction, page previews, rasterization (Parchment, OffPDF UI) | Excellent rendering, text layer, workers, offline-capable | Large worker; memory-heavy at high DPI; not a PDF writer | **Primary browser renderer** |
| **pdfcpu** | Server / Go | Apache-2.0 | Merge, split, collect/reorder, rotate, optimize, AES-256 protect/unprotect | Pure Go, no native deps, fast, clean licence | No rendering/text extraction/Office; optimize is lossless only; API must be wrapped; no built-in auth/limits | **Primary server engine** |
| **qpdf** | Server / native CLI | Apache-2.0 | Merge, split, page selection, rotate (via JSON/overlay), encrypt/decrypt, repair/check, optimize | Very robust PDF structural tool; strong validation; CLI | Separate binary; limited high-level editing; JSON workflows complex; no rendering/text | **Secondary server engine / validator** |
| **PyMuPDF / MuPDF** | Server / native | **AGPL-3.0 or commercial** | Many operations tested (merge, split, convert, render, text, compress, protect, etc.) | Broadest capability, high performance, rendering + text + editing | **AGPL/commercial blocker**; native binary; memory/CPU heavy; not distributable by default | **Research only** |
| **pdf2docx** | Server / Python | MIT wrapper; runtime PyMuPDF | PDF→Word tested | Good editable output on simple docs | Inherits PyMuPDF AGPL; complex layouts uncertain | **Blocked by dependency** |
| **pdfplumber** | Server / Python | MIT | PDF→Excel table extraction tested via PDF Master | Permissive, table/text extraction | No rendering; table detection quality varies; not a full PDF writer | **Allowed for text/tables** |
| **pikepdf** | Server / Python | MPL-2.0 | Protect, unlock, repair tested via PDF Master | Robust qpdf-based PDF object access; AES | MPL file-level obligations; Python native wheel; not a UI/renderer | **Conditional** |
| **LibreOffice** | Server / native | MPL-2.0 / LGPL-3.0 | None here (missing) | High-fidelity Office→PDF | Heavy, slow, native install; licence/linkage review; headless quirks | **Conditional, later** |
| **Ghostscript** | Server / native | **AGPL-3.0 or commercial** | Compress/PDF-A blocked here | Strong PDF/A and PostScript | AGPL/commercial; native binary; not installed | **Prohibited by default** |
| **Poppler** | Server / native | **GPL-2.0+** | OffPDF's render/text/compare/blank paths (not run) | Excellent rendering/text CLI | GPL distribution obligations; native binary | **Prohibited by default** |
| **Tesseract** | Server / native; Tesseract.js browser | Apache-2.0 | None (not installed) | OCR standard; language data | Heavy; model/language licences; accuracy depends on scans | **Allowed, later** |
| **Parchment custom RC4** | Browser | MIT project code, but weak crypto | Password protect tested | No dependency | RC4-128 legacy; custom crypto; not audited | **Do not reuse** |
| **Browser Canvas / Web APIs** | Browser | Platform | Image-to-PDF (Parchment), PDF-to-image (PDF.js) | No install; mobile | Memory limits; codec support varies (HEIC on Safari/Chrome differs); no OCR | **Use for image prep** |
| **LibreOffice / Chrome HTML print** | Server | MPL/LGPL; Chromium BSD | PDF Master HTML→PDF (not run) | HTML/CSS rendering | SSRF/network fetch risk; native install; inconsistent pagination | **Conditional** |
| **Go standard library + pdfcpu** | Server | BSD/Apache | ZIP split, HTTP/SSE jobs | Simple deployment, no CGO | Need APOS-level limits/auth | **Recommended base** |

## 2. Measured evidence (fixture-specific)

From `docs/verification/pdf-smoke-results.json` (2–3 page generated PDFs; not a
benchmark):

- pdfcpu operations: ~9–241 ms per job, including process/HTTP overhead.
- S-PDF pdf-lib operations: ~7–111 ms.
- S-PDF PyMuPDF converter: PDF→Word ~357 ms, images ~182 ms, compress ~64 ms.
- PDF Master PyMuPDF: PDF→Markdown ~7.8 s, PDF→Word ~0.9 s, PDF→Excel ~1.3 s,
  PDF→PPTX ~0.8 s, compare ~1.1 s, protect ~0.3 s.
- Parchment browser merge: 2,262 bytes, 5 pages; extract: 2 pages; protect:
  2,687 bytes.

These numbers show what was exercised, not throughput or scalability. No
benchmarks for 100+ page or 100 MB files were run.

## 3. Capability matrix

| Capability | Best permissive path | Conditional path | Avoid |
| --- | --- | --- | --- |
| Merge / split / extract | pdf-lib (browser), pdfcpu/qpdf (server) | — | PyMuPDF |
| Rotate / reorder | pdf-lib, pdfcpu | qpdf JSON | — |
| Compress | pdfcpu optimize (lossless) | browser rasterize (lossy, text lost) | Ghostscript, PyMuPDF, Poppler |
| Protect / unlock | pdfcpu (AES-256), qpdf | pikepdf (MPL) | Parchment RC4 |
| Page numbers / watermark | pdf-lib | PyMuPDF (AGPL) | — |
| Crop | pdf-lib crop box | pdfcpu (verify API) | — |
| N-up / booklet | original pdf-lib/pdfcpu work | OffPDF Rust only (blocked) | — |
| PDF→images | PDF.js + canvas/JSZip | PDFium/PDF.js server | Poppler, PyMuPDF |
| Images→PDF | pdf-lib (browser) | Pillow/img2pdf (LGPL) | — |
| PDF→text | PDF.js | pdfplumber/pypdf (server) | Poppler (GPL) |
| PDF→Excel | pdfplumber + openpyxl | — | PyMuPDF-based PDF Master path |
| PDF→Word / PPTX high fidelity | **No clean tested engine** | LibreOffice (layout-limited) | pdf2docx/PyMuPDF |
| Office→PDF | LibreOffice (conditional) | commercial converter | — |
| OCR | Tesseract CLI / Tesseract.js | OCRmyPDF (MPL + deps) | — |
| Repair | qpdf | pikepdf | Ghostscript |
| Compare | PDF.js canvas pixel diff (original) | PyMuPDF | Poppler |
| PDF/A | no permissive engine verified | Ghostscript commercial | Ghostscript AGPL |

## 4. Engine selection principle

1. Prefer **browser-local** for small/medium files: pdf-lib + PDF.js.
2. Use **pdfcpu/qpdf** on the local server for operations that need a robust
   parser/writer, encryption, or low memory on the browser.
3. Use **LibreOffice/Tesseract** only as isolated, optional adapters after
   licence and operational review.
4. Do **not** add PyMuPDF/MuPDF/Ghostscript/Poppler/x265 to the default
   distributable build.
5. No engine selection may bypass APOS validation, cleanup, and mode disclosure.

## 5. Unknowns

- pdfcpu's exact support for crop, N-up, watermark and PDF/A was not exercised;
  confirm against the pinned version before designing those adapters.
- LibreOffice's PDF→Office fidelity was not tested (not installed).
- Tesseract accuracy/language data was not tested.
- Large-file memory/time behaviour was not benchmarked.
- Mobile Safari/Firefox PDF.js worker behaviour was not tested.
