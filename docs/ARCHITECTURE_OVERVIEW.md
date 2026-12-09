# APOS - Architecture Overview (Phase 1)

> **Historical Phase 1 document.** The counts and endpoint lists below describe the Phase 1 foundation (43 tools), not the current post-P3.2A build (55 tools: 50 Available, 1 Conditional, 4 Planned). Current architecture and status are recorded in `docs/APOS_MASTER_CURRENT_STATE_AUDIT.md`, `docs/APOS_MASTER_FEATURE_COMPLETION_TRACKER.md` and `docs/APOS_MASTER_COMPLETION_ROADMAP.md`.

## 1. Product boundary

APOS is **Advanced Professional Office Suite**, an independent product. The five
acquired repositories are research sources under `acquisitions/`, not APOS
modules. No upstream UI was rebranded and no upstream engine is exposed as an
APOS tool in Phase 1.

```text
APOS/                                  independent product workspace
├── apps/
│   ├── apos-web/                      React + Vite + TypeScript + Tailwind 4
│   └── apos-api/                      FastAPI local status/health service
├── acquisitions/                      five independent Git repositories
│   ├── offpdf/                        Tauri/Rust desktop (blocked here)
│   ├── s-pdf/                         React + Express + Python converter
│   ├── pdf-master/                    FastAPI + static UI
│   ├── parchment/                     static browser-local tools
│   └── pdf-toolkit/                   Go binary + pdfcpu
├── scripts/
│   ├── development/                   launcher, registry, hidden spawn, static server
│   ├── setup/                         setup doctor
│   └── verification/                  licence, PDF, browser, environment checks
├── docs/                              reports, inventories, licences
├── packages/                          reserved for shared code (empty in Phase 1)
├── backups/                           pre-flight backup
└── package.json                       workspace root + command entry points
```

## 2. APOS frontend

- React 19 + TypeScript + Vite 6.
- React Router 7 routes:
  - `/` overview
  - `/tools`, `/tools/:toolId`
  - `/studios`, `/studios/:studioId`
  - `/development/{projects,dashboard,inventory,licenses,builds}` (dev-gated)
- Tailwind CSS 4 with a custom token layer:
  - light: white, near-black text, red accent
  - dark: near-black surfaces, white text, red accent
  - `light`, `dark`, `system` persisted in LocalStorage
- Responsive shell:
  - desktop: fixed collapsible sidebar
  - tablet/mobile: drawer and bottom navigation
  - viewports tested from 360 px to 1920 px
- Tool directory: 43 tools across 15 studios. Status is data-driven:
  **18 Available, 1 Conditional, 24 Planned** after Phase 5.
- Phase 3 tools run browser-locally with pdf-lib/PDF.js in Web Workers.
- Phase 4 conversion tools are lazy-loaded per tool. Browser tools use PDF.js,
  Canvas, pdfmake and pdf-lib; server-backed conversion tools use the local APOS
  service with explicit disclosure.
- Phase 5 editor/organizer tools are browser-local and share a pdf-lib worker
  processor, coordinate utility and bounded undo history.
- Upstream references remain traceability records, not embedded applications.
- Development mode is explicit (`apos.devMode`), defaults on in a Vite dev build,
  and gates all developer surfaces.

## 3. APOS API

`apps/apos-api` is a loopback-only FastAPI service:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Liveness |
| `GET /api/dev/status` | Read `.apos/dev-status.json` |
| `GET /api/dev/projects` | Project subset of the registry |
| `GET /api/dev/logs/{process_id}` | Safe tail of a registered log file |
| `GET /api/convert/capabilities` | Conversion engines, limits, LibreOffice state |
| `POST /api/convert/pdf-to-word` | Editable DOCX |
| `POST /api/convert/pdf-to-excel` | Editable XLSX |
| `POST /api/convert/pdf-to-powerpoint` | Editable PPTX |
| `POST /api/convert/office-to-pdf` | Conditional LibreOffice adapter |
| `GET /api/convert/download/{job}/{token}` | Single-use output download |
| `GET /api/convert/status` | In-memory job count |

Conversion uploads are bounded, signature-validated and written to isolated
temporary directories. There is no database. CORS is restricted to local APOS
origins; conversion methods are POST/GET/OPTIONS only.

## 4. Development launcher

`scripts/development/launcher.mjs` is the single source of truth for process
state.

- Registry: `scripts/development/projects.mjs` defines projects, processes,
  ports, working directories, commands, health URLs, and optional notes.
- One OS process per entry, with a merged log at `.apos/logs/<id>.log`.
- Health checks use real HTTP requests. Port conflicts are detected by connecting
  to `127.0.0.1`; the launcher never kills an unknown port owner.
- Status file is written atomically to `.apos/dev-status.json`.
- A referenced heartbeat keeps the supervisor alive; a separate monitor keeps
  background/detached status fresh.
- Windows child launch path uses `Start-Process -WindowStyle Hidden` plus a
  wrapper (`run-logged.mjs`) so dev servers survive console closure and still
  have a single log and a killable process tree.
- `stop:all` uses `taskkill /T /F` (Windows) and also stops the monitor/supervisor.

