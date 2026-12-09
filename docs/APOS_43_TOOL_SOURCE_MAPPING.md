# APOS — 43-Tool Source Mapping

**Date:** 22 November 2026
**Source of truth:** `apps/apos-web/src/lib/tools.ts` (15 studios, 43 tools).
**Rule:** this document is upstream source traceability, not a current availability
claim. Current status lives in `tools.ts` and the Phase 3/4 reports.

> **Phase 9 update:** the 43-tool mapping is unchanged. Current status is
> **40 Available, 1 Conditional, 2 Planned**. Office to PDF remains Conditional
> because LibreOffice is absent. Compress PDF and Translate Document remain
> Planned. The rows below describe which upstream project informed each
> operation; they are historical source intelligence, not a claim that the
> upstream implementation is bundled into APOS. See
> `docs/PHASE_9_TOOL_BY_TOOL_QA_REPORT.md` for current APOS evidence.

## Legend

- **Evidence** — `V` = actual local test produced an output; `U` = source inspected
  but operation not exercised; `B` = blocked by a missing binary/toolchain;
  `N` = no direct implementation found.
- **Mode** — `Browser` = can run entirely client-side; `Server` = requires a
  local API/engine; `Native` = desktop/CLI only.
- **Mobile** — target APOS UI behaviour and/or upstream mobile evidence. Parchment
  tool pages fit 390 px and mobile merge passed; its home page does not fit.
- **Dependencies** — the engines/libraries named in the Engine and Licence
  columns; no hidden dependency is implied.
- **License** — the engine licence that matters for distribution, not the
  project's top-level MIT licence.
- Source paths are relative to `acquisitions/`.
- API stand-ins such as “no direct source” are intentional; APOS must build them
  rather than invent upstream evidence.

---

## 01 — PDF Essentials

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Merge PDF** | `parchment/merge.html`; `s-pdf/apps/api/src/routes/organize.ts`; `pdf-toolkit/internal/engine/engine.go:27`; `pdf-master/app/ops.py:merge`; OffPDF qpdf path | pdf-lib copyPages; pdfcpu `MergeCreateFile`; PyMuPDF `insert_pdf`; qpdf merge | PDF→PDF | Browser + Server | MIT (pdf-lib), Apache-2.0 (pdfcpu/qpdf), AGPL (PyMuPDF) | **V** Parchment, S-PDF, PDF Toolkit, PDF Master | Browser touch + responsive upload | Browser pdf-lib for normal files; pdfcpu server for large files; never use PyMuPDF path in distribution. |
| 2 | **Split PDF** | `parchment/split.html`; `s-pdf/.../organize.ts`; `pdf-toolkit/.../engine.go:39`; `pdf-master/.../ops.py:split`; OffPDF qpdf | pdf-lib copy pages; pdfcpu `SplitFile` + ZIP; PyMuPDF insert pages | PDF→PDF/ZIP | Browser + Server | MIT/Apache/AGPL | **V** Parchment extract, S-PDF, PDF Toolkit, PDF Master | Browser touch + responsive upload | Browser pdf-lib for ranges; pdfcpu server for ZIP/large; validate ranges and cap outputs. |
| 3 | **Compress PDF** | `pdf-toolkit/.../engine.go:107`; `parchment/compress.html`; `s-pdf/services/converter/main.py:compress`; `pdf-master/app/ops.py:compress`; OffPDF `pdf_engine/compress.rs` | pdfcpu `OptimizeFile` (lossless); pdf-lib re-save; PyMuPDF downsampling; Ghostscript; Poppler+qpdf | PDF→PDF | Server best; Browser light | Apache (pdfcpu), MIT (pdf-lib), AGPL (PyMuPDF/Ghostscript), GPL (Poppler) | **V** PDF Toolkit; **V** S-PDF converter; **B** PDF Master (Ghostscript); Parchment U | Browser touch + responsive upload | Start with pdfcpu lossless optimize, label as structural cleanup; explicit lossy mode later; do not use AGPL/GPL. |
| 4 | **Rotate PDF** | `parchment/rotate.html`; `s-pdf/.../organize.ts`; `pdf-toolkit/.../engine.go:66`; `pdf-master/.../ops.py:rotate`; OffPDF qpdf | pdf-lib `setRotation`; pdfcpu collect/rotate; PyMuPDF rotation | PDF→PDF | Browser + Server | MIT/Apache/AGPL | **V** Parchment, S-PDF, PDF Toolkit, PDF Master | Browser touch + responsive upload | Browser pdf-lib for page rotation; pdfcpu server for per-page ranges; preserve page geometry. |
| 5 | **Extract Pages** | `parchment/split.html`; `s-pdf/.../organize.ts`; `pdf-toolkit/.../engine.go:39,66`; `pdf-master/.../ops.py:remove_pages/organize`; OffPDF qpdf | pdf-lib copyPages; pdfcpu collect/split; PyMuPDF insert/delete | PDF→PDF | Browser + Server | MIT/Apache/AGPL | **V** Parchment, S-PDF, PDF Toolkit, PDF Master | Browser touch + responsive upload | Browser pdf-lib for interactive selection; pdfcpu server for large; validate 1-based ranges. |

