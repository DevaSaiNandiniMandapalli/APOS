# Repository inventory — PDF Master

- **Repository:** https://github.com/theamir29/pdf-master.git
- **Local path:** `acquisitions/pdf-master`
- **Commit:** `2f30324c36b6696c015b8560745a3f088b02a4e3` (`main`, 2026-08-29)
- **Licence:** MIT (`LICENSE` preserved)
- **Purpose:** local FastAPI + static UI PDF workbench (30 tools).
- **Observed tool count:** 30
- **Local status:** FastAPI + static UI on `127.0.0.1:5176`. 20 operations
  verified; 5 need missing native binaries; 5 interactive operations unverified.

## Technology and structure

| Area | Details |
| --- | --- |
| Server | Python 3.12, FastAPI, Uvicorn |
| UI | Static HTML/CSS/JS (`static/index.html`, `static/app.js`) |
| Engines | PyMuPDF, pikepdf, pdf2docx, pdfplumber, python-pptx, Pillow, img2pdf, pymupdf4llm |
| Package manager | pip (`requirements.txt`), local `.venv` |
| API entry | `app/main.py` |
| Operations | `app/ops.py` |
| Config/storage | `app/config.py` |
| Desktop shell | `desktop.py` (pywebview) |
| Bind address | `127.0.0.1` only |

## API endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /` | Static UI |
| `GET /api/health` | Health |
| `GET /api/deps` | Detected native engines |
| `POST /api/upload` | Register uploaded files |
| `GET /api/thumb/{fid}` | Page thumbnail |
| `GET /api/pageinfo/{fid}` | Page info |
| `GET /api/metadata/{fid}` | Metadata |
| `POST /api/run/{tool}` | Run a tool and write outputs |
| `POST /api/preview/{tool}` | Run into a temporary preview directory |
| `POST /api/reveal` | Open a folder (native) |
| `POST /api/openfile` | Open a file (native) |
| `POST /api/choose_dir` | Native directory picker |
| `GET/POST /api/settings` | Persistent settings |
| `GET/DELETE /api/history` | Persistent history |

## Tools

**Verified (20):** merge, split, remove_pages, organize, repair, rotate,
images_to_pdf, pdf_to_images, pdf_to_text, pdf_to_markdown, pdf_to_word,
pdf_to_excel, pdf_to_pptx, page_numbers, watermark, metadata, flatten, compare,
protect, unlock.

**Needs binary (5):** compress (Ghostscript), ocr (Tesseract/ocrmypdf),
office_to_pdf (LibreOffice), html_to_pdf (LibreOffice), pdf_to_pdfa
(Ghostscript).

**Runs, unverified (5):** extract_images (fixture has no images), crop, edit,
sign, redact (interactive asset/selection workflows).

See the combined matrix for exact source paths and engines.

## Storage, cleanup, and privacy

- Hard-coded macOS-style cache path on every platform:
  `~/Library/Caches/PDF Master/uploads` (creates that directory on Windows too).
- `cleanup_uploads()` removes upload workdirs older than 24 hours; it is called at
  startup, not continuously.
- Outputs are written to `~/Downloads/PDF Master` by default (configurable) and
  are **not deleted automatically**. History/settings persist in
  `~/Library/Application Support/PDF Master`.
- This does **not** satisfy APOS's "no permanent document storage" rule. The
  upstream app must be run only as an isolated research tool until its output and
  history behaviour is changed in a future adapter.
- No telemetry or external API calls found; all requests are same-origin.
- Native open/reveal endpoints accept paths from the client; loopback binding is
  the main mitigation. Treat as local-only.

## Environment variables

No required environment variables. Detection uses `PATH` for Ghostscript,
LibreOffice, Tesseract, and fonts. Settings are stored in a local JSON file.

## Build and run

```powershell
cd acquisitions/pdf-master
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -c "import app.main"
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 5176
```

APOS launcher target: `npm run dev:pdf-master`.

## Verification

- `pip check`: no broken requirements.
- Import smoke: pass.
- 20 API operations passed; 2 expected-binary failures were explicitly blocked
  (compress/Ghostscript) and no false passes.
- `pdf_to_word`, `pdf_to_excel`, `pdf_to_pptx`, `pdf_to_markdown` all produced
  output; PDF→Markdown took ~8 seconds on the fixture.
- Compare produced a raster diff PDF.
- Protect/unlock used the test password `apos-test-123`.

## Licence and security findings

- Project MIT; 74 Python distributions: 66 permissive, 4 weak-copyleft, 1 strong
  copyleft (**PyMuPDF AGPL-3.0/commercial**), 3 unknown.
- `pymupdf4llm` and `pymupdf_layout` have no licence metadata but are Artifex
  packages built on PyMuPDF; treat as AGPL/commercial.
- `ocrmypdf` MPL-2.0 also needs Tesseract and, for some paths, Ghostscript
  (AGPL).
- `pikepdf` MPL-2.0; `fpdf2`/`img2pdf` LGPL-3.0; review before static bundling.
- Do not embed this project in a distributable APOS build without resolving the
  PyMuPDF licence or isolating it behind a separately distributed service.
