# APOS — Phase 1 Acquisition Report

**Date:** 22 November 2026
**Scope:** acquire, inspect, install, run, and verify five open-source PDF projects; preserve the existing APOS workspace; build a local development dashboard and launcher.
**Status:** Phase 1 foundation complete. No upstream engine has been integrated into APOS product tools yet.

---

## 1. Existing APOS protection

The existing workspace was inspected before changes:

- Root: `C:\Users\devas\OneDrive\Desktop\APOS`
- Not a Git repository at the root. The five acquired repositories each have
  their own independent `.git` directory.
- Existing APOS application: `apps/apos-web` (React/Vite workspace), `apps/apos-api` (FastAPI status/health service).
- Existing product structure: 15 studios and 43 tools, all honestly marked as
  planned. No tool was presented as available.
- Existing design identity: white/black/red, light/dark/system themes, responsive
  shell, development-only routes.
- A dated pre-flight backup was created at
  `backups/2026-11-22_phase1-preflight/` covering `apps/` source, `scripts/`,
  `docs/`, `packages/`, root `package.json`, `package-lock.json`, and `.gitignore`.
  `node_modules`, virtual environments, build output, and upstream clones were
  excluded to keep the backup small.
- No existing APOS route, studio, tool, or workspace feature was removed.
  Changes were additive or corrective (launcher lifecycle, static-server CSP,
  inventory accuracy, documentation, test scripts); files were edited in place
  rather than replaced wholesale.

**Important correction made during verification:** the pre-existing APOS build
claim was stale. `npm run build` initially failed with a missing `@types/node`.
Running `npm install` repaired the local install, after which typecheck and
production build passed.

---

## 2. Repositories cloned

All five repositories were cloned with real Git history, not ZIP copies. Their
`origin` remotes, branches, commits, `LICENSE`, and `README` files are preserved
under `acquisitions/`.

| Project | Local path | Commit | Branch | Upstream licence | Role |
| --- | --- | --- | --- | --- | --- |
| OffPDF | `acquisitions/offpdf` | `51cb4c4` (2026-10-25) | main | MIT | Tauri desktop PDF utility, 23 tools |
| S-PDF | `acquisitions/s-pdf` | `30624b5` (2026-11-11) | main | MIT | React web + Express API + Python converter, 12 tools |
| PDF Master | `acquisitions/pdf-master` | `2f30324` (2026-08-29) | main | MIT | FastAPI + static UI, 30 tools |
| Parchment | `acquisitions/parchment` | `ef3f023` (2026-03-26) | main | MIT | Static browser-local tools, 16 core + 4 AI pages |
| PDF Toolkit | `acquisitions/pdf-toolkit` | `b21aee4` (2026-08-22) | main | MIT | Single Go binary with pdfcpu, 6 tools |

The repositories remain isolated. Their `package.json`, dependency trees, build
configs, and licences were not merged into APOS, and no Git submodules were used.

A local `.git/info/exclude` entry was added in `pdf-toolkit` for the untracked
`bin/` build artifact so the upstream worktree stays clean. That is local Git
metadata, not an upstream source change.

---

## 3. Machine and toolchain

| Tool | Version / status |
| --- | --- |
| Windows | Windows 11-class PowerShell 7 environment |
| Node.js | v24.21.0 |
| npm | 11.19.0 |
| Python | 3.12.10 |
| Git | 2.55.0.windows.3 |
| Browser | Microsoft Edge (Playwright channel `msedge`) |
| Go | Portable Go 1.27.4 in `tools/go` (used for builds; not on global PATH) |
| Rust / Cargo | **Missing** |
| LibreOffice | **Missing** |
| Tesseract | **Missing** |
| Ghostscript | **Missing** |
| WebView2 | Expected on Windows 11; not independently tested without a Tauri build |

The machine can run every browser/server acquisition. It cannot build the native
Tauri desktop app.

---

## 4. Installation and build results

| Project | Install | Build | Run | Notes |
| --- | --- | --- | --- | --- |
| APOS web | `npm install` (after repair) | **Pass** — 401.32 kB JS, 32.97 kB CSS | 5173 | Typecheck pass |
| APOS API | `.venv` + requirements | Import pass | 8000 | FastAPI status API |
| OffPDF | npm 116 packages | **Pass** — 858.19 kB JS, 50.90 kB CSS | 1420 | Tauri native build **blocked** (no Cargo) |
| S-PDF | npm 382 packages; converter venv | **Pass** — API tsc + web 1.17 MB JS | 5174 / 4000 / 8001 | Converter AGPL |
| PDF Master | 74 pip distributions | Import pass | 5176 | 20 operations verified |
| Parchment | none | n/a | 5175 | Static; CDN + analytics |
| PDF Toolkit | Go modules | **Pass** — 20,954,112-byte binary | 5177 | 6/6 operations verified |