---

## 02 — PDF Conversion

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 6 | **PDF to Word** | `s-pdf/services/converter/main.py:pdf_to_word`; `pdf-master/.../ops.py:pdf_to_word`; `offpdf/.../render.rs:pdf_to_office` | pdf2docx + PyMuPDF; LibreOffice for OffPDF | PDF→DOCX | Server | **AGPL** via PyMuPDF/pdf2docx | **V** S-PDF (37 KB DOCX), PDF Master | Responsive upload; server processing | **Defer.** No clean permissive engine. Require commercial/AGPL decision or an original converter; do not copy S-PDF/PDF Master code. |
| 7 | **PDF to Excel** | `pdf-master/.../ops.py:pdf_to_excel` | pdfplumber table extraction + openpyxl | PDF→XLSX | Server | MIT (pdfplumber/openpyxl), but PDF Master service itself is AGPL-tainted | **V** PDF Master | Responsive upload; server processing | Build an independent pdfplumber/openpyxl adapter; do not reuse PDF Master's service. Test ruled and unruled tables. |
| 8 | **PDF to PowerPoint** | `pdf-master/.../ops.py:pdf_to_pptx`; OffPDF `render.rs:pdf_to_office` | PyMuPDF renders each page to PNG; python-pptx places images; LibreOffice alternative | PDF→PPTX | Server | **AGPL** (PyMuPDF) / MPL-LGPL (LibreOffice) | **V** PDF Master (raster slides) | Responsive upload; server processing | Defer editable conversion. A raster slide deck can use PDF.js + pptxgenjs (MIT) later, with loss-of-text disclosure. |
| 9 | **PDF to Images** | `parchment/pdf-to-image.html`; `s-pdf/services/converter/main.py:pdf_to_images`; `pdf-master/.../ops.py:pdf_to_images`; OffPDF `render.rs:pdf_to_images` | PDF.js render + JSZip; PyMuPDF pixmap; Poppler `pdftoppm` | PDF→PNG/JPEG/ZIP | Browser + Server | Apache (PDF.js), AGPL (PyMuPDF), GPL (Poppler) | **V** S-PDF converter, PDF Master; Parchment U; OffPDF B | Browser touch + responsive upload | Prefer browser PDF.js for privacy and Apache licence; server PDF.js worker for large jobs; cap DPI/pages. |
| 10 | **Images to PDF** | `parchment/image-to-pdf.html`; `s-pdf/.../utility.ts:images-to-pdf`; `pdf-master/.../ops.py:images_to_pdf`; OffPDF `render.rs:image_to_pdf` | pdf-lib embed PNG/JPEG/WebP; img2pdf/Pillow; Rust image decode | Images→PDF | Browser + Server | MIT (pdf-lib), LGPL (img2pdf), AGPL (PDF Master service) | **V** S-PDF, PDF Master; Parchment U; OffPDF B | Browser touch + responsive upload | Browser pdf-lib for PNG/JPEG/WebP; later server Pillow/libheif for HEIC/TIFF with licence review. |
| 11 | **Office to PDF** | `pdf-master/.../ops.py:office_to_pdf`; OffPDF `render.rs:office_to_pdf`; S-PDF converter Word→PDF only | LibreOffice headless `--convert-to pdf` | DOC/DOCX/XLS/XLSX/PPT/PPTX/ODF→PDF | Server | MPL-2.0/LGPL-3.0 | **B** all (LibreOffice missing) | Responsive upload; server processing | Optional isolated LibreOffice adapter; preserve notices; add timeouts/limits; no browser equivalent. |

---

