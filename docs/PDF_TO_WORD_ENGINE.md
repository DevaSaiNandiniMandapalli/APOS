# PDF to Word Engine

**Tool ID:** `pdf-to-word`
**Route:** `/tools/pdf-to-word`
**Mode:** Local APOS service (`127.0.0.1:8000`)
**Status:** Available
**Output:** Genuine editable `.docx`

---

## 1. Why this is a real Word document

The converter extracts actual PDF text, positions, tables and embedded images and
writes them into Word paragraphs, Word tables and inline pictures. It does not
place a screenshot of each page into the document.

The output is reopened with `python-docx` before being returned. The E2E suite
independently reopens the downloaded DOCX and counts paragraphs, tables, images
and text.

---

## 2. Libraries

| Library | Version | Licence | Role |
| --- | --- | --- | --- |
| pypdf | 7.1.1 | BSD-3-Clause | PDF page tree, embedded images, validation |
| pdfplumber | 0.11.11 | MIT | Text with positions, fonts, ruled tables |
| python-docx | 1.2.0 | MIT | DOCX paragraphs, headings, tables, images |
| Pillow | 13.0.0 | MIT-CMU | Embedded image normalization |

No PyMuPDF, MuPDF, pdf2docx, Ghostscript, Poppler or LibreOffice is used.

---

## 3. Pipeline

```text
Upload PDF
  → extension + MIME + %PDF header
  → size ≤ 50 MB
  → pypdf page count ≤ 300
  → reject encrypted PDFs
  → pdfplumber word extraction with font size/name
  → table detection (ruled heuristic)
  → filter words inside table regions
  → group words into lines / paragraphs
  → detect headings from font size and bold fonts
  → extract embedded images (pypdf + Pillow, max 150)
  → build DOCX in flow or page-preserving mode
  → reopen DOCX with python-docx
  → return one-time download token
```

---

## 4. Text and reading order

- Words are grouped by vertical position with a tolerance based on font size.
- Lines are merged into paragraphs using vertical gaps and indentation changes.
- Hyphenated line endings are not blindly removed; text is normalized to single
  spaces.
- Font sizes above the page body size become headings (`h1`–`h3`).
- Short bold lines without terminal punctuation can become `h3`.
- Table text is excluded from paragraph reconstruction to avoid duplication.
- Unicode is preserved: the test corpus covers accented Latin, Greek and
  Cyrillic text (`Café`, `Ελληνικά`, `Кириллица`).

Reading order for multi-column documents is best-effort. The converter does not
claim exact column reconstruction.

---

## 5. Tables

- `pdfplumber.find_tables()` detects ruled tables and text-aligned tables.
- Each table is written as a real Word table with the `Table Grid` style.
- Header row cells are bold.
- Cell text is preserved; rows are padded to the widest row.
- Merged cells are not reliably exposed by the parser; this is documented.
- A table that exceeds safety limits fails the conversion with a clear error.

---

## 6. Images

- `pypdf` embedded images are decoded with Pillow, EXIF orientation normalized,
  and saved as PNG.
- Images smaller than 24 × 24 px are skipped.
- Duplicate image bytes on one page are skipped.
- Images larger than 2400 px on the longest side are downscaled.
- Up to 150 images per conversion.
- Images are placed after the page's text/table blocks with a centered
  paragraph. Their original absolute z-order/position is not reproduced in Word.

---

## 7. Conversion modes

The UI offers two honest modes:

### Editable document (`flow`)

Continuous Word flow in reading order. Page boundaries may move as Word reflows
content. No fake absolute positioning is used.

### Page-preserving (`pages`)

Each source page starts a Word section with the source page size and orientation.
Text remains editable. This preserves page boundaries but still does not pin text
to absolute PDF coordinates, because Word is a flow format and python-docx does
not provide reliable anchored text frames.

A "screenshot with an invisible text layer" mode is deliberately not offered.

---

## 8. Validation

Before return:

- `Document(output_path)` must load.
- At least one paragraph, table or inline image must exist.
- Summary records paragraph, heading, table, row and image counts.

E2E evidence (`phase4-report.pdf`):

- 15 paragraphs, 2 tables, 1 image.
- Text includes “APOS Quarterly Report” and “Summary”.
- Table cells include “North”, “120”, “$1,240.50”.
- Unicode fixture preserves `Café`, `€25.00`, `Ελληνικά`, `Кириллица`.

---

## 9. Limitations

- Scanned/image-only PDFs return `no-extractable-text`; OCR is required.
- Complex multi-column, overlapping or absolutely positioned layouts are
  approximate.
- Fonts are not embedded from the PDF; Word substitutes Calibri unless the user
  applies another font.
- Embedded image positions/z-order may differ.
- Merged table cells may be flattened.
- Password-protected PDFs are rejected.
- Maximum 300 pages and 50 MB per job.
- Layout-preserving mode preserves page sections, not exact coordinates.

---

## 10. API contract

```http
POST /api/convert/pdf-to-word
Content-Type: multipart/form-data
file=<PDF>
options={"mode":"flow"|"pages"}
```

Response:

```json
{
  "jobId": "…",
  "downloadUrl": "/api/convert/download/<job>/<token>",
  "output": {"name": "report-converted.docx", "mimeType": "…wordprocessingml.document", "size": 39800},
  "warnings": [{"code": "layout-approximation", "message": "…"}],
  "summary": {"pagesProcessed": 3, "paragraphsWritten": 12, "tablesWritten": 2, "imagesWritten": 1}
}
```

The output token is single-use and expires after ten minutes.

---

## 11. Source

- UI: `apps/apos-web/src/features/conversion/PdfToWordTool.tsx`
- Contracts/client: `apps/apos-web/src/core/conversion/`
- Service endpoint: `apps/apos-api/app/conversion/router.py`
- Converter: `apps/apos-api/app/conversion/pdf_to_word.py`
- Shared parsing: `apps/apos-api/app/conversion/pdf_common.py`
- API tests: `apps/apos-api/tests/test_converters.py`, `test_api.py`
- E2E: `scripts/verification/phase4-tools-check.mjs`
