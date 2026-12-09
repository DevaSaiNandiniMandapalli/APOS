# APOS — Licence Audit

**Date:** 22 November 2026
**Note:** Phase 2 extended this audit with a 596-crate OffPDF Cargo.lock review
and native-tool licence analysis. See the Phase 2 reports in `docs/`.
**Method:** read installed dependency metadata only. No dependency was upgraded or
downloaded during the audit. Node audited with
`scripts/verification/license-audit.mjs`; Python with
`scripts/verification/python_license_audit.py`; Go by reading the module cache
licences; Rust could not be audited (no toolchain).

Raw data:

- `docs/licenses/offpdf-node.json`
- `docs/licenses/s-pdf-node.json`
- `docs/licenses/pdf-master-python.json`
- `docs/licenses/parchment-vendored.md`
- `docs/licenses/pdf-toolkit-go.md`
- `docs/licenses/offpdf-rust.md`
- `docs/licenses/apos-dependencies.md`

---

## 1. Summary

| Project | Project licence | Dependency verdict | Distribution decision |
| --- | --- | --- | --- |
| OffPDF | MIT | npm permissive; 596 Rust crates audited (588 permissive/8 weak); native Poppler/x265 GPL | Research/UI only; no native build |
| S-PDF | MIT | npm clean except 4 MPL; converter AGPL via PyMuPDF | Web/API research; converter isolated |
| PDF Master | MIT | Mostly permissive; PyMuPDF AGPL; 4 weak copyleft; 3 unknown | Research only; central AGPL blocker |
| Parchment | MIT | Libraries permissive; analytics and model licences unreviewed | Review required; not self-contained |
| PDF Toolkit | MIT | All resolved Go modules permissive | Compatible; best candidate for adapter |

**Bottom line:** only PDF Toolkit is clean enough to consider for direct APOS
integration today. The other projects are valuable references, but their
licensing or runtime dependency posture is not compatible with a distributable
APOS product yet.

---

## 2. Project licences

All five upstream repositories carry MIT licences. Their `LICENSE` files were
preserved. MIT permits use, modification, and redistribution provided the
copyright notice and permission notice are included. This does **not** relicense
their dependencies.

---

## 3. OffPDF

- npm: **116 packages**, 115 permissive, 1 attribution-required
  (`caniuse-lite`, CC-BY-4.0 — browser-support data, not shipped code).
- Rust: Phase 2 audited the 596 Cargo.lock entries against crates.io metadata:
  **588 permissive, 8 weak-copyleft, 0 strong-copyleft metadata, 0 unresolved**.
  MPL-2.0 crates and the tri-licensed `r-efi` are flagged; `heif-rs` is an
  Apache-2.0 wrapper around native libheif/libde265/x265.
- Direct Rust dependencies include Tauri 2, lopdf, image, heif-rs (vendored
  libheif), flate2, sha2, ttf-parser, serde, fs2, and Tauri plugins.
- Native resources referenced by the Tauri bundle (`tesseract/`, `libreoffice/`,
  `binaries/`) are placeholders here. OffPDF's scripts download them. Poppler is
  GPL-2.0-or-later and x265 is GPL-2.0/commercial; libheif/libde265 are LGPL-3.0.
- `npm run tauri:dev` still fails because Cargo is absent.

**Risk:** do not distribute an OffPDF-derived desktop build. The MIT project
licence does not clear Poppler GPL or x265 GPL; libheif/libde265 LGPL conditions
also apply. See `docs/OFFPDF_RUST_ENGINE_ANALYSIS.md` and
`docs/licenses/offpdf-rust-crates.md`.

---

## 4. S-PDF

- npm: **382 packages**, 378 permissive, 4 weak-copyleft (`lightningcss` and its
  Windows binary, MPL-2.0). Lightning CSS is a Tailwind 4 build dependency; it is
  not distributed as APOS source.
- Python converter: PyMuPDF, pdf2docx, FastAPI. The converter requirements were
  installed into a local `.venv`.
- **PyMuPDF is AGPL-3.0 or Artifex commercial.** `fitz`/PyMuPDF is imported
  directly by the converter and underpins PDF→Word, rasterization, compression,
  and the content-editing routes.
- `pdf2docx` is MIT but depends on PyMuPDF, so its runtime inherits the same
  restriction.

**Risk:** the Express API and web app are MIT/MPL-clean for local use, but the
converter is AGPL-tainted. Keep it as a separate research service. A distributable
APOS build needs either a commercial PyMuPDF licence, an AGPL-compatible release,
or a different engine.

