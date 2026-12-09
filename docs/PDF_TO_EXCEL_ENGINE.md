# PDF to Excel Engine

**Tool ID:** `pdf-to-excel`
**Route:** `/tools/pdf-to-excel`
**Mode:** Local APOS service (`127.0.0.1:8000`)
**Status:** Available
**Output:** Genuine editable `.xlsx`

---

## 1. Why this is a real spreadsheet

Tables are detected from PDF geometry, extracted as rows/columns and written as
spreadsheet cells. The workbook is not an image and does not contain a
screenshot. It is reopened with `openpyxl` before return.

---

## 2. Libraries

| Library | Version | Licence | Role |
| --- | --- | --- | --- |
| pdfplumber | 0.11.11 | MIT | Table detection and cell extraction |
| openpyxl | 3.1.5 | MIT | XLSX worksheets, values, number formats |
| pypdf | 7.1.1 | BSD-3-Clause | Page count/encryption validation |

No AGPL/GPL component is used.

---

## 3. Pipeline

```text
Upload PDF
  → PDF signature, size ≤ 50 MB, pages ≤ 300, not encrypted
  → pdfplumber page.find_tables()
  → table.extract() rows
  → trim/pad columns
  → classify cell values
  → create one worksheet per table
  → create Summary worksheet
  → reopen workbook with openpyxl
  → return one-time download token
```

If no table is detected, the API returns a clear `no-tables` error. It does not
create an empty workbook that implies a successful extraction.

---

## 4. Cell typing

| PDF text | Excel value | Number format |
| --- | --- | --- |
| `120` | 120 | `0` |
| `$1,240.50` | 1240.5 | `$#,##0.00` |
| `18.5%` | 0.185 | `0.00%` |
| `00123` | `"00123"` (text) | General |
| `=SUM(A1:A2)` | text | General |
| `North` | text | General |

Rules:

- Currency symbols in the cell become a cell number format; the displayed value
  is preserved.
- Percentages are stored as decimals with a percent format.
- Leading-zero identifiers and 13+ digit identifiers stay text.
- Formula-like text (`=`, `+`, `@`) is forced to string type to prevent spreadsheet
  formula injection from PDF content.
- Ambiguous values stay text rather than being silently changed.

---

## 5. Workbook structure

- `Summary` worksheet (first, active):
  - Source document name.
  - Pages processed.
  - Tables detected.
  - Data worksheets.
  - Rows extracted.
  - Widest table columns.
  - Editable cells.
  - Warnings.
- One worksheet per table: `P{page} T{table}`.
- Header row styled bold with a light fill.
- Thin borders, frozen header row and auto-filter where there is more than one row.
- Column widths computed from content, capped at 42 characters.

---

## 6. Validation

- `openpyxl.load_workbook()` reopens the output.
- The number of data sheets must match the number of tables.
- The summary sheet must contain the expected rows.
- E2E fixture `phase4-table.pdf`:
  - 2 pages, 2 tables, 3 sheets including Summary.
  - `P1 T1`: `North`, `120`, `1240.5`, `0.185`, `"00123"`.
  - Currency/percent number formats verified.
- `sample-3page.pdf` returns `no-tables` (no misleading workbook).

---

## 7. Limitations

- Best on ruled or digitally generated tables.
- Tables without ruling lines may be detected only when pdfplumber's text
  strategy succeeds.
- Merged cells are not reliably exposed; cells may be flattened.
- Table continuation across pages is not merged into one sheet.
- Formulas in the PDF are treated as text, never executed.
- PDFs with no tables fail with an explicit result.
- Password-protected PDFs are rejected.
- Maximum 300 pages / 50 MB; table row/cell limits are enforced.

---

## 8. API contract

```http
POST /api/convert/pdf-to-excel
Content-Type: multipart/form-data
file=<PDF>
```

Response summary includes:

```json
{
  "pagesProcessed": 2,
  "tablesDetected": 2,
  "worksheetsGenerated": 2,
  "rowsExtracted": 9,
  "widestTableColumns": 5,
  "validatedSheets": 3,
  "editable": true
}
```

`no-tables`:

```json
{
  "detail": {
    "code": "no-tables",
    "message": "No extractable tables were found. …"
  }
}
```

---

## 9. Source

- UI: `apps/apos-web/src/features/conversion/PdfToExcelTool.tsx`
- Endpoint: `apps/apos-api/app/conversion/router.py`
- Converter: `apps/apos-api/app/conversion/pdf_to_excel.py`
- Table/position helpers: `apps/apos-api/app/conversion/pdf_common.py`
- Tests: `apps/apos-api/tests/test_converters.py`, `test_api.py`
- E2E: `scripts/verification/phase4-tools-check.mjs`
