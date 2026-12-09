# AGPL / Copyleft Dependency Impact Report

**Scope:** PyMuPDF/MuPDF, Ghostscript, Poppler, and other copyleft dependencies found in the acquisitions.
**Purpose:** identify what APOS must not ship in a proprietary/distributable build without a licensing decision. This is an engineering risk assessment, not legal advice.

---

## 1. Executive summary

| Dependency | Licence | Used by | APOS impact |
| --- | --- | --- | --- |
| **PyMuPDF / MuPDF** | **AGPL-3.0 or Artifex commercial** | S-PDF converter; PDF Master core | **Blocked** for distributable APOS without a commercial licence or AGPL compliance. |
| **pdf2docx** | MIT, but depends on PyMuPDF | S-PDF converter; PDF Master | Runtime inherits PyMuPDF restriction. |
| **pymupdf4llm / pymupdf_layout** | No metadata licence; Artifex packages | PDF Master | Treat as AGPL/commercial. |
| **Ghostscript** | **AGPL-3.0 or Artifex commercial** | PDF Master compress/PDF-A; optional repair fallback | **Blocked** for distribution without licence/compliance; not installed here. |
| **Poppler** | **GPL-2.0-or-later** | OffPDF rendering, text export, compare, blank detection, lossy compression | **Blocked** for a closed APOS bundle without GPL compliance. |
| **x265** | **GPL-2.0 or commercial** | OffPDF's static `heif-rs` HEIC archive | **Blocked/needs rebuild**; decode-only libheif without x265 may avoid it, but requires review. |
| **libheif / libde265** | LGPL-3.0 | OffPDF HEIC decoding | Static linking needs LGPL compliance (relinkable objects/source). |
| **pikepdf** | MPL-2.0 | PDF Master protect/unlock/repair | File-level copyleft; compatible with notices and file-level source obligations. |
| **LibreOffice** | MPL-2.0 / LGPL-3.0 | Office→PDF, PDF/A | Review dynamic linking and notices; not automatically compatible with a closed static bundle. |
| **OCRmyPDF** | MPL-2.0 | PDF Master OCR | File-level obligations; also depends on Tesseract and possibly Ghostscript. |
| **fpdf2 / img2pdf** | LGPL-3.0 | PDF Master | Static bundling needs review; dynamic use is easier. |
| **Tesseract** | Apache-2.0 | OCR | Compatible; check tessdata model licences. |

---

## 2. What AGPL means for APOS

AGPL-3.0 is a strong copyleft licence with a network-use clause. If APOS
distributes a work based on AGPL code, or provides a network service that
interacts with a modified/combined AGPL work, the AGPL's source-offer and
licence obligations can apply. The exact boundary (mere aggregation vs.
derivative/combined work) is fact-specific.

APOS's stated product direction is an independent, privacy-first product. The
safe engineering assumption is:

> **Do not put PyMuPDF, MuPDF, Ghostscript, or Poppler inside the distributable
> APOS application or default service until counsel approves a compliance
> strategy or a commercial licence is purchased.**

This is not a claim that every localhost use is legally identical to a public
SaaS. It is a conservative release gate.

## 3. Specific code paths

### S-PDF converter

`services/converter/main.py` imports `fitz` (PyMuPDF) and `pdf2docx`. The
converter is a separate FastAPI service on port 8001 in the research setup.
Endpoints:

- `/api/convert/pdf-to-word` — pdf2docx + PyMuPDF
- `/api/convert/pdf-to-images` — PyMuPDF rasterization
- `/api/convert/compress` — PyMuPDF image downsampling
- `/api/pdf/content`, `/api/pdf/edit` — PyMuPDF source content/edits

These passed local tests, but they are **AGPL research paths**. The Node
pdf-lib routes (organize, split, watermark, page numbers, images-to-PDF) are
MIT-compatible and do not require PyMuPDF.

### PDF Master

`app/ops.py` uses PyMuPDF for merge, split, remove pages, organize, repair
fallback, PDF→images, extract images, PDF→text, page numbers, watermark, crop,
edit, metadata, flatten, compare, and signing/redaction. `pymupdf4llm` powers
PDF→Markdown. `pdf2docx` powers PDF→Word. Ghostscript powers compress/PDF-A;
OCRmyPDF powers OCR.

