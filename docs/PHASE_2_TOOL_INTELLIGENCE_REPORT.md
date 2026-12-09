# APOS — Phase 2 Tool Intelligence Report

**Date:** 22 November 2026
**Scope:** complete tool/source intelligence across the five acquired repositories.
**Status:** investigation complete. **No engine has been integrated into APOS.**
**APOS product baseline unchanged:** 15 studios, 43 planned tools.

---

## 1. Executive findings

### The best foundation is PDF Toolkit

PDF Toolkit is a small, clean Go application around **pdfcpu 0.15.0**
(Apache-2.0). It exposes merge, split, reorder/rotate/delete, compress,
AES-256 protect and known-password unlock. All six operations were exercised
successfully on generated fixtures. Its engine layer is UI-agnostic, its upload
names are sanitized, its scratch directory is deleted, and output names avoid
overwriting.

It is not production-hardened: 512 MB multipart buffering, no authentication,
no CORS/origin policy, no concurrency cap, no per-job timeout, no cancel route,
and arbitrary path open/reveal endpoints. APOS must wrap it with its own
orchestration, limits and lifecycle.

### Parchment is the best browser reference, not a dependency

Parchment demonstrates real browser-local merge, split/extract, rotate,
reorder, watermark, page numbers, sign, flatten, image/PDF conversion and text
extraction using **pdf-lib (MIT)** and **PDF.js (Apache-2.0)**. In real Edge tests,
merge, extract, rotate and password protect produced valid PDFs.

But the checkout is not self-contained: libraries load from public CDNs, every
page includes a GoatCounter analytics beacon, there are no file/page limits,
several pages inject file names into `innerHTML` without escaping, and Protect
uses a custom RC4-128 implementation. Its home page overflows at 360/390 px
(63/33 px), though tool pages fit at 390 px and a mobile merge succeeded.

**Use the libraries and interaction patterns; do not paste the pages, crypto or
analytics.**

### OffPDF is blocked and carries native copyleft risk

OffPDF has 23 tools and a sophisticated Rust/Tauri engine. It cannot run here:
Rust/Cargo is absent, and the `binaries/`, `poppler/`, `tesseract/` and
`libreoffice/` resource directories contain only `.gitkeep` files. The build
scripts download those tools.

The 596 Cargo.lock entries were audited against crates.io metadata:

- 588 permissive
- 8 weak copyleft (MPL-2.0 crates, tri-licensed `r-efi`, `heif-rs` native wrapper)
- 0 strong-copyleft **crate metadata**
- 0 unresolved

The native tools are the real issue: **Poppler is GPL-2.0-or-later**, and the
static `heif-rs` archive includes **x265 (GPL-2.0 or commercial)** plus LGPL
libheif/libde265. qpdf is Apache-2.0; Tesseract is Apache-2.0; LibreOffice is
MPL/LGPL. OffPDF's MIT project licence does not neutralize those native terms.

### S-PDF is split between a clean Node layer and an AGPL converter

The Express API's pdf-lib routes are MIT-compatible and 8 were verified. The
converter uses **PyMuPDF (AGPL/commercial)** plus pdf2docx for PDF→Word,
PDF→images and compress; Word→PDF is blocked without LibreOffice. The converter
is research-only. The Node API uses in-memory uploads and a 100 MB/file limit but
has no total-request cap. `npm audit` reports 10 advisories (1 critical,
3 high, 6 moderate). Do not silently upgrade.

### PDF Master is broad and AGPL-bound

PDF Master exposes 30 tools. 20 tool operations (21 API checks including upload)
passed; 5 need missing native engines; 5 interactive operations remain
unverified. Its core is **PyMuPDF**, with Ghostscript for compress/PDF-A and
OCRmyPDF/Tesseract for OCR. It also has no application-level upload cap, uses a
hard-coded macOS-style cache path, persists outputs/history, and exposes
arbitrary-path reveal/open plus an HTML-to-PDF URL fetch (SSRF risk). Treat it as
a research/reference application, not a distributable APOS component.

---

## 2. Evidence summary