## 03 — PDF Editor

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 12 | **Edit PDF Text** | `offpdf/src-tauri/src/pdf_engine/text_edit`; `s-pdf/.../routes/edit.ts` + converter `routes_pdf.py`; `pdf-master/.../ops.py:edit_pdf` | OffPDF custom Rust text model + qpdf writer; S-PDF/PDF Master PyMuPDF content editing | PDF→PDF | Native/Server | MIT (OffPDF) but blocked; **AGPL** for S-PDF/PM | **Partial V** S-PDF adding text/overlay; native text editing U; OffPDF B | Responsive upload; server processing | Phase 3 should ship **overlay editing** (pdf-lib) only. True text editing needs a licensed engine or a major original Rust project; do not copy PyMuPDF code. |
| 13 | **Watermark PDF** | `s-pdf/.../enhance.ts:watermark`; `pdf-master/.../ops.py:watermark`; `parchment/watermark.html`; OffPDF `overlay.rs` | pdf-lib drawText (center/tile); PyMuPDF insert_text; Rust overlay + qpdf | PDF→PDF | Browser + Server | MIT/Apache/AGPL | **V** S-PDF, PDF Master; Parchment U; OffPDF B | Browser touch + responsive upload | Browser pdf-lib first; server pdfcpu/pdf-lib job for large files; support text+image, opacity, rotation, tile. |
| 14 | **Add Page Numbers** | `s-pdf/.../enhance.ts:page-numbers`; `pdf-master/.../ops.py:page_numbers`; `parchment/page-numbers.html`; OffPDF overlay | pdf-lib drawText; PyMuPDF insert_text | PDF→PDF | Browser + Server | MIT/Apache/AGPL | **V** S-PDF, PDF Master; Parchment U; OffPDF B | Browser touch + responsive upload | Browser pdf-lib; rich position/format/start/font/size; test odd/even/facing pages. |

---

## 04 — PDF Organizer & Layout

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 15 | **Reorder Pages** | `parchment/reorder.html`; `s-pdf/.../organize.ts`; `pdf-toolkit/.../engine.go:66`; `pdf-master/.../ops.py:organize`; OffPDF qpdf | pdf-lib copy in order; pdfcpu Collect; PyMuPDF insert order | PDF→PDF | Browser + Server | MIT/Apache/AGPL | **V** S-PDF, PDF Toolkit, PDF Master; Parchment U | Browser touch + responsive upload | Browser pdf-lib + touch-friendly thumbnails; pdfcpu for large; support delete/duplicate/rotate. |
| 16 | **N-up Layout** | `offpdf/src-tauri/src/pdf_engine/nup.rs` | Rust/qpdf imposition; no tested implementation elsewhere | PDF→PDF | Native | MIT but **blocked** | **B** OffPDF only | Desktop only (blocked) | No acquired tested engine. Build original imposition with pdf-lib/pdfcpu (or evaluate pdfcpu N-up support); add booklet/poster separately. |
| 17 | **Crop PDF** | `offpdf/src-tauri/src/pdf_engine/crop.rs`; `pdf-master/.../ops.py:crop` | qpdf/Rust crop boxes; PyMuPDF `set_cropbox` | PDF→PDF | Server/Native | MIT (blocked), AGPL (PyMuPDF) | **U** PDF Master; **B** OffPDF | Responsive upload; server processing | Use pdf-lib crop box or pdfcpu crop (verify pinned API); browser preview crop handles; no rasterization. |

---

## 05 — PDF Security & Signature

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 18 | **Protect PDF** | `pdf-toolkit/.../engine.go:115`; `pdf-master/.../ops.py:protect`; `parchment/protect.html`; OffPDF `pdf_engine/protect.rs` | pdfcpu AES-256; pikepdf AES; custom RC4-128 (Parchment); qpdf AES | PDF→PDF | Server (best) | Apache (pdfcpu), MPL (pikepdf), MIT-but-weak (Parchment) | **V** PDF Toolkit AES-256, PDF Master, Parchment | Responsive upload; server processing | Use pdfcpu/qpdf AES-256 server; never reuse Parchment RC4; explicit warning about password recovery. |
| 19 | **Unlock PDF** | `pdf-toolkit/.../engine.go:127`; `pdf-master/.../ops.py:unlock`; `parchment/unlock.html`; OffPDF `pdf_engine/unlock.rs` | pdfcpu decrypt; pikepdf; PDF.js rasterize (lossy); qpdf decrypt | PDF→PDF | Server | Apache/MPL/MIT | **V** PDF Toolkit, PDF Master; Parchment U; OffPDF B | Responsive upload; server processing | Server AES-aware unlock with known password only; never crack; reject wrong password clearly. |
| 20 | **Sign PDF** | `parchment/sign.html`; `pdf-master/.../ops.py:sign`; OffPDF `stamp.rs`; S-PDF edit overlay | pdf-lib image/text placement; PyMuPDF stamp; Rust stamp | PDF→PDF | Browser + Server | MIT/AGPL | **U** Parchment, PDF Master; OffPDF B | Browser touch + responsive upload | Browser visual signature first (pdf-lib); cryptographic signatures are a separate, higher-risk feature and not tested. |

