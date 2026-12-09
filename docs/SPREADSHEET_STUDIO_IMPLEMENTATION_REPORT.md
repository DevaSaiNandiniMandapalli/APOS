# Spreadsheet Studio Implementation Report

**Phase:** 7
**Date:** 22 November 2026
**Tools:** Excel to PDF, CSV to PDF
**Modes:** Local APOS service; browser-local

---

## 1. Tools and routes

| Tool | ID | Route | Mode | Status |
| --- | --- | --- | --- | --- |
| Excel to PDF | `excel-to-pdf` | `/tools/excel-to-pdf` | Local APOS service | **Available** |
| CSV to PDF | `csv-to-pdf` | `/tools/csv-to-pdf` | Browser-local | **Available** |

---

## 2. Source map

```text
apps/apos-api/app/conversion/excel_to_pdf.py
apps/apos-api/app/conversion/pdf_render_common.py
apps/apos-api/app/conversion/router.py
apps/apos-web/src/core/spreadsheet/csv-parser.ts
apps/apos-web/src/core/spreadsheet/csv-to-pdf.ts
apps/apos-web/src/features/spreadsheet-studio/ExcelToPdfTool.tsx
apps/apos-web/src/features/spreadsheet-studio/CsvToPdfTool.tsx
apps/apos-web/src/features/spreadsheet-studio/SpreadsheetStudioWorkspace.tsx
apps/apos-web/src/features/spreadsheet-studio/ids.ts
```

---

## 3. Excel to PDF

### Engine

- `openpyxl` 3.1.5 reads formulas and cached values.
- ReportLab 5.1.0 lays out landscape A4 tables.
- pypdf 7.1.1 reopens the output and requires extractable text.

### Behavior

- All visible worksheets are rendered; hidden sheets are omitted and reported.
- Sheet names become headings.
- Values, dates, times, booleans and numbers are formatted for display.
- Formula cells use a cached value when available; otherwise the formula text
  is shown literally.
- **No formula is executed or recalculated.**
- Basic bold first-row styling and grid lines are drawn.
- Merged ranges become ReportLab `SPAN` commands.
- Column widths are read and normalized to the page.
- Limits: 5,000 rows and 80 columns per sheet; truncation is reported.
- Charts, pivots, external links and macros are not rendered; warnings report
  their presence.
- Output page count and extractable text are validated.

### Safety

- `.xlsx` only; `.xls`, `.xlsm`, `.ods` and `.csv` are rejected by this tool.
- OOXML ZIP signature, manifest, entry-count, total-size and compression-ratio
  checks.
- External links are loaded with `keep_links=False` and never fetched.
- No macros execute.
- ReportLab cell text is escaped.

---

## 4. CSV to PDF

### Engine

APOS CSV parser plus pdf-lib 1.17.1. All processing is browser-local.

### Parser

- RFC4180-style quoted fields.
- Escaped `""` quotes.
- Embedded newlines.
- Automatic or explicit comma, tab or semicolon delimiter.
- UTF-8 BOM handling.
- Blank trailing rows ignored.
- Unclosed quotes produce a clear parse error.
- Formula-like values (`=`, `+`, `-`, `@`) are counted/warned but rendered as
  literal text. They are never evaluated.

### Renderer

- A4 portrait or landscape.
- Header row repeat on every page.
- Row wrapping and grid lines.
- Page footer.
- Limits: 5 MB, 20,000 rows, 100 columns, 200 pages.
- Output reopened with pdf-lib and page count checked.

---

## 5. Real output evidence

- `excel-to-pdf.pdf` - 2 pages; text includes `Sales`, `Notes`, `North`,
  `TRUE`, `2026-11-22`, `Merged summary heading`, and formula text
  `=SUM(B2:B3)`.
- `csv-to-pdf.pdf` - quoted `Paris, France`, embedded newline collapsed into
  the cell, and literal `=SUM(A1:A2)`.
- `csv-to-pdf-long.pdf` - 7 pages, header repeated, 180 data rows.

---

## 6. Tests

| Check | Result |
| --- | --- |
| XLSX two sheets | Pass |
| Dates/booleans/numbers | Pass |
| Formula text / no recalculation | Pass |
| Merged range | Pass |
| pypdf reopen | Pass |
| Wrong extension / malformed OOXML | Pass |
| CSV quoted comma | Pass |
| CSV embedded newline | Pass |
| CSV formula-like literal | Pass |
| CSV long-table pagination/header repeat | Pass (7 pages) |
| CSV empty/malformed input | Pass (unit tests) |
| Source unchanged | Pass |
| Local-service / browser-local disclosure | Pass |
| No external requests (both) | Pass |
| Responsive 2 tools × 9 viewports | Pass |
| Themes | Pass |

---

## 7. Limitations

- No Excel calculation engine.
- No charts, pivot visuals, macros or full Excel print layout.
- No `.xls`, `.xlsm` or `.ods` input.
- Rows/columns over the cap are truncated and reported.
- CSV output is a PDF table, not an editable spreadsheet.
- CSV wide tables may use small text or truncate tall cells.
- No CSV formula execution.
- No workbook editing or creation in Phase 7; those operations have no
  registered APOS tool.
