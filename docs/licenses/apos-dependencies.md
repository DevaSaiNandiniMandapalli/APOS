# APOS — dependency and licence summary

Generated from the installed trees on 2026-11-22.

## APOS workspace

| Component | Version | Licence |
| --- | --- | --- |
| React / React DOM | 19.3.1 | MIT |
| react-router-dom | 7.18.6 | MIT |
| Vite | 6.4.6 | MIT |
| TypeScript | 5.9.3 | Apache-2.0 |
| Tailwind CSS | 4.3.5 | MIT |
| lucide-react | 0.468.0 | ISC |
| FastAPI | 0.115+ | MIT |
| Uvicorn | 0.30+ | BSD-3-Clause |
| Playwright (dev only) | 1.65.1 | Apache-2.0 |
| pdf-lib | 1.17.1 | MIT |
| PDF.js (pdfjs-dist) | 6.5.438 | Apache-2.0 |
| fflate | 0.8.3 | MIT |
| markdown-it | 15.0.3 | MIT |
| pdfmake | 0.3.15 | MIT |
| react-markdown | 10.1.0 | MIT |
| remark-gfm | 4.0.1 | MIT |
| Vitest (dev only) | 5.1.1 | MIT |

- `npm audit --omit=dev`: **0 vulnerabilities** after Phase 4 dependencies;
  143 production / 175 dev / 94 optional packages.
- Phase 5 adds no new dependency; it reuses pdf-lib 1.17.1 and PDF.js 6.5.438.
- `apps/apos-api/.venv`: `pip check` - no broken requirements.
- APOS does not bundle any prohibited PDF engine, database or external conversion
  API. Office to PDF is conditional on a locally installed LibreOffice.
- Phase 4 Python dependencies: pypdf 7.1.1 (BSD-3), pdfplumber 0.11.11 (MIT),
  python-docx 1.2.0 (MIT), openpyxl 3.1.5 (MIT), python-pptx 1.0.2 (MIT),
  Pillow 13.0.0 (MIT-CMU), python-multipart 0.0.34 (Apache-2.0).

## Acquisition summary

| Project | Project licence | Dependency verdict |
| --- | --- | --- |
| OffPDF | MIT | npm permissive (116 packages); Rust crates unaudited (596 entries). |
| S-PDF | MIT | npm 382 packages, 4 MPL-2.0 build packages; converter AGPL via PyMuPDF. |
| PDF Master | MIT | 74 Python distributions; PyMuPDF AGPL; several weak-copyleft packages. |
| Parchment | MIT | CDN libraries permissive; analytics and model licences unreviewed. |
| PDF Toolkit | MIT | All resolved Go modules permissive (Apache-2.0/BSD/MIT). |

## Non-negotiable integration boundary

No AGPL-licensed engine (PyMuPDF / MuPDF, and anything built on it) may be
embedded in a distributable APOS product without a licensing decision. S-PDF's
converter and most of PDF Master's processing remain **isolated research
installations** in Phase 1. PDF Toolkit's pdfcpu (Apache-2.0) is the safest
starting point for a server-side adapter.

See `docs/LICENSE_AUDIT.md` for details and `docs/DEPENDENCY_AUDIT.md` for
security findings.
