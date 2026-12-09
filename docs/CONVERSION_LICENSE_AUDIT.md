# APOS Conversion License Audit

**Phase:** 4
**Date:** 22 November 2026
**Scope:** every dependency added or used by the Phase 4 conversion engines.
**Verdict:** all enabled components are permissive; no AGPL/GPL engine is used.
LibreOffice (MPL-2.0) remains conditional and is not bundled.

---

## 1. Frontend dependencies

### Direct runtime

| Package | Version | Licence | Use |
| --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | PDF creation/validation |
| pdfjs-dist (PDF.js) | 6.5.438 | Apache-2.0 | PDF rendering |
| fflate | 0.8.3 | MIT | ZIP creation |
| markdown-it | 15.0.3 | MIT | Markdown parsing |
| pdfmake | 0.3.15 | MIT | PDF generation |
| react-markdown | 10.1.0 | MIT | Live preview |
| remark-gfm | 4.0.1 | MIT | GFM extensions |

### Development/type packages

| Package | Version | Licence |
| --- | --- | --- |
| vitest | 5.1.1 | MIT |
| @types/markdown-it | 14.x | MIT |
| @types/pdfmake | 0.3.3 | MIT |
| Playwright | 1.65.1 | Apache-2.0 |

### Key transitive packages

| Package | Licence | Notes |
| --- | --- | --- |
| pdfkit | MIT | pdfmake's PDF backend |
| linebreak | MIT | pdfmake text layout |
| xmldoc | MIT | pdfmake XML handling |
| @noble/hashes | MIT | pdfmake hashing |
| @pdfmake/svg-to-pdfkit | MIT | optional SVG support; APOS does not feed SVG |
| pako | MIT | pdf-lib compression |
| tslib | 0BSD | TypeScript runtime helpers |
| @pdf-lib/standard-fonts | MIT | pdf-lib fonts |
| @pdf-lib/upng | MIT | pdf-lib PNG handling |

`npm ls --depth=0` confirmed:

```text
fflate@0.8.3
markdown-it@15.0.3
pdf-lib@1.17.1
pdfjs-dist@6.5.438
pdfmake@0.3.15
react-markdown@10.1.0
remark-gfm@4.0.1
```

Security:

```text
npm audit --omit=dev
0 vulnerabilities
143 production / 175 dev / 94 optional packages
```

---

## 2. Local service dependencies

### Direct runtime (pinned)

| Package | Version | Licence | Use |
| --- | --- | --- | --- |
| FastAPI | 0.165.0 | MIT | HTTP API |
| Uvicorn | 0.54.0 | BSD-3-Clause | ASGI server |
| python-multipart | 0.0.34 | Apache-2.0 | Multipart parsing |
| pypdf | 7.1.1 | BSD-3-Clause | PDF structure/images |
| pdfplumber | 0.11.11 | MIT | Text/tables/positions |
| python-docx | 1.2.0 | MIT | DOCX |
| openpyxl | 3.1.5 | MIT | XLSX |
| python-pptx | 1.0.2 | MIT | PPTX |
| Pillow | 13.0.0 | MIT-CMU (HPND-style) | Image decoding |

### Key transitive packages

| Package | Version | Licence | Notes |
| --- | --- | --- | --- |
| pdfminer.six | 20260107 | MIT | pdfplumber text engine |
| pypdfium2 | 5.15.2 | BSD-3-Clause / Apache-2.0 | pdfplumber dependency; PDF page rendering is not used by APOS conversion |
| PDFium (bundled by pypdfium2) | — | BSD-3-Clause | Not used for PDF→Office rendering |
| cryptography | 50.0.2 | Apache-2.0 OR BSD-3-Clause | PDF encryption support |
| charset-normalizer | 3.5.2 | MIT | Encoding detection |
| lxml | 6.1.3 | BSD-3-Clause | DOCX XML |
| cffi / pycparser | installed | MIT / BSD-3-Clause | cryptography build/runtime |
| typing-extensions | installed | PSF-2.0 | typing support |

`python-docx`, `openpyxl`, `python-pptx` and `Pillow` include their own
permissive licences in their distributions. No dependency is AGPL/GPL.

### Deliberately absent

| Component | Licence | Why absent |
| --- | --- | --- |
| PyMuPDF / MuPDF | AGPL-3.0 / commercial | Prohibited by APOS policy |
| pdf2docx | AGPL because of PyMuPDF | Prohibited |
| Ghostscript | AGPL | Prohibited |
| Poppler | GPL | Prohibited |
| LibreOffice | MPL-2.0 | Conditional; not installed/bundled |
| Online conversion APIs | Commercial | Not used |

A requirements grep is part of `npm run verify`; it fails if any prohibited
engine name appears in `apps/apos-api/requirements.txt`.

---

## 3. LibreOffice conditional decision

LibreOffice is **not** part of the installed dependency tree and is not shipped.

If enabled later:

- MPL-2.0 is file-level copyleft.
- APOS invokes a separately installed `soffice` binary as a subprocess.
- No LibreOffice source is modified or linked into APOS.
- The adapter remains disabled unless `APOS_ENABLE_LIBREOFFICE=1`.
- Distribution/deployment review is required before enabling it in a product
  build.

See `docs/OFFICE_TO_PDF_ENGINE.md`.

---

## 4. Font licences

- Roboto fonts bundled by pdfmake are licensed under Apache-2.0.
- Courier is a standard PDF font container from pdfmake; no font file is
  redistributed by APOS beyond the package contents.
- `pdfmake` itself is MIT.

---

## 5. Browser-only statements

The following claims are supported by tests, not assumption:

- PDF to Images/Images to PDF/Markdown to PDF make no `/api/convert` request.
- Security test observed 0 external HTTP(S) requests for browser tools.
- Markdown security test with remote image and script produced no external
  request and no dialog.
- No CDN is used by the conversion tools.

---

## 6. Residual licence risks

1. `pypdfium2` reports a combined licence string (“BSD-3-Clause, Apache-2.0,
   dependency licenses”). PDFium itself is BSD-3-Clause. APOS does not use
   pypdfium2 for commercial rendering; it arrives transitively with pdfplumber
   and should be re-reviewed before redistribution.
2. pdfmake bundles PDFKit and fonts; package licences are permissive, but the
   generated PDF font embedding should be reviewed for the chosen distribution.
3. LibreOffice MPL-2.0 activation remains an explicit, unresolved deployment
   decision.
4. Python packages are pinned for direct dependencies but transitive versions are
   resolved by pip, not a lockfile. A future lockfile/`pip-audit` step is
   recommended.

---

## 7. Verdict

The implemented Phase 4 engines comply with the APOS licence policy:

- No PyMuPDF, MuPDF, pdf2docx, Ghostscript, Poppler or AGPL/GPL component.
- No external conversion API.
- Only MIT/BSD/Apache-2.0/MPL-compatible components are installed.
- LibreOffice is not enabled or claimed.
