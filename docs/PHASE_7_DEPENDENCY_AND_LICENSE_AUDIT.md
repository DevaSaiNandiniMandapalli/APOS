# Phase 7 Dependency and License Audit

**Date:** 22 November 2026
**Scope:** New and existing dependencies used by Image, Document, Spreadsheet
and Presentation studios.

---

## 1. New dependency

| Package | Version | License | Purpose |
| --- | --- | --- | --- |
| ReportLab | 5.1.0 | BSD-3-Clause | Server-side PDF layout for DOCX/XLSX/PPTX renderers |

Verification:

```text
python -m pip show reportlab
Version: 5.1.0
License: BSD license (see license.txt for details)
Requires: pillow>=9.0.0, charset-normalizer
```

`reportlab` is pinned in `apps/apos-api/requirements.txt`. No optional
`rl_accel`, `rlPyCairo` or `uharfbuzz` extra is installed.

---

## 2. Existing dependencies reused

| Package | Version | License | Phase 7 use |
| --- | --- | --- | --- |
| pypdf | 7.1.1 | BSD-3-Clause | PDF output reopening/validation |
| python-docx | 1.2.0 | MIT | DOCX parsing |
| openpyxl | 3.1.5 | MIT | XLSX parsing |
| python-pptx | 1.0.2 | MIT | PPTX parsing |
| Pillow | 13.0.0 | MIT-CMU | Embedded image inspection |
| pdf-lib | 1.17.1 | MIT | CSV table PDF |
| PDF.js | 6.5.438 | Apache-2.0 | Browser PDF text extraction |
| fflate | 0.8.3 | MIT | Image batch ZIP |
| React / Vite / TypeScript | current workspace | MIT / MIT / Apache-2.0 | UI |

Transitive dependencies of ReportLab:

- `pillow>=9.0.0` - already present, MIT-CMU.
- `charset-normalizer` - already present through other packages, MIT.

No new browser runtime package was added for Phase 7. The image engine uses
platform APIs; CSV rendering reuses pdf-lib/fflate.

---

## 3. License decisions

| Engine | Decision | Reason |
| --- | --- | --- |
| ReportLab 5.1.0 | Allowed | BSD-3-Clause, no copyleft |
| python-docx | Allowed | MIT |
| openpyxl | Allowed | MIT |
| python-pptx | Allowed | MIT |
| Pillow | Allowed | MIT-CMU |
| pdf-lib | Allowed | MIT |
| PDF.js | Allowed | Apache-2.0 |
| fflate | Allowed | MIT |
| LibreOffice | Not used | Not installed; Office to PDF remains Conditional |
| PyMuPDF/MuPDF | Not added | AGPL/commercial boundary respected |
| Ghostscript/Poppler | Not added | GPL boundary respected |
| qpdf/pdfcpu CLI | Not added | No new binary engine required |

---

## 4. Vulnerability and environment checks

- `npm audit --omit=dev`: **0 vulnerabilities**.
- `apps/apos-api/.venv/Scripts/python.exe -m pip check`: **No broken
  requirements found**.
- Production build: pass.
- No passwords, macros or external service credentials are introduced.

A fresh `pip-audit` with a current database remains a release-time task; the
Phase 7 checks do not claim otherwise.

---

## 5. Archive and resource protections

New checks in `app/conversion/validation.py`:

- Maximum 50,000 OOXML package entries.
- Maximum 500 MB total uncompressed package size.
- Maximum 200:1 compression ratio (with a 16 MB allowance floor).
- Rejection of non-ZIP containers and wrong OOXML content prefixes.

Pillow is capped at 40,000,000 pixels before rendering embedded images.
ReportLab renderers are bounded by the existing 50 MB upload and 120-second
timeout.

---

## 6. Attribution

The production distribution must include the BSD-3-Clause ReportLab notice and
the existing MIT/Apache-2.0 notices for the reused packages. Source license
files remain in their installed package directories and are documented in the
Phase 1–6 audits.

---

## 7. Unresolved dependency questions

- ReportLab is a new direct dependency; a legal review of its notice packaging
  for the final installer is still recommended.
- No spreadsheet calculation engine is included, so formulas remain
  uncalculated by design.
- No LibreOffice license decision is needed for Phase 7 because it remains
  unused and Conditional.
