# APOS P3 - Spreadsheet Studio Roadmap

**Date:** 25 November 2026  
**Status:** Audit/roadmap only. Current tools are conversion/renderers, not a spreadsheet editor.

---

## 1. Current state

| Tool | What it really does | Limitation |
| --- | --- | --- |
| Excel to PDF | Reads XLSX with openpyxl, renders visible sheets as paginated PDF tables | No formula recalculation; no charts/macros/exact Excel print layout |
| CSV to PDF | Parses CSV/TSV and paginates a table | Not a spreadsheet viewer/editor |

No sheet viewer, cell editor, formula bar, sort/filter, chart editor or XLSX round-trip is implemented. The tool must not be described as a spreadsheet editor.

---

## 2. Gap

Live APOS has spreadsheet viewing/editing expectations. New APOS only renders spreadsheets to PDF.

Required future capabilities:

- Workbook/sheet navigation.
- Read-only cell grid with types/formats.
- Cell inspection (formula, cached value, number format).
- Sorting/filtering without mutating the source.
- CSV/XLSX export.
- Limited cell editing with formula preservation boundaries.
- Charts only where supported and validated.

---

## 3. Phased roadmap

### P3.5A Read-only XLSX viewer

- Parse workbook metadata and sheet dimensions.
- Render a bounded virtualized grid.
- Show formulas and cached values separately.
- No recalculation.
- Cell/range inspection.
- Limits: file size, sheets, rows, columns, cells.

Acceptance: real XLSX fixtures, sheet navigation, formula/cached values, no invented data, mobile layout.

### P3.5B Sort/filter and export

- Client-side sort/filter view only.
- Preserve original order in export unless user explicitly applies.
- CSV/XLSX export with explicit scope.
- No hidden formula recalculation.

### P3.5C Limited editing

Only after a separate design review:

- Edit cell values.
- Preserve unknown workbook parts.
- Keep formulas unless explicitly changed.
- Validate output by reopening with openpyxl and comparing sheets.
- Do not claim Excel-compatible recalculation.

### P3.5D Charts and advanced formatting

- Read chart metadata where possible.
- Do not promise chart editing until a supported rendering model exists.
- Preserve unsupported parts or refuse destructive export.

---

## 4. Security/limits

- No macros executed.
- No external links fetched.
- ZIP/XML archive bounds.
- Formula-looking text treated as data.
- CSV formula injection neutralized on export/PDF display when appropriate.
- Source unchanged.
- No spreadsheet database or server persistence.

---

## 5. Status

No spreadsheet viewer/editor is implemented in P3. Excel/CSV to PDF remain the only spreadsheet-studio capabilities.
