# APOS — Local Setup Guide

This guide reproduces the Phase 1 environment on Windows. The repository is
already installed in this workspace; the commands below are for setup from a
clean checkout or for repairing a workspace.

## 1. Prerequisites

Required:

- Node.js 20+ (verified with v24.21.0) and npm 11+
- Python 3.10+ (verified with 3.12.10)
- Git
- A Chromium-based browser (Edge or Chrome) for PDF Toolkit and the browser tests

Optional, needed only for specific operations:

- Rust 1.85+ and Cargo — OffPDF Tauri build
- LibreOffice — Word/Office → PDF (S-PDF, PDF Master)
- Tesseract + ocrmypdf — OCR (PDF Master)
- Ghostscript — PDF Master compress / PDF-A
- Go 1.25+ — rebuilding PDF Toolkit (a portable toolchain exists in `tools/go`)

The current machine does **not** have Rust, LibreOffice, Tesseract, or
Ghostscript. That is why some operations are documented as blocked.

## 2. APOS workspace

```powershell
cd C:\Users\devas\OneDrive\Desktop\APOS
npm install
npm run typecheck
npm run build
```

The API has its own virtual environment:

```powershell
cd apps\apos-api
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
cd ..\..
```

Start everything:

```powershell
npm run dev:all
```

This supervises all nine processes in the current terminal. Press Ctrl+C to stop
them. Open http://127.0.0.1:5173.

If the terminal cannot stay open, use the optional Windows background mode:

```powershell
npm run dev:all:background
npm run status
npm run dev:all:background:status
npm run stop:all
```

Background mode starts the same launcher in a hidden process, writes logs to
`.apos/logs/launcher.out.log` and `.apos/logs/launcher.err.log`, and does **not**
install a service or scheduled task. `npm run stop:all` stops the supervisor and
the apps.

## 3. Per-project setup

### OffPDF — `acquisitions/offpdf`

```powershell
cd acquisitions\offpdf
npm install
npm run build
npm run dev            # UI on 127.0.0.1:1420
# Native build, requires Rust:
npm run tauri:dev
```

Current result: frontend pass; Tauri fails with
`cargo metadata: program not found`. All PDF operations are native Tauri
commands, so the browser UI is for inspection only.

### S-PDF — `acquisitions/s-pdf`

```powershell
cd acquisitions\s-pdf
npm install
npm run build
npm run dev:api        # 127.0.0.1:4000
npm run dev:web        # web UI, launcher uses 127.0.0.1:5174
```

Converter (optional, AGPL research only):

```powershell
cd services\converter
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Environment variables for the API:

```powershell
$env:PORT = "4000"
$env:CORS_ORIGIN = "http://127.0.0.1:5174"
$env:CONVERTER_URL = "http://127.0.0.1:8001"
$env:MAX_FILE_SIZE_MB = "100"
$env:MAX_FILES = "30"
```

Word→PDF needs LibreOffice, which is missing and returns 503.

### PDF Master — `acquisitions/pdf-master`

```powershell
cd acquisitions\pdf-master
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -c "import app.main"
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 5176
```

Open http://127.0.0.1:5176. Compress/PDF-A need Ghostscript; OCR needs Tesseract;
Office/HTML need LibreOffice. Uploads live under the hard-coded
`~/Library/Caches/PDF Master/uploads` path and outputs under
`~/Downloads/PDF Master`. This upstream storage behaviour is not APOS-compliant.

### Parchment — `acquisitions/parchment`

No install or build.

```powershell
cd C:\Users\devas\OneDrive\Desktop\APOS
node scripts\development\static-server.mjs acquisitions\parchment 5175
```

The server blocks the upstream GoatCounter beacon with CSP and adds
`nosniff`, `no-referrer`, frame denial, and a permissions policy. Internet access
is still needed for pdf-lib/PDF.js/JSZip from CDNs.

### PDF Toolkit — `acquisitions/pdf-toolkit`

The launcher already runs the built binary. To rebuild:

```powershell
$root = "C:\Users\devas\OneDrive\Desktop\APOS"
$env:GOPATH = "$root\tools\gopath"
$env:GOCACHE = "$root\tools\gocache"
$env:PATH = "$root\tools\go\bin;$env:PATH"
cd acquisitions\pdf-toolkit
go build -o "$root\.apos\build\pdf-toolkit.exe" ./cmd/pdf-toolkit
```

Run manually:

```powershell
$env:SECUREXE_HOSTED = "1"
.\bin\pdf-toolkit.exe -port 5177 -output ..\..\.apos\output\pdf-toolkit
```

`SECUREXE_HOSTED=1` suppresses the automatic Chromium window. The binary exits
after 30 minutes of inactivity (upstream behaviour).

## 4. Ports

| Port | Service |
| ---: | --- |
| 5173 | APOS web |
| 5174 | S-PDF web |
| 5175 | Parchment |
| 5176 | PDF Master |
| 5177 | PDF Toolkit |
| 8000 | APOS API |
| 8001 | S-PDF converter |
| 4000 | S-PDF Express API |
| 1420 | OffPDF frontend |

All services bind to `127.0.0.1`, not `0.0.0.0`.

## 5. Where to edit

| What | Location |
| --- | --- |
| APOS shell, studios, tools, dev dashboard | `apps/apos-web/src` |
| APOS API | `apps/apos-api/app` |
| Launcher/process registry | `scripts/development/launcher.mjs`, `projects.mjs` |
| Parchment server policy | `scripts/development/static-server.mjs` |
| OffPDF UI | `acquisitions/offpdf/src` |
| OffPDF Rust engine | `acquisitions/offpdf/src-tauri/src` |
| S-PDF web/API/converter | `acquisitions/s-pdf/apps`, `services` |
| PDF Master server/UI | `acquisitions/pdf-master/app`, `static` |
| Parchment pages | `acquisitions/parchment/*.html` |
| PDF Toolkit Go server/UI | `acquisitions/pdf-toolkit/internal`, `web` |

Upstream repositories keep their own Git history. Do not merge their
`package.json` files into APOS or rebrand their source.

## 6. Stop and troubleshoot

```powershell
npm run status
npm run stop:all
npm run logs
npm run logs -- s-pdf-api
```

If a service is "running" but unhealthy, inspect `.apos/logs/<id>.log`. If a port
is occupied by an unrelated process, the launcher refuses to start rather than
kill it. If a stale PID file remains, the launcher reports `stopped` and shows no
PID rather than pretending it is alive.

Common blockers:

- `cargo metadata: program not found` — install Rust for OffPDF.
- HTTP 503 on Word→PDF — install LibreOffice.
- HTTP 422 on PDF Master compress — install Ghostscript.
- OCR unavailable — install Tesseract/ocrmypdf.
- Parchment tools fail to load — CDN access is blocked; mirror libraries locally.

## 7. Verification commands

```powershell
npm run verify          # repositories, installs, services, API, docs, security
npm run verify:browser  # responsive, themes, dashboard, Parchment operations
npm run test:pdf        # API/engine PDF operations
npm run audit:licenses  # regenerate Node + Python licence reports
```

Reports are written under `docs/verification/`.