## 5. No-database, local-first processing design

- No PostgreSQL, MySQL, MongoDB, SQLite, Redis, or persistent job database.
- No mandatory account or login.
- No permanent storage of uploaded user documents.
- Browser-side processing is the default where technically appropriate.
- Server conversion uses isolated temporary workspaces, immediate input deletion,
  single-use download tokens and a 10-minute output TTL.
- Job tracking is in memory only (process-local; one Uvicorn worker).
- Original files are never overwritten.
- No external AI/cloud conversion call is implemented or enabled.
- Office to PDF is conditional on a locally installed LibreOffice and an explicit
  enable flag.

Current processing split:

| Layer | Tools |
| --- | --- |
| Browser-local | Merge, Split, Rotate, Extract, Page Count, Metadata, PDF→Images, Images→PDF, Markdown→PDF, Edit PDF Text, Watermark, Page Numbers, Reorder, N-up, Crop |
| Local APOS service | PDF→Word, PDF→Excel, PDF→PowerPoint |
| Conditional local service | Office→PDF (LibreOffice absent) |

The acquired apps were inspected against these rules:

| Project | Storage behaviour | APOS status |
| --- | --- | --- |
| OffPDF | Local filesystem, temp cleanup commands | Compatible direction; Rust build blocked |
| S-PDF | In-memory uploads; converter temp dirs | Closest fit for web processing |
| PDF Master | Upload cache 24h; persistent outputs/history | Does not meet APOS rules yet |
| Parchment | Browser memory + third-party CDN/analytics | Needs local mirror and analytics removal |
| PDF Toolkit | Temp job dirs; output dir | Compatible; needs resource limits |

## 6. Security architecture (current)

- Loopback binding only for every service.
- No secrets in the repository; `.env` files are gitignored.
- Parchment static server: CSP, `nosniff`, `no-referrer`, frame denial,
  path-traversal rejection, GET/HEAD only.
- APOS API: uploads are signature-validated, size/page bounded, rate limited,
  concurrency limited and time-limited; CORS is explicit; logs never contain
  document content.
- Conversion outputs live in isolated temp directories, are downloaded with a
  single-use token, and are deleted after download/TTL.
- Markdown rendering disables raw HTML and external images; unsafe link schemes
  are not linked.
- Spreadsheet conversion forces formula-like text to string cells.
- Launcher: explicit command arrays, no shell interpolation of user documents,
  tracked PIDs, no killing of untracked ports.
- The Office adapter is disabled unless LibreOffice is installed, reviewed and
  explicitly enabled.
- No production HTTPS/CSP is configured yet; these remain deployment hardening
  items.

## 7. Licensing architecture

- Upstream repositories remain independent and retain their licences.
- No AGPL/GPL engine is bundled into APOS.
- Phase 3 uses pdf-lib (MIT), PDF.js (Apache-2.0) and fflate (MIT).
- Phase 4 adds MIT/BSD/Apache-2.0 Python and browser libraries; see
  `docs/CONVERSION_LICENSE_AUDIT.md`.
- Phase 5 adds no new dependency; it reuses pdf-lib/PDF.js.
- LibreOffice (MPL-2.0) is not bundled and remains conditional.
- PyMuPDF, MuPDF, pdf2docx, Ghostscript and Poppler are prohibited and absent.
- No external commercial conversion API is used.

## 8. Testing architecture

| Layer | Tool | Evidence |
| --- | --- | --- |
| TypeScript | `tsc -b --noEmit` | build/typecheck pass |
| Frontend build | Vite | production build pass |
| Environment | `scripts/verification/verify.mjs` | repo/install/service/API/docs checks |
| Responsive/UI | Playwright + Edge | 9 widths, themes, counts, dashboard |
| Browser PDF | Playwright | Parchment merge/extract/rotate/protect |
| Phase 3 tools | `phase3-tools-check.mjs` | 138/138 checks |
| Phase 4 conversion | `phase4-tools-check.mjs` | 175/175 checks, reopened outputs |
| Phase 5 editor | `phase5-tools-check.mjs` | 152/152 checks, boxes/order/rotation reopened |
| Phase 5 security | `phase5-security-check.mjs` | 24/24 browser-local checks |
| Conversion API | pytest | 18/18 tests |
| Conversion security | `phase4-security-check.mjs` + pytest | 13/13 browser checks + API abuse tests |
| Licences | Node/Python audit scripts | raw JSON + reports |
| Go | `go vet`, `go test`, `go build` | clean build, no upstream tests |

## 9. Current boundary and next phase

Phases 1–4 are complete: foundation, tool intelligence, six native PDF tools, and
the conversion studio.

Phase 5 (PDF Editor and Organizer) is complete. Phase 6 has not started. Before
it begins:

1. Preserve the 43-tool directory and current 18 Available / 1 Conditional / 24
   Planned status.
2. Keep the Office adapter disabled until its documented activation gate passes.
3. Reuse the shared conversion/job/security contracts instead of duplicating
   upload systems.
4. Add new operations only with real output validation and cleanup tests.
5. Do not mark a tool Available based on UI completion alone.
