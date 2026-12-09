"""PDF to editable XLSX.

Tables are detected with pdfplumber, reconstructed as real spreadsheet cells and
validated by reopening the workbook. A PDF with no detectable tables returns a
clear ``no-tables`` result instead of an empty, misleading workbook.
"""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .config import MAX_TABLE_CELLS, MAX_TABLE_ROWS
from .errors import ConversionError, ConversionResult, ConversionWarning
from .pdf_common import PageTable, iterate_structures, normalize_numeric
from .validation import safe_output_stem

_HEADER_FILL = PatternFill("solid", fgColor="F2F2F2")
_HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="111111")
_BODY_FONT = Font(name="Calibri", size=10.5, color="222222")
_THIN = Side(style="thin", color="D0D0D0")
_BORDER = Border(left=_THIN, right=_THIN, top=_THIN, bottom=_THIN)
_TEXT_WARNING = (
    "Some numeric-looking values were kept as text to avoid changing identifiers "
    "or losing leading zeros."
)


def _set_text(cell, value: str) -> None:
    cell.value = value
    # Prevent a leading '=' from becoming a spreadsheet formula. openpyxl
    # would otherwise treat imported PDF text as executable formula content.
    cell.data_type = "s"


def _write_cell(cell, raw: str) -> bool:
    text = str(raw or "").strip()
    if not text:
        cell.value = ""
        cell.data_type = "s"
        return False
    numeric = normalize_numeric(text)
    if numeric is not None:
        value, number_format = numeric
        cell.value = value
        cell.number_format = number_format
        return True
    _set_text(cell, text)
    return False


def _sheet_title(page_number: int, table_number: int, used: set[str]) -> str:
    base = f"P{page_number} T{table_number}"
    candidate = base[:31]
    counter = 2
    while candidate in used:
        suffix = f" ({counter})"
        candidate = f"{base[: 31 - len(suffix)]}{suffix}"
        counter += 1
    used.add(candidate)
    return candidate


def _fill_table_sheet(worksheet, table: PageTable) -> tuple[int, int, bool]:
    column_count = max(len(row) for row in table.rows)
    text_kept = False
    for row_index, row in enumerate(table.rows, start=1):
        for column_index in range(column_count):
            raw = row[column_index] if column_index < len(row) else ""
            cell = worksheet.cell(row=row_index, column=column_index + 1)
            numeric = _write_cell(cell, raw)
            if raw.strip() and not numeric:
                # A value that looks numeric but was deliberately preserved as
                # text (identifiers, formula-like strings) triggers the warning.
                if normalize_numeric(raw) is None and any(
                    character.isdigit() for character in raw
                ) and len(raw.strip()) <= 40:
                    text_kept = text_kept or raw.strip()[:1] in {"0", "=", "+", "@"}
            cell.font = _HEADER_FONT if row_index == 1 else _BODY_FONT
            cell.border = _BORDER
            if row_index == 1:
                cell.fill = _HEADER_FILL
            cell.alignment = Alignment(
                vertical="top", wrap_text=row_index == 1
            )

    for column_index in range(1, column_count + 1):
        longest = 10
        for row_index in range(1, len(table.rows) + 1):
            value = worksheet.cell(row=row_index, column=column_index).value
            longest = max(longest, len(str(value)) if value is not None else 0)
        worksheet.column_dimensions[get_column_letter(column_index)].width = min(
            42, max(12, longest + 2)
        )
    worksheet.freeze_panes = "A2"
    if len(table.rows) > 1:
        worksheet.auto_filter.ref = (
            f"A1:{get_column_letter(column_count)}{len(table.rows)}"
        )
    return len(table.rows), column_count, text_kept