---

## 06 — PDF Repair & Optimization

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 21 | **Repair PDF** | `pdf-master/.../ops.py:repair`; OffPDF `pdf_engine/repair` + qpdf | pikepdf rewrite / Ghostscript fallback; qpdf rewrite/check | PDF→PDF | Server | MPL (pikepdf), AGPL (Ghostscript), Apache (qpdf) | **V** PDF Master (pikepdf); OffPDF B | Responsive upload; server processing | Use qpdf `--check`/rewrite (Apache) server; report warnings; never overwrite original; test corrupted fixtures. |
| 22 | **Optimize PDF** | `pdf-toolkit/.../engine.go:107`; `parchment/compress.html`; `pdf-master/.../ops.py:compress`; OffPDF `compress.rs`; S-PDF converter compress | pdfcpu `OptimizeFile`; pdf-lib re-save; PyMuPDF/Ghostscript; Poppler/qpdf | PDF→PDF | Server/Browser light | Apache/MIT; AGPL/GPL paths | **V** PDF Toolkit; **V** S-PDF converter; **B** PDF Master; Parchment U | Browser touch + responsive upload | Start with pdfcpu lossless optimize; add safe image optimization later only with permissive codec; label size expectations honestly. |
| 23 | **Flatten PDF** | `parchment/flatten.html`; `pdf-master/.../ops.py:flatten`; OffPDF `edit_annots.rs` | pdf-lib form.flatten + remove Annots; PyMuPDF `bake`; Rust flatten | PDF→PDF | Browser + Server | MIT (pdf-lib), AGPL (PyMuPDF), MIT blocked (OffPDF) | **V** PDF Master; Parchment U; OffPDF B | Browser touch + responsive upload | Use pdf-lib flatten for forms/annots after verifying appearance; do not simply delete annotations if their appearance must remain. |

---

## 07 — Image Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 24 | **Image Converter** | No direct APOS equivalent. OffPDF `image.rs`/HEIC; Parchment image-to-PDF canvas; PDF Master `_normalize_image` | Browser Canvas; Rust image crate; Pillow | PNG/JPEG/WebP/TIFF/HEIC→PNG/JPEG/WebP | Browser + Server | MIT/Apache? Pillow HPND; libheif LGPL | **N** (only PDF-embedded image handling tested) | Browser touch + responsive upload | Build original browser Canvas converter for PNG/JPEG/WebP; server adapter for TIFF/HEIC with Pillow/libheif licence review. |
| 25 | **Image Compressor** | Parchment `image-to-pdf.html` canvas quality; PDF Master normalization | Canvas quality; Pillow | PNG/JPEG/WebP→same | Browser + Server | MIT/HPND | **N** | Browser touch + responsive upload | Browser Canvas quality/scale for simple use; server sharp/libvips (LGPL review) for batch; show before/after. |
| 26 | **Image Resize** | Parchment `image-to-pdf.html` page sizing; OffPDF image page sizing | Canvas dimensions; Pillow | Images→images | Browser + Server | MIT/HPND | **N** | Browser touch + responsive upload | Browser Canvas with exact pixel/percentage; server adapter for very large images; enforce dimension limits. |

---

## 08 — OCR & Scanning Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 27 | **OCR PDF** | `offpdf/src-tauri/src/pdf_engine/ocr.rs`; `pdf-master/.../ops.py:ocr`; `parchment/ai-ocr.html` | Tesseract CLI; OCRmyPDF; Tesseract.js (CDN) | PDF/images→PDF/TXT | Server (best) | Apache (Tesseract), MPL (OCRmyPDF) | **B** OffPDF/PDF Master; Parchment AI OCR U | Responsive upload; server processing | Use Tesseract CLI (or locally bundled Tesseract.js) with language data; add text layer via pdf-lib/qpdf; avoid Ghostscript in OCR pipelines. |

