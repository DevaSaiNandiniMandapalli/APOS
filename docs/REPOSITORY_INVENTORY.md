# APOS — Repository Inventory (combined)

This is the top-level inventory of the five acquired repositories. Detailed
per-project files are in `docs/repository-inventory/`, and the complete 87-row
tool comparison is in `docs/repository-inventory/tool-matrix.md`.

## Acquisitions at a glance

| Project | Local path | Commit | Stack | Tools observed | Verified | Local URL | Licence status |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| OffPDF | `acquisitions/offpdf` | `51cb4c4` | Tauri 2, Rust, React 18, PDF.js | 23 | 0 | :1420 (UI) | MIT; Rust crates unaudited |
| S-PDF | `acquisitions/s-pdf` | `30624b5` | React 19, Express 5, FastAPI, pdf-lib, PyMuPDF | 12 | 11 | :5174 / :4000 / :8001 | MIT; AGPL converter |
| PDF Master | `acquisitions/pdf-master` | `2f30324` | FastAPI, PyMuPDF, pikepdf, pdf2docx | 30 | 20 | :5176 | MIT; AGPL engine |
| Parchment | `acquisitions/parchment` | `ef3f023` | HTML/JS, pdf-lib, PDF.js via CDN | 16 (+4 AI) | 4 | :5175 | MIT; privacy/CDN review |
| PDF Toolkit | `acquisitions/pdf-toolkit` | `b21aee4` | Go, pdfcpu | 6 | 6 | :5177 | MIT; permissive deps |

**Verified** means an operation was actually executed against a generated
fixture and produced the expected output. Interface presence is not counted.

## Repository details

### OffPDF

- Desktop-only PDF utility. 23 navigable tools, all implemented as Tauri IPC
  commands in Rust.
- Frontend builds and serves; native build is blocked because Rust/Cargo is not
  installed (`cargo metadata: program not found`).
- No telemetry or network calls found. Local filesystem processing.
- Primary entry points: `src/main.tsx`, `src/lib/tools.ts`, `src-tauri/src/lib.rs`,
  `src-tauri/tauri.conf.json`.
- Detailed inventory: `docs/repository-inventory/offpdf.md`.

### S-PDF

- React web app + Express API + optional Python converter.
- 12 tools/endpoints. 11 verified; Word→PDF blocked without LibreOffice.
- Node API uses in-memory multer storage. Converter uses per-request temp dirs.
- AGPL PyMuPDF in the converter; isolated for research.
- npm audit: 10 vulnerabilities (1 critical, 3 high, 6 moderate).
- Detailed inventory: `docs/repository-inventory/s-pdf.md`.

### PDF Master

- FastAPI server with a large static UI. 30 tools.
- 20 verified; 5 need missing native engines; 5 interactive tools unverified.
- Hard-coded macOS-style cache path; uploads cleaned after 24h at startup;
  outputs/history persist. Not APOS-compliant storage yet.
- PyMuPDF AGPL; several weak-copyleft Python packages.
- Detailed inventory: `docs/repository-inventory/pdf-master.md`.

### Parchment

- Static browser-local tools. 16 navigable core tools + 4 AI pages.
- 4 operations verified in a real browser (merge, extract, rotate, protect).
- Libraries are not vendored: loaded from unpkg/cdnjs. GoatCounter analytics is
  present upstream and blocked by APOS's CSP.
- Protect uses RC4-128; Unlock/Compress can rasterize and lose text.
- Detailed inventory: `docs/repository-inventory/parchment.md`.

### PDF Toolkit

- Single Go binary with pdfcpu embedded; 6 operations, all verified.
- Go modules are permissive (Apache-2.0/BSD/MIT). `go vet` clean; upstream has no
  test files.
- Loopback-only server with local open/reveal endpoints.
- Detailed inventory: `docs/repository-inventory/pdf-toolkit.md`.

## Tool count summary

| Project | Observed | Verified | Runs, unverified | Needs binary | Blocked |
| --- | ---: | ---: | ---: | ---: | ---: |
| OffPDF | 23 | 0 | 0 | 0 | 23 |
| S-PDF | 12 | 11 | 0 | 1 | 0 |
| PDF Master | 30 | 20 | 5 | 5 | 0 |
| Parchment | 16 | 4 | 12 | 0 | 0 |
| PDF Toolkit | 6 | 6 | 0 | 0 | 0 |
| **Total** | **87** | **41** | **17** | **6** | **23** |

The 87 acquisition tools are **not** added to APOS's 43-tool product directory.
APOS product counts remain 15 studios / 43 planned tools until actual APOS
implementations exist.

## Attribution and history

Every clone retains `.git`, `LICENSE`, `README`, and upstream copyright notices.
Their origins are:

- https://github.com/McanKul/offpdf.git
- https://github.com/KibouAkari/S-PDF.git
- https://github.com/theamir29/pdf-master.git
- https://github.com/dannycranmer/parchment.git
- https://github.com/DavidMarsanic/pdf-toolkit.git

No upstream licence or notice was removed. Local build artifacts are ignored; no
upstream source was rebranded.

## Evidence files

- `docs/repository-inventory/offpdf.md`
- `docs/repository-inventory/s-pdf.md`
- `docs/repository-inventory/pdf-master.md`
- `docs/repository-inventory/parchment.md`
- `docs/repository-inventory/pdf-toolkit.md`
- `docs/repository-inventory/tool-matrix.md`
- `docs/verification/pdf-smoke-results.json`
- `docs/verification/parchment-browser-results.json`