def _add_summary_sheet(
    workbook: Workbook,
    *,
    source_name: str,
    pages_processed: int,
    tables: int,
    worksheets: int,
    rows: int,
    columns: int,
    warnings: list[ConversionWarning],
) -> None:
    sheet = workbook.create_sheet("Summary", 0)
    sheet["A1"] = "APOS PDF to Excel conversion"
    sheet["A1"].font = Font(name="Calibri", size=15, bold=True, color="B42318")
    entries = [
        ("Source", safe_output_stem(source_name)),
        ("Pages processed", pages_processed),
        ("Tables detected", tables),
        ("Data worksheets", worksheets),
        ("Rows extracted", rows),
        ("Columns (widest table)", columns),
        ("Editable cells", "Yes"),
    ]
    row_index = 3
    for label, value in entries:
        sheet.cell(row=row_index, column=1, value=label).font = Font(
            name="Calibri", bold=True, color="5F636B"
        )
        cell = sheet.cell(row=row_index, column=2)
        if isinstance(value, int):
            cell.value = value
        else:
            _set_text(cell, value)
        row_index += 1

    row_index += 1
    sheet.cell(row=row_index, column=1, value="Warnings").font = Font(
        name="Calibri", bold=True, color="5F636B"
    )
    row_index += 1
    if warnings:
        for warning in warnings:
            _set_text(
                sheet.cell(row=row_index, column=1), warning.message
            )
            row_index += 1
    else:
        _set_text(sheet.cell(row=row_index, column=1), "No conversion warnings.")
    sheet.column_dimensions["A"].width = 64
    sheet.column_dimensions["B"].width = 28


def convert_pdf_to_excel(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    structures, warnings = iterate_structures(input_path, include_images=False)
    detected: list[tuple[int, int, PageTable]] = []
    for structure in structures:
        for table_index, table in enumerate(structure.tables, start=1):
            detected.append((structure.page_number, table_index, table))

    if not detected:
        raise ConversionError(
            "no-tables",
            "No extractable tables were found. This converter preserves table cells; use PDF to Word for paragraph text, or OCR first if this is a scanned document.",
            warnings=warnings,
        )

    total_rows = sum(table.row_count for _, _, table in detected)
    if total_rows > MAX_TABLE_ROWS * max(1, len(detected)):
        raise ConversionError(
            "table-limit",
            "The detected tables are too large to convert safely.",
        )

    workbook = Workbook()
    # Remove the default sheet after the summary is added so the data sheet
    # count is accurate.
    workbook.remove(workbook.active)
    used_titles: set[str] = set()
    total_columns = 0
    text_kept = False
    data_sheets = 0
    for page_number, table_number, table in detected:
        if table.row_count > MAX_TABLE_ROWS:
            raise ConversionError(
                "table-limit",
                f"Page {page_number} contains a table with {table.row_count} rows. The limit is {MAX_TABLE_ROWS}.",
            )
        worksheet = workbook.create_sheet(
            _sheet_title(page_number, table_number, used_titles)
        )
        rows, columns, kept = _fill_table_sheet(worksheet, table)
        total_columns = max(total_columns, columns)
        text_kept = text_kept or kept
        data_sheets += 1
        if rows * columns > MAX_TABLE_CELLS:
            raise ConversionError(
                "table-limit",
                f"Page {page_number} table {table_number} is too large to convert safely.",
            )

    if text_kept:
        warnings.append(ConversionWarning("values-kept-as-text", _TEXT_WARNING))
    warnings.append(
        ConversionWarning(
            "table-heuristic",
            "Table detection is heuristic. Text boxes without ruling lines and merged cells may be reconstructed differently from the PDF.",
        )
    )

    _add_summary_sheet(
        workbook,
        source_name=original_name,
        pages_processed=len(structures),
        tables=len(detected),
        worksheets=data_sheets,
        rows=total_rows,
        columns=total_columns,
        warnings=warnings,
    )
    workbook.active = 0

    try:
        workbook.save(output_path)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-failed", "The Excel workbook could not be written.", status_code=500
        ) from error

    try:
        reopened = load_workbook(output_path, read_only=False, data_only=False)
        sheet_count = len(reopened.sheetnames)
        data_sheet_count = max(0, sheet_count - 1)
        summary_cells = reopened["Summary"].max_row
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-invalid",
            "The generated Excel workbook could not be reopened for validation.",
            status_code=500,
        ) from error

    if data_sheet_count != data_sheets or summary_cells < 5:
        raise ConversionError(
            "output-invalid",
            "The generated Excel workbook did not pass structural validation.",
            status_code=500,
        )

    return ConversionResult(
        summary={
            "converter": "pdf-to-excel",
            "pagesProcessed": len(structures),
            "tablesDetected": len(detected),
            "worksheetsGenerated": data_sheets,
            "rowsExtracted": total_rows,
            "widestTableColumns": total_columns,
            "validatedSheets": sheet_count,
            "editable": True,
        },
        warnings=warnings,
    )
