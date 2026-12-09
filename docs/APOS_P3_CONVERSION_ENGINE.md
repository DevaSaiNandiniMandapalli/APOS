# APOS P3 - Conversion Engine Roadmap

**Date:** 25 November 2026  
**Status:** Audit/roadmap only. No new conversion fidelity claim.

---

## 1. Current conversion surface

| Tool | Engine | Status | Fidelity |
| --- | --- | --- | --- |
| PDF to Word | pypdf/pdfplumber/python-docx | Available | Approximate reading order/tables/images |
| PDF to Excel | pdfplumber/openpyxl | Available | Detected tables; no-table honesty |
| PDF to PowerPoint | pdfplumber/python-pptx | Available | Approximate positions; editable shapes |
| PDF to Images | PDF.js/Canvas | Available | Deterministic render |
| Images to PDF | pdf-lib/Canvas | Available | Re-encoded images |
| Office to PDF | LibreOffice adapter | **Conditional** | Not available without LibreOffice |
| Markdown to PDF | markdown-it/pdfmake | Available | Good for Markdown, not a Word layout engine |
| Word to PDF | python-docx/ReportLab | Available | Approximate layout |
| Excel to PDF | openpyxl/ReportLab | Available | Values/merged ranges; no charts/macros |
| CSV to PDF | APOS parser/ReportLab | Available | Tabular only |
| PowerPoint to PDF | python-pptx/ReportLab | Available | Slides/text/tables/images; no animations |
| PDF to HTML/Markdown | Not implemented | Gap | - |

---

## 2. Fidelity principle

APOS must report:

- What was preserved (text, tables, images, order, pages).
- What was reconstructed (paragraphs, columns, headings).
- What was not preserved (animations, macros, formulas, charts, exact fonts).
- What requires OCR.

No conversion is described as pixel-perfect or lossless unless independently validated.

---

## 3. P3 conversion phases

### P3.2 PDF to Markdown

- Browser-local text extraction.
- Heading/list/table heuristics with confidence labels.
- Page markers and empty-page report.
- Optional image export in ZIP.
- Tests against text/table/mixed fixtures.

### P3.3 PDF to HTML

- Self-contained HTML package.
- Escaped text; no PDF scripts.
- Embedded images.
- Approximate layout or reading-order mode.
- Offline open test and no-external-request test.

### P3.4 OCR-assisted conversion

- Detect image-only pages.
- Offer OCR before PDF→Office/HTML/Markdown.
- Label OCR confidence/limitations.
- Do not silently replace visible layout with OCR text.

### P3.5 Table fidelity

- Detect merged cells, row/column spans, multi-page tables.
- Preserve numeric/date types where safe.
- Report failed/ambiguous tables.
- Add regression fixtures for wide/tall tables.

### P3.6 Office→PDF

- Keep Conditional until LibreOffice is installed and tested.
- No fake "available" state.
- If enabled, compare page count/dimensions/text/images.
- Report font substitution.

### P3.7 Conversion validation

- Reopen every generated Office/PDF output.
- Compare rendered pages at low resolution for large layout changes.
- Compare text extraction/tables for content.
- Source hash unchanged.
- Batch mixed-format regression.

---

## 4. Candidate engine evaluation

| Need | Candidate | License | Status |
| --- | --- | --- | --- |
| Office render | LibreOffice headless | MPL-2.0 | Conditional, absent |
| PDF layout/text | pdfplumber/pypdf | MIT/BSD | In use |
| PDF render | PDF.js | Apache-2.0 | In use |
| DOCX/PPTX/XLSX | python-docx/python-pptx/openpyxl | MIT | In use |
| OCR | Tesseract.js | Apache-2.0 | In use, English only |
| HTML export | APOS code | Project | Planned |
| Markdown export | APOS code | Project | Planned |

No PyMuPDF/Ghostscript/AGPL engine is approved for the default stack.

---

## 5. Acceptance gates

- Real fixture coverage.
- Independent output inspection.
- No fake success when no tables/text exist.
- Limits/timeouts/cancellation.
- Security review.
- Browser E2E.
- Regression suite green.

## 6. Status

P3.2–P3.7 are roadmapped, not implemented. Current conversion tools retain their documented limitations.