---

## 09 — Document Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 28 | **Word to PDF** | `s-pdf/services/converter/main.py:word_to_pdf`; `pdf-master/.../ops.py:office_to_pdf`; OffPDF `office.rs` | LibreOffice headless | DOC/DOCX/ODT/RTF→PDF | Server | MPL/LGPL | **B** all | Responsive upload; server processing | Optional isolated LibreOffice adapter after licence/ops review; test fonts, tables, headers. |
| 29 | **Markdown to PDF** | No exact upstream. `pdf-master/.../ops.py:html_to_pdf` accepts HTML/URL, not Markdown | No direct; Chrome/LibreOffice HTML print | MD/TXT→PDF | Server/Browser | n/a (no engine) | **N** | Browser touch + responsive upload | Build original: Markdown parser (MIT) → styled HTML → print/pdf-lib; add code/table/page-break handling. |
| 30 | **Extract Text** | `parchment/pdf-to-text.html`; `pdf-master/.../ops.py:pdf_to_text`; OffPDF `textexport.rs`; S-PDF `/api/pdf/content` | PDF.js textContent; PyMuPDF get_text; Poppler pdftotext | PDF→TXT/MD | Browser + Server | Apache (PDF.js), AGPL (PyMuPDF), GPL (Poppler) | **V** PDF Master text; Parchment U; OffPDF B | Browser touch + responsive upload | Browser PDF.js first (privacy/Apache); server pdfplumber/pypdf for layout/columns. |

---

## 10 — Spreadsheet Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 31 | **Excel to PDF** | `pdf-master/.../ops.py:office_to_pdf`; OffPDF `office.rs` | LibreOffice headless | XLS/XLSX/ODS/CSV→PDF | Server | MPL/LGPL | **B** | Responsive upload; server processing | LibreOffice adapter with sheet/scale/page-break controls; no tested source. |
| 32 | **CSV to PDF** | No direct upstream; PDF Master `html_to_pdf` can print HTML | No direct; Chrome/LibreOffice table rendering | CSV/TSV→PDF | Server/Browser | n/a | **N** | Browser touch + responsive upload | Original table renderer (papaparse MIT + pdf-lib) with pagination/repeating headers; no upstream copy. |

---

## 11 — Presentation Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 33 | **PowerPoint to PDF** | `pdf-master/.../ops.py:office_to_pdf`; OffPDF `office.rs` | LibreOffice headless | PPT/PPTX/ODP→PDF | Server | MPL/LGPL | **B** | Responsive upload; server processing | LibreOffice adapter; support notes/handouts only after testing. |

---

## 12 — AI Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 34 | **Summarize Document** | `parchment/ai-summarize.html` (Xenova Transformers, CDN model) | Browser model download; no server | PDF/text→TXT/MD | Browser | Library Apache-2.0; model licences vary | **U** | Browser touch (test on mobile) | Defer. If built, require an explicit “use AI” action, local model or configured provider, model-licence review, and no silent uploads. |
| 35 | **Translate Document** | `parchment/ai-translate.html` (Xenova/OPUS-MT, CDN) | Browser model download | PDF/text→PDF/DOCX/TXT | Browser | Library Apache-2.0; model licences vary | **U** | Browser touch (test on mobile) | Defer; same consent/privacy/model-licence requirements. No cloud by default. |

---

## 13 — Automation Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 36 | **Batch Convert** | `pdf-master/app/main.py:run_tool` multi-file; OffPDF multi-file jobs | Per-file operations; no reusable APOS batch engine | mixed→mixed/ZIP | Server | depends on adapters | **Partial U** (2-file merge only, no batch queue) | Responsive upload; server processing | Build original APOS batch engine over engine adapters: bounded concurrency, per-file status, retry/skip, ZIP, summary. |
| 37 | **Workflow Builder** | No upstream | None | PDF→PDF/ZIP | Server | n/a | **N** | Responsive upload; server processing | Original APOS orchestration; no upstream source exists. |

---