| Source | Evidence | Result |
| --- | --- | --- |
| Phase 1 PDF smoke suite | `docs/verification/pdf-smoke-results.json` | 38 passed, 0 failed, 2 blocked |
| Parchment browser suite | `docs/verification/parchment-browser-results.json` | 7/7 passed |
| Upstream mobile checks | `docs/verification/upstream-mobile-results.json` | 29 passed, 3 failed (all Parchment home overflow), 6 skipped |
| APOS responsive | `docs/verification/responsive-results.json` | 84/84 passed |
| OffPDF Cargo audit | `docs/licenses/offpdf-rust-crates.json` | 596 crates: 588 permissive / 8 weak / 0 unresolved |
| Node/Python licence audits | `docs/licenses/` | see licence reports |
| Go build/vet/test | `.apos/build/pdf-toolkit.exe` | build pass; no upstream tests |

The mobile 3 failures are the same Parchment home-page overflow at 360/390 and
the repeated index check; tool pages fit. The mobile merge itself passed after
correcting the test's PDF signature check.

---

## 3. Repository intelligence

### PDF Toolkit

- **Tools:** 6 (merge, split, export/reorder/rotate/delete, compress, protect,
  unprotect).
- **Engine:** pdfcpu, pure Go, no external binary.
- **Files:** `internal/engine/engine.go`, `internal/server/handlers.go`,
  `internal/jobs/jobs.go`, `internal/paths/output.go`.
- **Strengths:** permissive licence, small surface, clean error codes, SSE
  progress, cancellation-capable engine, output collision avoidance.
- **Gaps:** no auth/CORS, 512 MB buffer, no concurrency/timeout/cancel endpoint,
  arbitrary open/reveal, no PDF→image/Office/OCR.
- **Verdict:** first server adapter.

### Parchment

- **Tools:** 16 core + 4 AI pages; 4 core operations verified.
- **Engine:** pdf-lib, PDF.js, JSZip via CDN.
- **Files:** `merge.html`, `split.html`, `compress.html`, `protect.html`,
  `unlock.html`, `reorder.html`, `sign.html`, `js/common.js`.
- **Strengths:** genuinely browser-local; small; good reference for page UX.
- **Gaps:** CDNs, GoatCounter, no limits, XSS via file names, RC4, rasterization
  losses, home mobile overflow, touch gaps in drag workflows.
- **Verdict:** use libraries via npm + original APOS UI/workers.

### OffPDF

- **Tools:** 23, all blocked here.
- **Engine:** qpdf + Poppler + Tesseract + LibreOffice + custom Rust/lopdf.
- **Files:** `src-tauri/src/commands/pdf.rs`, `pdf_engine/`, `lib.rs`.
- **Strengths:** strong desktop architecture, path-only IPC, CSP, job ids,
  validation, custom text-edit/redaction work.
- **Gaps:** no Rust, missing native resources, Poppler GPL, x265 GPL, LGPL
  libheif/libde265, desktop-only.
- **Verdict:** reference only; do not distribute native build.

### S-PDF

- **Tools:** 12; 11 verified, 1 blocked (Word→PDF).
- **Engine:** Express + pdf-lib; Python PyMuPDF/pdf2docx converter.
- **Files:** `apps/api/src/routes/*.ts`, `services/converter/main.py`.
- **Strengths:** clean pdf-lib API; memory uploads; per-request converter temp
  dirs; decent error handling.
- **Gaps:** AGPL converter, 10 npm advisories, no total upload cap, no auth,
  `ignoreEncryption: true` on loads, memory pressure.
- **Verdict:** reuse no code; use pdf-lib pattern only.

### PDF Master

- **Tools:** 30; 20 passed, 1 blocked in main cases, 5 interactive unverified,
  4 additional binary blockers (OCR/Office/PDF-A/compress).
- **Engine:** PyMuPDF, pikepdf, pdf2docx, pdfplumber, python-pptx, Ghostscript,
  OCRmyPDF, LibreOffice, Chrome.
- **Files:** `app/ops.py`, `app/main.py`, `app/config.py`, `static/app.js`.
- **Strengths:** broad operations, tested outputs, local-only UI.
- **Gaps:** AGPL core, persistent outputs/history, no upload cap, arbitrary path
  open/reveal, SSRF URL print, blocking CPU work in async endpoints, hard-coded
  macOS cache path.
- **Verdict:** research only.

---

## 4. Licensing intelligence

- **Default-safe:** pdf-lib (MIT), PDF.js (Apache-2.0), JSZip (MIT), pdfcpu
  (Apache-2.0), qpdf (Apache-2.0), Tesseract (Apache-2.0), pdfplumber (MIT),
  pypdf (BSD), openpyxl (MIT), python-pptx (MIT), Pillow (HPND).