Even the operations that use `pdfplumber`/`openpyxl` (PDF→Excel) sit inside an
application whose core is AGPL; extracting those functions into APOS would be
copying a small permissive portion, but the overall service remains
AGPL-tainted. **Do not copy source files selectively to bypass the licence.**
Build an independent implementation from permissive libraries instead.

## 4. What can be used without AGPL/GPL

| Capability | Recommended permissive option |
| --- | --- |
| Browser page copy/rotate/merge | pdf-lib (MIT) |
| Browser rendering/text extraction | PDF.js (Apache-2.0) |
| Server page ops/encryption | pdfcpu (Apache-2.0), qpdf (Apache-2.0) |
| PDF inspection/repair | qpdf (Apache-2.0) |
| PDF→text/tables | pdfplumber (MIT), pypdf (BSD) |
| Office→PDF | LibreOffice (MPL/LGPL, conditional), or a commercial engine |
| OCR | Tesseract (Apache-2.0) |
| Image handling | Pillow (HPND), browser Canvas; sharp/libvips (LGPL review) |
| PDF→Word/Excel/PPTX (high fidelity) | No fully permissive tested engine in this set; requires a licence decision or an original APOS implementation |

## 5. Options for each blocker

### PyMuPDF

1. Buy an Artifex commercial licence (pricing/terms unknown; legal/procurement).
2. Keep it behind a separately distributed AGPL service with full source
   compliance, not as part of the APOS product.
3. Replace with pdfcpu/qpdf/pdf-lib/PDF.js/pdfplumber for the operations that do
   not need PyMuPDF's text/layout model.
4. Make APOS AGPL (a product/licensing decision; not assumed).
5. Defer PDF→Word/Excel/PPTX and true text editing until a licensed engine is
   chosen.

### Ghostscript

1. Commercial Artifex licence.
2. Avoid for distribution; use pdfcpu/pdf-lib for compression and a separate,
   clearly optional local tool for PDF/A if compliance is accepted.
3. Do not bundle a Ghostscript binary in a closed APOS installer.

### Poppler

1. Do not bundle Poppler in APOS.
2. Use PDF.js (Apache-2.0) for rendering/text on the browser and a permissive
   server renderer where needed.
3. If Poppler is used, comply with GPL-2.0 (source offer, notices, distribution
   terms) or isolate it as a separately distributed program after legal review.

### x265 / HEIC

1. Rebuild libheif decode-only without x265, or use a different HEIC decoder.
2. Dynamically link LGPL libheif/libde265 and provide relinkable objects/source.
3. Do not ship the prebuilt static archive as-is.

## 6. Release policy proposed for APOS

- **Default distributable:** MIT/Apache/BSD/ISC/HPND components only.
- **Conditional:** MPL/LGPL components (pikepdf, LibreOffice, libheif) only after
  notice/linkage review.
- **Prohibited in default build:** AGPL and GPL components (PyMuPDF, MuPDF,
  Ghostscript, Poppler, x265 as statically linked).
- **Research-only:** the current S-PDF converter and PDF Master services.
- Every engine adapter must carry an SPDX licence identifier and a
  `distribution: allowed | conditional | prohibited` field.
- A release cannot enable an adapter marked prohibited without a recorded
  licensing decision.

## 7. Evidence

- `docs/licenses/pdf-master-python.json` — PyMuPDF AGPL, Ghostscript not installed,
  MPL/LGPL packages.
- `docs/licenses/s-pdf-node.json` — npm tree; converter Python is separate.
- `docs/licenses/offpdf-rust-crates.json` — 588 permissive / 8 weak; native
  Poppler/x265 not represented by crate metadata.
- `docs/licenses/offpdf-rust-crates.md` — native-tool warning.
- `docs/PDF_TOOLKIT_ENGINE_ANALYSIS.md` — clean Apache engine.
- `docs/LICENSE_COMPATIBILITY_MATRIX.md` — per-package decision table.
