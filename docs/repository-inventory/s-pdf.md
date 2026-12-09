# Repository inventory — S-PDF

- **Repository:** https://github.com/KibouAkari/S-PDF.git
- **Local path:** `acquisitions/s-pdf`
- **Commit:** `30624b536a7df4425e4699ef1ab98f31cb5f8b18` (`main`, 2026-11-11)
- **Licence:** MIT (`LICENSE` preserved)
- **Purpose:** self-hosted PDF platform with React web app, Express API, and an
  optional Python converter.
- **Observed tool count:** 12
- **Local status:** web on `127.0.0.1:5174`, Express API on `127.0.0.1:4000`,
  converter on `127.0.0.1:8001`. 11 operations verified; Word→PDF blocked.

## Technology and structure

| Area | Details |
| --- | --- |
| Web | React 19, TypeScript, Vite 8, Tailwind 4, pdf-lib, PDF.js, fabric |
| API | Express 5, TypeScript, multer, pdf-lib, archiver |
| Converter | Python 3.12, FastAPI, PyMuPDF, pdf2docx |
| Package managers | npm workspaces + Python venv (`services/converter/.venv`) |
| Web entry | `apps/web/src/main.tsx` |
| API entry | `apps/api/src/index.ts` |
| API routes | `apps/api/src/routes/{organize,enhance,utility,edit,convert}.ts` |
| Converter entry | `services/converter/main.py` |
| Tests | `tests/` directory in the repository |
| Config | `apps/api/src/config.ts`; converter `upload_limits.py` |

## Tools

| Tool | Route | Engine | Verified |
| --- | --- | --- | --- |
| PDF info | `POST /api/pdf/info` | pdf-lib | Yes |
| Organize / merge / extract | `POST /api/pdf/organize` | pdf-lib | Yes |
| Split | `POST /api/pdf/split` | pdf-lib + archiver | Yes |
| Watermark | `POST /api/pdf/watermark` | pdf-lib | Yes |
| Page numbers | `POST /api/pdf/page-numbers` | pdf-lib | Yes |
| Images to PDF | `POST /api/pdf/images-to-pdf` | pdf-lib | Yes |
| Read page content | `POST /api/pdf/content` | PyMuPDF via converter | Yes |
| Edit / annotate | `POST /api/pdf/edit` | pdf-lib (or converter for source objects) | Yes |
| PDF to Word | `POST /api/convert/pdf-to-word` | pdf2docx + PyMuPDF | Yes |
| PDF to images | `POST /api/convert/pdf-to-images` | PyMuPDF | Yes |
| Compress | `POST /api/convert/compress` | PyMuPDF | Yes |
| Word to PDF | `POST /api/convert/word-to-pdf` | LibreOffice | **Blocked** (503; LibreOffice missing) |

The web UI additionally exposes editor, OCR placeholders, and conversion pages;
the API routes above are the tested surface.

## Storage and file handling

- Node API uses `multer.memoryStorage()`: files never touch disk in the Node
  process.
- Limits: `MAX_FILE_SIZE_MB` (default 100) and `MAX_FILES` (default 30).
- Allowed MIME types: PDF, PNG, JPEG, WebP, DOC, DOCX.
- The converter writes to Python `tempfile.TemporaryDirectory()` per request and
  reads the output before cleanup.
- No database. No accounts. No telemetry found. The only service-to-service call
  is Express → localhost converter (`CONVERTER_URL`).
- CORS defaults to `http://localhost:5173`; the APOS launcher sets
  `CORS_ORIGIN=http://127.0.0.1:5174` for the local app.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | 4000 | Express API port |
| `CONVERTER_URL` | `http://127.0.0.1:8001` | Python converter base URL |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed web origin |
| `MAX_FILE_SIZE_MB` | 100 | Upload limit |
| `MAX_FILES` | 30 | Multi-file limit |

The converter has its own upload limit; no secrets are required.

## Build and run

```powershell
cd acquisitions/s-pdf
npm install
npm run build                    # PASSED: API tsc + web Vite build
npm run dev:api                  # Express on 4000
npm run dev:web                  # Vite on 5173 by default (launcher uses 5174)
cd services/converter
.venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

APOS launcher targets: `npm run dev:s-pdf` (all three processes).

## Verification

- Build: pass (API + web).
- 11 API/converter operations passed against generated fixtures.
- Word→PDF correctly returns 503 without LibreOffice.
- Licence: project MIT. npm tree has 4 MPL-2.0 `lightningcss` build packages.
  **PyMuPDF is AGPL-3.0/commercial** and pdf2docx depends on it. The converter is
  research-only and must not be bundled into distributable APOS without a
  licensing decision.

## Security findings

- `npm audit --omit=dev` reports **10 vulnerabilities** (1 critical, 3 high,
  6 moderate), including `proxy-addr` IP spoofing (critical) and `body-parser`
  DoS (high). Updates are upstream decisions; do not silently upgrade.
- No authentication; the app is designed for self-hosting behind a trusted
  network. APOS binds it to loopback for local research.
- The converter declares permissive CORS `*`. Keep it loopback-only.
- Uploaded buffers are bounded but PDF parsing is still untrusted input; fuzzing
  and resource limits belong to the future APOS engine adapter.

## Known limitations

- AGPL PyMuPDF is the central integration blocker.
- Word→PDF needs LibreOffice (absent).
- The converter's Office path is heavier than the pdf-lib path and not suitable
  for a browser-first APOS default.
- The project has no database, which matches APOS's constraints, but its upload
  and job handling are request-scoped rather than a reusable batch engine.
