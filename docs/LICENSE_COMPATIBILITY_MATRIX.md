# APOS — Licence Compatibility Matrix

**Date:** 22 November 2026
**Decision classes:**
- **Allowed** — permissive; use with normal notices.
- **Conditional** — weak copyleft / file-level obligations; requires notice,
  linkage, or file-level source compliance review.
- **Prohibited (default)** — strong copyleft or commercial restriction; keep out
  of the default distributable build without a recorded licence decision.
- **Unknown** — metadata missing; do not ship until resolved.

This is an engineering classification, not legal advice.

## 1. Engines and libraries

| Component | Version/scope | Licence | Used by | Class | Conditions / notes |
| --- | --- | --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | Parchment, S-PDF | **Allowed** | Preserve notice. No encryption support. |
| PDF.js | 3.11.174 | Apache-2.0 | Parchment, OffPDF | **Allowed** | Preserve NOTICE; local worker recommended. |
| JSZip | 3.10.1 | MIT | Parchment | **Allowed** | Preserve notice. |
| pdfcpu | v0.15.0 | Apache-2.0 | PDF Toolkit | **Allowed** | Preserve NOTICE. Pure Go. |
| qpdf | latest bundled | Apache-2.0 | OffPDF | **Allowed** | Preserve notices; qpdf binary is a separate process. |
| Tesseract | 5.x | Apache-2.0 | OffPDF, PDF Master | **Allowed** | Check tessdata language file licences. |
| Tesseract.js | 5.0.5 | Apache-2.0 | Parchment AI OCR | **Allowed** | Local worker/model hosting; model licences separately. |
| PyMuPDF / MuPDF | 2.1 / MuPDF | **AGPL-3.0 or commercial** | S-PDF converter, PDF Master | **Prohibited (default)** | Commercial licence or AGPL compliance/isolation required. |
| pdf2docx | 0.5.13 | MIT (runtime PyMuPDF) | S-PDF, PDF Master | **Prohibited (default)** | Inherits PyMuPDF at runtime. |
| pymupdf4llm | 2.1 | no metadata; Artifex package | PDF Master | **Prohibited (default)** | Treat as AGPL/commercial. |
| pymupdf_layout | 2.1 | no metadata; Artifex package | PDF Master | **Prohibited (default)** | Treat as AGPL/commercial. |
| Ghostscript | optional | **AGPL-3.0 or commercial** | PDF Master compress/PDF-A | **Prohibited (default)** | Commercial licence or AGPL compliance required. Not installed here. |
| Poppler | 26.x | **GPL-2.0-or-later** | OffPDF | **Prohibited (default)** | A bundled binary triggers GPL distribution obligations. |
| x265 | static in heif-rs | **GPL-2.0 or commercial** | OffPDF HEIC | **Prohibited (default)** | Rebuild decode-only without x265 or obtain commercial terms. |
| libheif | static | LGPL-3.0 | OffPDF HEIC | **Conditional** | Static linking requires relinkable objects/source; dynamic linking easier. |
| libde265 | static | LGPL-3.0 | OffPDF HEIC | **Conditional** | Same as libheif. |
| LibreOffice | 24.x/25.x | MPL-2.0 / LGPL-3.0 | OffPDF, PDF Master | **Conditional** | Separate process is preferable; preserve notices, review LGPL linkage. |
| pikepdf | 10.18.2 | MPL-2.0 | PDF Master | **Conditional** | File-level copyleft; publish modifications to MPL files. |
| OCRmyPDF | 17.14.2 | MPL-2.0 | PDF Master | **Conditional** | MPL file obligations; also needs Tesseract/Ghostscript. |
| fpdf2 | 2.9.0 | LGPL-3.0-only | PDF Master | **Conditional** | Dynamic use/linkage review; static bundling needs compliance. |
| img2pdf | 0.6.3 | LGPL-3.0 | PDF Master | **Conditional** | Same. |
| pdfplumber | 0.11.x | MIT | PDF Master PDF→Excel | **Allowed** | Not a PyMuPDF dependency for this path; independent use is possible. |
| openpyxl | 3.1.x | MIT | PDF Master PDF→Excel | **Allowed** | Preserve notice. |
| python-pptx | 1.0.x | MIT | PDF Master PDF→PPTX | **Allowed** | Preserve notice; output is rasterized by PDF Master. |
| Pillow | 10/11 | HPND | PDF Master, S-PDF | **Allowed** | Preserve notice. |
| pillow-heif | 0.16+ | BSD-3-Clause (wrapper) + libheif | PDF Master | **Conditional** | libheif LGPL conditions apply. |
| pypdf | 5.x | BSD-3-Clause | PDF Master | **Allowed** | Preserve notice. |
| reportlab | 4.x | BSD-3-Clause | PDF Master | **Allowed** | Preserve notice. |
| PyMuPDF `fitz` | 2.1 | AGPL/commercial | S-PDF converter | **Prohibited (default)** | Same as PyMuPDF. |
| React / React DOM | 19.3.1 | MIT | APOS, S-PDF, OffPDF | **Allowed** | Preserve notice. |
| Vite | 5/6/8 | MIT | APOS, S-PDF, OffPDF | **Allowed** | Build-time. |
| Tailwind CSS | 4.3.x | MIT | APOS, S-PDF | **Allowed** | Build-time. |
| lucide-react | 0.468/1.45 | ISC | APOS, S-PDF | **Allowed** | Preserve notice. |
| FastAPI | 0.115+ | MIT | APOS, PDF Master, converter | **Allowed** | Preserve notice. |
| Uvicorn | 0.30+ | BSD-3-Clause | APOS, PDF Master, converter | **Allowed** | Preserve notice. |
| Go x/* modules | v0.37–v0.56 | BSD-3-Clause | PDF Toolkit | **Allowed** | Preserve notices. |
| pdfcpu transitive (cobra, pflag, mousetrap, yaml, uax29, go-runewidth, hhrutter/tiff) | pinned | Apache-2.0 / MIT / BSD | PDF Toolkit | **Allowed** | Preserve notices. |

## 2. Project-level licence status

| Project | Project licence | Dependency verdict | Distribution decision |
| --- | --- | --- | --- |
| OffPDF | MIT | npm mostly permissive; 8 weak Rust crates; **Poppler GPL, x265 GPL, libheif LGPL** | **Do not distribute native build** without compliance/rebuild. |
| S-PDF | MIT | Node mostly permissive + MPL build packages; **PyMuPDF AGPL converter** | Use Node/pdf-lib routes only; isolate converter research. |
| PDF Master | MIT | **PyMuPDF AGPL**, Ghostscript AGPL, MPL/LGPL mix | Research only; do not embed. |
| Parchment | MIT | pdf-lib/PDF.js/JSZip permissive; analytics/CDN | Reference; mirror libraries and remove analytics. |
| PDF Toolkit | MIT | All Go modules permissive | **Allowed** with notices; first adapter candidate. |

## 3. APOS-side dependencies

| Component | Version | Licence | Class |
| --- | --- | --- | --- |
| React / React DOM | 19.3.1 | MIT | Allowed |
| react-router-dom | 7.18.6 | MIT | Allowed |
| Vite | 6.4.6 | MIT | Allowed |
| TypeScript | 5.9.3 | Apache-2.0 | Allowed |
| Tailwind CSS | 4.3.5 | MIT | Allowed |
| lucide-react | 0.468.0 | ISC | Allowed |
| FastAPI | 0.115+ | MIT | Allowed |
| Uvicorn | 0.30+ | BSD-3-Clause | Allowed |
| Playwright (dev) | 1.65.1 | Apache-2.0 | Allowed |

APOS `npm audit --omit=dev`: 0 vulnerabilities. API `pip check`: clean.

## 4. Rules for the future adapter registry

Every engine adapter must declare:

```ts
interface EngineLicence {
  spdx: string;
  distribution: "allowed" | "conditional" | "prohibited" | "unknown";
  native: boolean;
  obligations: string[];
  decisionReference?: string;
}
```

The UI must hide or disable tools whose adapter is `prohibited` in a production
build. Research/dev mode may show them with a clear "research engine, not
distributed" label. No adapter may be enabled in a release without a recorded
licence decision.

## 5. Open questions for counsel

1. Is a localhost-only service that uses PyMuPDF a "network interaction" under
   AGPL §13 in APOS's distribution model?
2. Can APOS distribute a qpdf binary and a separate Poppler binary as an
   aggregate without GPL-derived obligations? (Conservative answer: no for
   Poppler unless GPL compliance is accepted.)
3. Does static libheif/x265 linkage make the OffPDF binary GPL? (Likely x265
   GPL; rebuild without x265 is preferred.)
4. Are LibreOffice MPL/LGPL dynamic-link obligations satisfied by a separate
   process and notices?
5. Which commercial licences (Artifex PyMuPDF/Ghostscript, x265) are available
   and at what cost?

## 6. Phase 6 decision record

| Engine | License | Distribution decision | Notes |
| --- | --- | --- | --- |
| pypdf 7.1.1 | BSD-3-Clause | Allowed | AES-256, unlock, repair, optimize, flatten |
| pyHanko 0.38.2 | MIT | Allowed | PKCS#7 signing/validation |
| cryptography 50.0.2 | Apache-2.0 OR BSD-3-Clause | Allowed | PKCS#12 and certificates |
| Tesseract.js 7.0.0 | Apache-2.0 | Allowed | Browser OCR runtime |
| tesseract.js-core 7.0.0 | Apache-2.0 | Allowed | Bundled WASM core |
| @tesseract.js-data/eng 1.0.0 | MIT package; Apache-2.0 tessdata | Allowed | English traineddata |
| pdf-lib 1.17.1 | MIT | Allowed | Searchable PDF assembly |
| pdfjs-dist 6.5.438 | Apache-2.0 | Allowed | Page rendering |

No AGPL/GPL engine was added. qpdf and pdfcpu CLIs were not available and were
not integrated. The existing PDF Toolkit HTTP API remains unused. Production
distribution must include the upstream Apache-2.0/MIT notices.