## 14 — Utility Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 38 | **PDF Metadata** | `pdf-master/.../ops.py:metadata`; OffPDF `pdf_engine/metadata.rs`; pdf-lib metadata API | PyMuPDF set_metadata; Rust/qpdf; pdf-lib get/set | PDF→PDF/JSON | Browser + Server | AGPL (PM), MIT (pdf-lib) | **V** PDF Master; OffPDF B | Browser touch + responsive upload | Browser pdf-lib for title/author/subject/keywords; server pypdf for extended metadata; test UTF-16. |
| 39 | **Verify & Compare** | `pdf-master/.../ops.py:compare`; OffPDF `render.rs:diff_pages`; Parchment `compare.html` redirects (no tool) | PyMuPDF + Pillow raster diff; Poppler + Rust | PDF→PDF/PNG | Server | AGPL (PM), GPL (Poppler) | **V** PDF Master; OffPDF B | Responsive upload; server processing | Build original PDF.js canvas diff (Apache) for browser; server PDF.js render or pikepdf for structure; avoid AGPL/GPL. |
| 40 | **Page Counter** | `s-pdf/.../utility.ts:info`; `pdf-master/app/main.py:pageinfo`; `pdf-toolkit/.../engine.go:18`; Parchment PDF.js | pdf-lib pageCount; PyMuPDF; pdfcpu PageCount; PDF.js numPages | PDF→JSON/CSV | Browser + Server | MIT/Apache/AGPL | **V** S-PDF info; PDF Toolkit PageCount used; PM pageinfo U | Browser touch + responsive upload | Browser PDF.js for a page counter; server pdfcpu for batches; include page sizes/orientation. |

---

## 15 — Developer Studio

| # | APOS tool | Best existing source | Engine / implementation | Formats | Mode | Licence | Evidence | Mobile | Recommended APOS approach |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 41 | **PDF to JSON** | No exact upstream; fragments: S-PDF `/api/pdf/info`, PDF Master pageinfo/metadata/text, OffPDF outline/links | pdf-lib/PDF.js metadata; qpdf JSON; PyMuPDF | PDF→JSON | Browser + Server | mix | **N** | Browser touch + responsive upload | Original APOS schema: pages, dimensions, metadata, text blocks, links; PDF.js + pdf-lib; server qpdf `--json` for object-level detail. |
| 42 | **PDF Inspector** | No exact upstream; OffPDF low-level `lopdf`/qpdf; PDF Toolkit pdfcpu | qpdf `--json`/`--check`; pdfcpu info; lopdf | PDF→JSON/TXT | Server | Apache | **N** | Responsive upload; server processing | Original APOS inspector using qpdf `--json`/`--check` (Apache) behind local API; read-only; no object mutation. |
| 43 | **API Playground** | No upstream | None | JSON→JSON | Browser (dev) | n/a | **N** | Browser touch (test on mobile) | Original APOS dev-only tool; call APOS API with explicit local-only warning; not a production user feature. |

---

## Cross-cutting conclusions

### Recommended first implementation order

1. Merge, split, extract, rotate, reorder, page count, metadata — browser
   pdf-lib + server pdfcpu/qpdf.
2. Watermark, page numbers — pdf-lib.
3. Protect/unlock — pdfcpu AES-256 server.
4. PDF→images, images→PDF, extract text — PDF.js / pdf-lib.
5. Repair/optimize — qpdf/pdfcpu.
6. Office/OCR — conditional LibreOffice/Tesseract adapters.
7. PDF→Word/Excel/PPTX, AI, advanced editing — only after licence/engine
   decisions.

### What must not be inferred

- A source file existing does **not** prove an APOS tool is implemented.
- A passing PDF Master operation does not make the whole PDF Master service
  acceptable; its core is AGPL-tainted.
- A passing Parchment operation does not make its CDN/analytics/RC4 design
  acceptable.
- Parchment's `compare.html` is a redirect, not a comparison tool.
- OffPDF's 23 tools are not runnable here; the frontend build is UI evidence only.
- S-PDF's converter supports PDF→Word, PDF→images and compress, but not
  PDF→Excel/PPTX.
- PDF Master's Office/OCR/compress/PDF-A paths are blocked by missing binaries.

### Evidence files

- `docs/verification/pdf-smoke-results.json`
- `docs/verification/parchment-browser-results.json`
- `docs/verification/upstream-mobile-results.json`
- `docs/repository-inventory/tool-matrix.md`
- `docs/PDF_TOOLKIT_ENGINE_ANALYSIS.md`
- `docs/PARCHMENT_BROWSER_ENGINE_ANALYSIS.md`
- `docs/OFFPDF_RUST_ENGINE_ANALYSIS.md`