APOS launcher uses hidden wrapper processes on Windows so the dev servers survive
the terminal closing. The supervisor heartbeat is live; status is not simulated.

---

## 5. Local URLs

| Application | URL | State at final verification |
| --- | --- | --- |
| APOS workspace | http://127.0.0.1:5173 | Running |
| APOS API docs | http://127.0.0.1:8000/api/docs | Running |
| S-PDF | http://127.0.0.1:5174 | Running |
| S-PDF API | http://127.0.0.1:4000/health | Running |
| S-PDF converter | http://127.0.0.1:8001/health | Running (AGPL research only) |
| Parchment | http://127.0.0.1:5175 | Running |
| PDF Master | http://127.0.0.1:5176 | Running |
| PDF Toolkit | http://127.0.0.1:5177 | Running |
| OffPDF frontend | http://127.0.0.1:1420 | Running (UI only; native tools blocked) |

---

## 6. Critical findings

1. **PyMuPDF is AGPL-3.0/commercial.** S-PDF's converter and most of PDF Master's
   processing are built on it. They are isolated research installations and must
   not be embedded in a distributable APOS build without a licence decision.
2. **Parchment is not self-contained.** pdf-lib, PDF.js, and JSZip load from
   public CDNs, and every page ships a GoatCounter analytics beacon. APOS's local
   static server blocks the beacon with CSP; CDN dependency remains.
3. **OffPDF cannot execute tools here.** Every operation is a Tauri/Rust command.
   The frontend loads, but there is no native host.
4. **Native prerequisites are missing:** LibreOffice, Ghostscript, Tesseract, and
   Rust. Consequently Word→PDF (S-PDF), compress/PDF-A/OCR/Office (PDF Master)
   are blocked, not silently failing.
5. **PDF Master does not meet APOS storage rules.** It writes outputs to a
   persistent Downloads folder and keeps history/settings. Uploads are cleaned
   after 24 hours, but outputs are not.
6. **Dependency vulnerabilities exist upstream.** S-PDF's production npm tree has
   10 advisories (1 critical, 3 high, 6 moderate); OffPDF has 2 moderate
   react-router advisories. They were not silently upgraded.
7. **Parchment Protect uses RC4-128.** It is a legacy, weak design and must not
   be presented as modern encryption.

---

## 7. Security and privacy observations

- All dev servers bind to `127.0.0.1`; no service is exposed on the LAN.
- APOS has no document-upload endpoint in Phase 1. The only APOS API endpoints
  are health and local development status/log tails.
- S-PDF stores uploads in memory; its converter uses per-request temp directories.
- PDF Master stores uploads under a hard-coded macOS-style cache path and keeps
  outputs/history. This is documented, not hidden.
- PDF Toolkit and PDF Master expose local "open/reveal" actions. They are
  loopback-only and should not be exposed remotely.
- The Parchment static server blocks the GoatCounter beacon, path traversal, and
  framing; it adds `nosniff` and a restrictive permissions policy.
- No secrets or `.env` files were found in the workspace or clones. No document
  content was sent to a third-party AI service during testing.

---

## 8. What was deliberately not done

- No upstream code was rewritten, rebranded, or merged into APOS.
- No AGPL engine was wired into APOS product tools.
- No fake APOS tool was marked available.
- No database, Redis, cloud storage, or user account system was introduced.
- No mass dependency upgrades were applied to fix upstream advisories.
- No AI/OCR model was downloaded for testing.

---

## 9. Evidence

- Repository inventory: `docs/REPOSITORY_INVENTORY.md` and `docs/repository-inventory/`
- Licence audit: `docs/LICENSE_AUDIT.md` and `docs/licenses/`
- Dependency audit: `docs/DEPENDENCY_AUDIT.md`
- Setup: `docs/LOCAL_SETUP_GUIDE.md`
- Commands: `docs/DEVELOPMENT_COMMANDS.md`
- Architecture: `docs/ARCHITECTURE_OVERVIEW.md`
- Responsive tests: `docs/RESPONSIVE_TEST_REPORT.md`
- PDF tests: `docs/PDF_FUNCTIONALITY_TEST_REPORT.md`
- Completion: `docs/PHASE_1_COMPLETION_REPORT.md`