- **Conditional:** pikepdf (MPL-2.0), LibreOffice (MPL/LGPL), libheif/libde265
  (LGPL), OCRmyPDF (MPL), fpdf2/img2pdf (LGPL), Go MPL crates.
- **Prohibited by default:** PyMuPDF/MuPDF (AGPL/commercial), Ghostscript
  (AGPL/commercial), Poppler (GPL-2.0+), x265 (GPL/commercial).
- **Unknown:** Parchment model licences and GoatCounter service terms; do not
  ship AI pages.

See `docs/LICENSE_COMPATIBILITY_MATRIX.md` and
`docs/AGPL_DEPENDENCY_IMPACT_REPORT.md`.

---

## 5. Recommended APOS architecture

1. **Browser layer:** React/TS + Web Workers + pdf-lib/PDF.js; page ops, text,
   metadata, watermarks, page numbers, images, previews.
2. **Server layer:** FastAPI orchestration + pdfcpu/qpdf adapters; upload
   signature checks, temp jobs, bounded concurrency, cancellation, expiring
   tokens, cleanup.
3. **Conditional adapters:** LibreOffice (Office→PDF), Tesseract (OCR), isolated
   and licence-reviewed.
4. **Deferred:** PyMuPDF-based PDF→Word/Excel/PPTX, true text editing, AI and
   cloud conversion.
5. **Tool registry contract:** manifest with mode, engine licence, limits,
   privacy, tests. No tool marked Available without passing contract tests.
6. **Mobile-first tool UI:** full-width picker, touch reorder, virtualized
   thumbnails, sticky actions, no hover-only controls.

The full proposal is in `docs/APOS_NATIVE_ARCHITECTURE_PROPOSAL.md`.

---

## 6. Recommended first implementation sequence

1. Merge, Split, Extract, Rotate, Reorder — browser pdf-lib / server pdfcpu.
2. Page Count, Metadata, Extract Text, PDF→JSON initial schema — PDF.js/pdf-lib.
3. Repair, Optimize — qpdf/pdfcpu.
4. Protect/Unlock — pdfcpu AES-256 server.
5. Watermark, Page Numbers, visual Sign, Flatten — pdf-lib.
6. Images→PDF, PDF→Images, Image tools — Canvas/PDF.js.
7. Office/OCR — conditional LibreOffice/Tesseract.
8. PDF→Word/Excel/PPTX, AI, batch/workflow — only after licensing and product
   decisions.

---

## 7. What is still unknown

- Exact pdfcpu support for crop, N-up, watermark, PDF/A on the pinned version.
- LibreOffice conversion fidelity and licence packaging.
- Tesseract accuracy and language-data licences.
- Browser memory/performance budgets for 100+ MB and 1,000+ page files.
- Real iOS Safari/Android Chrome behaviour.
- Commercial PyMuPDF/Ghostscript/x265 pricing and terms.
- Whether APOS wants a separate AGPL service at all.
- Whether the APOS product is proprietary, source-available, or AGPL; this is a
  business/legal decision.

## 8. Appendix A — S-PDF architecture and restrictions

S-PDF is an npm workspace with three processes:

- `apps/web` — React 19 + Vite, UI on 5174.
- `apps/api` — Express 5, API on 4000; pdf-lib operations + converter proxy.
- `services/converter` — FastAPI + PyMuPDF/pdf2docx on 8001.

### API surface

| Route | Engine | Notes |
| --- | --- | --- |
| `POST /api/pdf/info` | pdf-lib | Page count/dimensions. |
| `POST /api/pdf/organize` | pdf-lib | One plan primitive for merge/reorder/delete/extract. |
| `POST /api/pdf/split` | pdf-lib + archiver | ZIP of ranges. |
| `POST /api/pdf/watermark` | pdf-lib | Text watermark; center/tile. |
| `POST /api/pdf/page-numbers` | pdf-lib | Text overlay. |
| `POST /api/pdf/images-to-pdf` | pdf-lib | PNG/JPEG only in Node path; WebP upload is allowed by MIME filter but would fail embedJpg. |
| `POST /api/pdf/content` | PyMuPDF (converter) | Text/image elements for the editor. |
| `POST /api/pdf/edit` | pdf-lib or converter | New text/images/rects; source edits go to PyMuPDF. |
| `POST /api/convert/pdf-to-word` | pdf2docx + PyMuPDF | AGPL converter. |
| `POST /api/convert/word-to-pdf` | LibreOffice | 503 without LibreOffice. |
| `POST /api/convert/pdf-to-images` | PyMuPDF | ZIP of PNGs. |
| `POST /api/convert/compress` | PyMuPDF | Image downsampling + garbage collection. |

