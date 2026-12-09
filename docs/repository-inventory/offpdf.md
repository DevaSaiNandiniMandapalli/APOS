# Repository inventory — OffPDF

- **Repository:** https://github.com/McanKul/offpdf.git
- **Local path:** `acquisitions/offpdf`
- **Commit:** `51cb4c48e01eb85a43d55944e4af9227d5252858` (`main`, 2026-10-25)
- **Licence:** MIT (`LICENSE` preserved)
- **Purpose:** offline-first Tauri desktop PDF utility.
- **Observed tool count:** 23
- **Local status:** Vite frontend builds and serves on port 1420; **no PDF tool is executable** because the Rust/Tauri backend cannot be built on this machine.

## Technology and structure

| Area | Details |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 5, PDF.js, Zustand |
| Desktop shell | Tauri 2, Rust 1.85+, WebView2 |
| PDF engine | Rust (`lopdf`, `flate2`, `image`, `heif-rs`), PDF.js for rendering |
| Package manager | npm with `package-lock.json` |
| Frontend entry | `src/main.tsx` |
| Router/shell | `src/App.tsx` |
| Tool registry | `src/lib/tools.ts` (23 entries) |
| Rust commands | `src-tauri/src/lib.rs` and `src-tauri/src/pdf_engine/` |
| Tauri config | `src-tauri/tauri.conf.json` |
| Build output | `dist/` (frontend), `src-tauri/target/` (native, absent) |

The frontend is large: 444 source files / ~118,752 lines including tests and the
Rust engine. The Rust worktree reports `src-tauri/Cargo.toml` as modified, but
the blob hash matches HEAD; this is a CRLF/LF normalisation artifact, not a
source change.

## Tools (all blocked here)

Merge PDFs, Split PDF, Organize pages, Page numbers, Watermark, Crop pages,
Stamp/Sign, Edit PDF, Poster/tile print, N-up/Booklet, Compare, Compress, Repair,
Protect, Unlock, OCR, Images to PDF, Office to PDF, PDF to Office, Text export,
Metadata, PDF/A, Blank page removal.

Each is a Tauri IPC command implemented in Rust. The browser UI will load, but
calling a tool fails without the Tauri host. See the combined matrix for each
tool's source path and engine.

## External requirements

- Rust 1.85+ and Cargo (missing).
- WebView2 runtime on Windows (present on typical Windows 11).
- Bundled resources for OCR/Office/PDF-A paths (`tesseract/`, `libreoffice/`,
  binaries) — not verified because the native build is absent.
- No network service is required. OffPDF describes itself as offline-only and no
  telemetry was found in source.
- Environment variables: `TAURI_DEV_HOST`, `TAURI_ENV_*`, `VITE_*` (build-time).

## Storage and privacy

- Documents are opened through native dialogs and processed on the local
  filesystem via Tauri commands. File paths cross IPC, not document bytes.
- Temporary work is managed by the Rust engine; `clear_temp_files` and
  `get_temp_dir` commands exist.
- No upload endpoint, no cloud account, no analytics found in source.
- The Tauri CSP restricts scripts to self and IPC; `withGlobalTauri` is false.

## Build and run

```powershell
cd acquisitions/offpdf
npm install
npm run build          # PASSED: Vite 5.4.21, 858.19 kB JS + 50.90 kB CSS
npm run dev            # Vite UI only on 127.0.0.1:1420
npm run tauri:dev      # BLOCKED: cargo metadata: program not found
```

APOS launcher target: `npm run dev:offpdf` (UI inspection only).

## Verification

- Frontend build: pass.
- Frontend HTTP: pass (200).
- Tauri build: fail — Rust toolchain missing.
- PDF operations: **not tested/not runnable**.
- Licence: npm tree is permissive (115 permissive + 1 CC-BY-4.0 data package).
  Phase 2 audited 596 Cargo.lock crates: 588 permissive / 8 weak / 0 strong /
  0 unresolved. Native Poppler (GPL-2.0+) and x265 (GPL/commercial) remain
  distribution blockers; libheif/libde265 are LGPL. See
  `docs/OFFPDF_RUST_ENGINE_ANALYSIS.md` and `docs/licenses/offpdf-rust.md`.

## Known risks and gaps

- No Rust audit or native build. Do not claim any OffPDF operation works in APOS.
- The repository is large and includes vendored native HEIF support; audit
  libheif and bundled codecs before distribution.
- The browser-only UI can mislead a user into thinking tools are functional;
  APOS must keep OffPDF labelled as a blocked research source.