---

## 5. PDF Master

Python audit of the installed `.venv` (74 distributions):

| Classification | Count | Notable packages |
| --- | ---: | --- |
| Permissive | 66 | FastAPI, Uvicorn, Pillow, python-pptx, openpyxl, pdfplumber |
| Weak copyleft | 4 | pikepdf (MPL-2.0), ocrmypdf (MPL-2.0), fpdf2 (LGPL-3.0), img2pdf (LGPL-3.0) |
| Strong copyleft | 1 | **PyMuPDF (AGPL-3.0/commercial)** |
| Unknown | 3 | `clr_loader`, `pymupdf4llm`, `pymupdf_layout` (no metadata licence field) |

- PyMuPDF is the core engine for nearly every operation in `app/ops.py`.
- `pymupdf4llm` and `pymupdf_layout` are Artifex packages built on PyMuPDF; treat
  them as AGPL/commercial even though their metadata lacks a licence field.
- `ocrmypdf` also needs Tesseract (Apache-2.0) and, for some paths, Ghostscript
  (AGPL). Neither is installed here.
- pikepdf (MPL-2.0) is file-level copyleft; modifications to MPL files must be
  published. fpdf2/img2pdf LGPL obligations apply if statically bundled.

**Risk:** PDF Master is research-only. The AGPL/commercial question is the
central blocker, independent of its storage behaviour.

---

## 6. Parchment

- Project MIT. No package manager or lockfile.
- Runtime libraries: pdf-lib 1.17.1 (MIT), PDF.js 3.11.174 (Apache-2.0), JSZip
  3.10.1 (MIT). All permissive, but **loaded from CDNs**, not vendored.
- AI pages load Tesseract.js 5.0.5 (Apache-2.0) and Xenova Transformers.js
  2.17.2 (Apache-2.0 library). Model licences vary and were not audited.
- Every page contains a GoatCounter analytics beacon. Its source licence was not
  audited because it is a hosted external service; more importantly, it conflicts
  with APOS's privacy posture.

**Risk:** review required. Mirror the libraries locally, remove/block analytics,
and review AI model licences before reusing Parchment code. APOS's local static
server currently blocks the beacon with CSP, but the CDN dependency remains.

---

## 7. PDF Toolkit

Resolved Go modules: pdfcpu v0.15.0 (Apache-2.0), cobra/pflag/mousetrap
(Apache-2.0), golang.org/x/* (BSD-3-Clause), uax29/v2 and go-runewidth (MIT),
hhrutter/tiff (BSD-3-Clause), yaml/v3 (MIT OR Apache-2.0).

No GPL/AGPL/LGPL/MPL found. `go vet ./...` is clean; upstream has no test files.
Apache-2.0 and BSD notices must be preserved when redistributing the binary.

**Risk:** low. This is the safest engine candidate for a future APOS adapter.

---

## 8. APOS itself

APOS's Phase 1 dependencies are React 19, react-router-dom 7, Vite, TypeScript,
Tailwind CSS 4, lucide-react, FastAPI, and Uvicorn. `npm audit --omit=dev`
reports **0 vulnerabilities**; `pip check` reports no broken requirements. No
upstream PDF engine is bundled into APOS in Phase 1.

---

## 9. Attribution obligations

For any distribution that includes upstream code or binaries:

1. Include the upstream MIT licence text and copyright notice.
2. Include Apache-2.0 NOTICE files for pdfcpu and any Apache-licensed packages.
3. Include BSD-3-Clause notices for Go x/* modules.
4. Comply with MPL-2.0 file-level obligations for pikepdf/lightningcss if
   distributed or modified.
5. Do not describe AGPL components as part of a proprietary APOS distribution
   without a licence decision.
6. Preserve upstream names and trademarks; do not rebrand the acquired projects
   as APOS-owned.

---

## 10. Pending decisions for Phase 2

- PyMuPDF: buy a commercial licence, accept AGPL for a separate service, or
  replace with a permissive engine (pdfcpu, pdf-lib, qpdf, etc.).
- Parchment: vendor the browser libraries and remove analytics, or do not reuse.
- OffPDF: install Rust and complete the crate/native audit before claiming any
  desktop functionality.
- Any native binaries (Ghostscript, LibreOffice, Tesseract) need their own licence
  and packaging review before bundling.