### Limits, memory, and storage

- Node multer uses **memoryStorage**; default limits 100 MB per file and 30
  files. There is no total-request cap, so a 30 × 100 MB request is theoretically
  accepted and buffered.
- Converter `MAX_UPLOAD_MB` defaults to 100 MB **total** across a request;
  `read_many` subtracts each file. `routes_pdf` also caps 50 files and 5,000 plan
  items.
- Node files never touch disk; converter uses per-request
  `TemporaryDirectory()` and reads output before cleanup. No database.
- Error handling: central Express error middleware, MulterError→400,
  HttpError→status; converter turns corrupt PDFs into 400.
- Security: loopback only; no auth; CORS default `http://localhost:5173` (launcher
  sets 5174); `ignoreEncryption: true` on pdf-lib loads; AGPL converter has
  wildcard CORS and no auth. `/api/pdf/edit` accepts up to 5,000 objects and
  50 MB.
- Licence/supply-chain: project MIT; npm 382 packages, 4 MPL build packages;
  converter PyMuPDF AGPL. `npm audit` reports 10 advisories (1 critical, 3 high,
  6 moderate).

**Use:** pdf-lib route patterns and upload limits as design references. Do not
reuse the converter in a distributable APOS build.

## 9. Appendix B — PDF Master architecture and restrictions

PDF Master is a FastAPI server (`app/main.py`) with a static UI; port 5176.

### API surface

`/api/health`, `/api/deps`, `/api/upload`, `/api/thumb/{fid}`,
`/api/pageinfo/{fid}`, `/api/metadata/{fid}`, `/api/run/{tool}`,
`/api/preview/{tool}`, `/api/reveal`, `/api/openfile`, `/api/choose_dir`,
`/api/settings`, `/api/history`.

### Operations and engines

30 tools: PyMuPDF for merge/split/organize/remove/repair fallback/PDF→images/
extract images/text/Markdown/metadata/watermark/page numbers/crop/edit/sign/
redact/compare/flatten; pdf2docx for Word; pdfplumber+openpyxl for Excel;
python-pptx for PPTX; pikepdf for protect/unlock; Ghostscript for compress/PDF-A;
LibreOffice for Office/HTML; ocrmypdf/Tesseract for OCR; Chrome/Edge for HTML.

### Limits, memory, and storage

- `POST /api/upload` does `await uf.read()` on each file with **no application
  size/count cap**; Starlette's own spooling applies.
- `FILES` is an in-memory dict that is never pruned; upload workdirs live under
  the hard-coded `~/Library/Caches/PDF Master/uploads` on every OS.
- `cleanup_uploads()` runs at startup and deletes dirs older than 24 h. It does
  not run continuously.
- Outputs go to `~/Downloads/PDF Master` (settings-configurable) and persist.
  Settings/history persist in `~/Library/Application Support/PDF Master`.
- CPU-bound operations are called synchronously inside async endpoints; they
  block the event loop and have no global concurrency cap. Subprocess operations
  have individual timeouts (OCR 3600 s, Office 600 s, Chrome 180 s).
- Error handling maps ValueError→422, subprocess timeout→504, generic→500; i18n
  messages are Russian by default.
- Security: loopback only; no auth; no CORS middleware; `/api/reveal` and
  `/api/openfile` open arbitrary existing paths; `/api/html_to_pdf` can fetch an
  arbitrary HTTP(S) URL with headless Chrome (SSRF/local-network risk);
  `/api/choose_dir` opens a native dialog on the server host.
- Licence: project MIT; 74 Python distributions include **PyMuPDF AGPL**,
  pikepdf/ocrmypdf MPL, fpdf2/img2pdf LGPL, and 3 unknown. Ghostscript is AGPL
  and not installed.

**Use:** operation semantics and test evidence only. Do not copy its service,
storage model, path-opening endpoints, or AGPL engine into APOS.

## 10. Final position

APOS has enough legally compatible building blocks for a strong first slice:
**pdf-lib + PDF.js in the browser, pdfcpu/qpdf on the local server**. The
AGPL/GPL engines are valuable references but cannot enter the default
distributable build without a recorded decision. No upstream UI or engine was
integrated in Phase 2, and the 43 APOS tools remain planned.
