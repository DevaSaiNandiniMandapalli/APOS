"""XLSX workbook to PDF renderer.

openpyxl reads the workbook; ReportLab lays out each worksheet as a paginated
table. openpyxl does not calculate formulas: APOS uses cached values when they
exist and otherwise displays the formula text. No formula is executed.

Large workbooks (many megabytes or millions of cells) are streamed in
read-only mode with explicit per-sheet and per-workbook cell budgets, and
short cell values are rendered as plain table strings instead of Paragraph
flowables. Both keep conversion time bounded so the service never stalls on
raw log exports; truncation is always reported as a warning.
"""

from __future__ import annotations

from datetime import date, datetime, time
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    PageBreak,
    Paragraph as PdfParagraph,
    SimpleDocTemplate,
    Spacer,
    Table as PdfTable,
    TableStyle,
)

from app.conversion.errors import ConversionError, ConversionResult
from app.conversion.pdf_render_common import (
    clean_text,
    ensure_fonts,
    glyph_fallback_count,
    heading_style,
    body_style,
    safe_markup,
    validate_pdf_output,
    warning,
)

_PAGE = landscape(A4)
_MARGIN = 12 * mm
_CONTENT_WIDTH = _PAGE[0] - (2 * _MARGIN)
_MAX_ROWS = 5_000
_MAX_COLUMNS = 80
# Budgets that keep rendering time bounded on log-export workbooks.
_MAX_CELLS_PER_SHEET = 10_000
_MAX_CELLS_TOTAL = 60_000
# Workbooks above this size stream in read-only mode instead of a full load.
_STREAM_LOAD_BYTES = 1_500_000
# Cell values up to this length render as plain strings (fast path); longer
# values use a wrapped Paragraph so nothing overflows the cell.
_PLAIN_TEXT_LIMIT = 48


def _format_value(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, datetime):
        if value.time() == time(0, 0):
            return value.strftime("%Y-%m-%d")
        return value.strftime("%Y-%m-%d %H:%M")
    if isinstance(value, date):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, time):
        return value.strftime("%H:%M:%S")
    if isinstance(value, float):
        if value.is_integer() and abs(value) < 1e15:
            return str(int(value))
        return format(value, ".12g")
    return clean_text(value)


def _display_value(raw: object, cached: object) -> tuple[str, bool, bool]:
    """Return (display text, is_formula, has_cached_value)."""

    if isinstance(raw, str) and raw.startswith("="):
        if cached is not None:
            return _format_value(cached), True, True
        return clean_text(raw), True, False
    return _format_value(raw), False, False


def _cell_object(display: str, header: bool, cell_style, header_style):
    if not display:
        return ""
    if len(display) <= _PLAIN_TEXT_LIMIT and "\n" not in display:
        return display
    return PdfParagraph(
        safe_markup(display.replace("\n", " ")),
        header_style if header else cell_style,
    )


def _column_widths(sheet, columns: int, streaming: bool) -> list[float]:
    declared_widths = []
    for column_index in range(1, columns + 1):
        letter = get_column_letter(column_index)
        width = 70.0
        try:
            dimension = sheet.column_dimensions.get(letter)
        except Exception:  # noqa: BLE001 - read-only mode may not expose widths
            dimension = None
        if dimension and getattr(dimension, "width", None):
            width = dimension.width * 7.0
        declared_widths.append(max(32.0, min(220.0, width)))
    total = sum(declared_widths) or 1.0
    return [_CONTENT_WIDTH * (value / total) for value in declared_widths]


def _sheet_bounds(sheet, streaming: bool, remaining_cells: int) -> tuple[int, int, bool, bool]:
    """Compute the renderable row/column window under all budgets."""

    try:
        raw_rows = int(sheet.max_row or 1)
        raw_columns = int(sheet.max_column or 1)
    except Exception:  # noqa: BLE001 - read-only dimension fallback
        raw_rows, raw_columns = 1, 1
    rows = min(max(1, raw_rows), _MAX_ROWS)
    columns = min(max(1, raw_columns), _MAX_COLUMNS)
    sheet_truncated = raw_rows > rows or raw_columns > columns
    global_truncated = False
    if rows * columns > _MAX_CELLS_PER_SHEET:
        rows = max(1, _MAX_CELLS_PER_SHEET // columns)
        sheet_truncated = True
    if rows * columns > remaining_cells:
        fitted = max(1, remaining_cells // columns)
        if fitted < rows:
            rows = fitted
            sheet_truncated = True
            global_truncated = True
    return rows, columns, sheet_truncated, global_truncated


def _sheet_grid_normal(sheet, cached_sheet, rows: int, columns: int):
    """Build the display grid with random-access worksheets."""

    grid: list[list[tuple[str, bool, bool]]] = []
    for row_index in range(1, rows + 1):
        row_values: list[tuple[str, bool, bool]] = []
        for column_index in range(1, columns + 1):
            cached = (
                cached_sheet.cell(row_index, column_index)
                if cached_sheet is not None
                else None
            )
            row_values.append(
                _display_value(
                    sheet.cell(row_index, column_index).value,
                    cached.value if cached is not None else None,
                )
            )
        grid.append(row_values)
    return grid


def _sheet_grid_streaming(sheet, cached_workbook, sheet_title: str,
                          rows: int, columns: int):
    """Build the display grid by streaming rows from a read-only workbook.

    The cached-value workbook is opened lazily, only when a formula is
    actually encountered, so formula-free log exports parse once.
    """

    raw_rows: list[list[object]] = []
    for row in sheet.iter_rows(
        min_row=1, max_row=rows, max_col=columns, values_only=True
    ):
        raw_rows.append(list(row))
    while len(raw_rows) < rows:
        raw_rows.append([None] * columns)

    grid: list[list[tuple[str, bool, bool]]] = []
    for raw_row in raw_rows:
        grid.append([_display_value(raw, None) for raw in raw_row[:columns]])

    needs_cache = any(display[1] for row in grid for display in row)
    if needs_cache and cached_workbook is not None:
        cached_sheet = cached_workbook[sheet_title]
        cached_rows: list[list[object]] = []
        for row in cached_sheet.iter_rows(
            min_row=1, max_row=rows, max_col=columns, values_only=True
        ):
            cached_rows.append(list(row))
        for row_index in range(min(len(raw_rows), len(cached_rows))):
            for column_index in range(columns):
                if grid[row_index][column_index][1]:  # formula cell
                    cached = (
                        cached_rows[row_index][column_index]
                        if column_index < len(cached_rows[row_index])
                        else None
                    )
                    grid[row_index][column_index] = _display_value(
                        raw_rows[row_index][column_index], cached
                    )
    return grid


def _sheet_spans(sheet, rows: int, columns: int, streaming: bool) -> list[tuple]:
    spans: list[tuple] = []
    if streaming:
        try:
            ranges = list(sheet.merged_cells.ranges)  # type: ignore[attr-defined]
        except Exception:  # noqa: BLE001 - read-only mode may not expose merges
            return spans
    else:
        ranges = list(sheet.merged_cells.ranges)
    for merged in ranges:
        if merged.min_row > rows or merged.min_col > columns:
            continue
        min_col = merged.min_col - 1
        max_col = min(merged.max_col, columns) - 1
        min_row = merged.min_row - 1
        max_row_span = min(merged.max_row, rows) - 1
        if min_col == max_col and min_row == max_row_span:
            continue
        spans.append(("SPAN", (min_col, min_row), (max_col, max_row_span)))
    return spans


def _build_table(grid, columns: int, spans: list[tuple], widths: list[float]) -> PdfTable:
    cell_style = ParagraphStyle(
        "AposSpreadsheetCell",
        fontName="AposSans",
        fontSize=7.2,
        leading=8.6,
        textColor=colors.HexColor("#161616"),
    )
    header_style = ParagraphStyle(
        "AposSpreadsheetHeader",
        fontName="AposSans-Bold",
        fontSize=7.2,
        leading=8.6,
        textColor=colors.HexColor("#111111"),
    )
    data: list[list[object]] = []
    for row_index, row in enumerate(grid):
        data.append(
            [
                _cell_object(display[0], row_index == 0, cell_style, header_style)
                for display in row
            ]
        )
    table = PdfTable(
        data,
        colWidths=widths,
        repeatRows=1,
        splitByRow=1,
    )
    style = [
        ("FONTNAME", (0, 0), (-1, -1), "AposSans"),
        ("FONTSIZE", (0, 0), (-1, -1), 7.2),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#161616")),
        ("FONTNAME", (0, 0), (-1, 0), "AposSans-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#b8b8b8")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 2),
        ("RIGHTPADDING", (0, 0), (-1, -1), 2),
        ("TOPPADDING", (0, 0), (-1, -1), 1.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eeeeee")),
    ]
    style.extend(spans)
    table.setStyle(TableStyle(style))
    return table


def convert_excel_to_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    ensure_fonts()
    glyphs_before = glyph_fallback_count()
    streaming = False
    try:
        file_size = input_path.stat().st_size
    except OSError:
        file_size = 0
    if file_size > _STREAM_LOAD_BYTES:
        streaming = True
    try:
        workbook = load_workbook(
            str(input_path),
            data_only=False,
            read_only=streaming,
            keep_vba=False,
            keep_links=False,
        )
        cached_workbook = None
        if not streaming:
            cached_workbook = load_workbook(
                str(input_path),
                data_only=True,
                read_only=False,
                keep_vba=False,
                keep_links=False,
            )
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-workbook",
            "This XLSX workbook could not be opened. It may be damaged or not an Excel workbook.",
        ) from error

    story: list[object] = []
    warnings = []
    rendered_sheets = 0
    total_rows = 0
    total_cells = 0
    total_columns = 0
    formulas = 0
    cached_formulas = 0
    workbook_truncated = False
    hidden_sheets = [
        sheet.title for sheet in workbook.worksheets if sheet.sheet_state != "visible"
    ]
    for sheet in workbook.worksheets:
        if sheet.sheet_state != "visible":
            continue
        rows, columns, sheet_truncated, global_truncated = _sheet_bounds(
            sheet, streaming, max(1, _MAX_CELLS_TOTAL - total_cells)
        )
        if global_truncated:
            workbook_truncated = True
        if streaming:
            grid = _sheet_grid_streaming(
                sheet, None, sheet.title, rows, columns
            )
            if any(display[1] for row in grid for display in row):
                # Formulas present: open the cached-value workbook lazily.
                if cached_workbook is None:
                    try:
                        cached_workbook = load_workbook(
                            str(input_path),
                            data_only=True,
                            read_only=True,
                            keep_vba=False,
                            keep_links=False,
                        )
                    except Exception:  # noqa: BLE001
                        cached_workbook = None
                grid = _sheet_grid_streaming(
                    sheet, cached_workbook, sheet.title, rows, columns
                )
        else:
            cached_sheet = (
                cached_workbook[sheet.title] if cached_workbook is not None else None
            )
            grid = _sheet_grid_normal(sheet, cached_sheet, rows, columns)

        if rows == 1 and columns == 1 and not grid[0][0][0]:
            continue
        spans = _sheet_spans(sheet, rows, columns, streaming)
        widths = _column_widths(sheet, columns, streaming)
        table = _build_table(grid, columns, spans, widths)

        if rendered_sheets:
            story.append(PageBreak())
        story.append(PdfParagraph(safe_markup(clean_text(sheet.title)), heading_style(2)))
        story.append(PdfParagraph(f"{rows} row(s) × {columns} column(s)", body_style(8)))
        if sheet_truncated:
            try:
                source_rows = int(sheet.max_row or rows)
                source_columns = int(sheet.max_column or columns)
            except Exception:  # noqa: BLE001
                source_rows, source_columns = rows, columns
            warnings.append(
                warning(
                    "sheet-truncated",
                    f"Sheet {sheet.title} was truncated to {rows} of {source_rows} rows and {columns} of {source_columns} columns to keep the conversion bounded.",
                )
            )
        sheet_formulas = sum(1 for row in grid for display in row if display[1])
        sheet_cached = sum(1 for row in grid for display in row if display[1] and display[2])
        if sheet_formulas:
            warnings.append(
                warning(
                    "formulas-not-calculated",
                    f"Sheet {sheet.title} contains {sheet_formulas} formula cell(s). APOS does not recalculate formulas; cached values are used when available and formula text is shown otherwise.",
                )
            )
        if getattr(sheet, "_charts", None):
            warnings.append(
                warning(
                    "charts-not-rendered",
                    f"Sheet {sheet.title} contains charts; charts are not rendered in the PDF.",
                )
            )
        if getattr(sheet, "_pivots", None):
            warnings.append(
                warning(
                    "pivots-not-rendered",
                    f"Sheet {sheet.title} contains pivot tables; pivot output is rendered only if it exists as ordinary cells.",
                )
            )
        story.append(table)
        story.append(Spacer(1, 5))
        rendered_sheets += 1
        total_rows += rows
        total_columns = max(total_columns, columns)
        total_cells += rows * columns
        formulas += sheet_formulas
        cached_formulas += sheet_cached

    if streaming:
        try:
            workbook.close()
            if cached_workbook is not None:
                cached_workbook.close()
        except Exception:  # noqa: BLE001
            pass

    if hidden_sheets:
        warnings.append(
            warning(
                "hidden-sheets",
                f"{len(hidden_sheets)} hidden worksheet(s) were omitted: {', '.join(hidden_sheets[:8])}.",
            )
        )
    if workbook_truncated:
        warnings.append(
            warning(
                "workbook-truncated",
                f"The workbook exceeds the {_MAX_CELLS_TOTAL} cell render budget; some sheets were shortened. Export the specific sheets you need for a complete print.",
            )
        )
    if getattr(workbook, "_external_links", None):
        warnings.append(
            warning(
                "external-links",
                "The workbook contains external links. They are not fetched or resolved.",
            )
        )
    if not story:
        raise ConversionError(
            "empty-workbook",
            "The workbook has no visible sheets with renderable cells.",
        )
    warnings.append(
        warning(
            "spreadsheet-renderer",
            "Excel to PDF uses the APOS spreadsheet renderer. It preserves cell content, basic formatting, merged ranges and sheet names, not full Excel print layout or formula recalculation.",
        )
    )
    if glyph_fallback_count() > glyphs_before:
        warnings.append(
            warning(
                "symbols-approximated",
                "Some special symbols (arrows, checkboxes or box-drawing characters) are not available in the built-in PDF font and were drawn as ASCII equivalents.",
            )
        )

    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=_PAGE,
        leftMargin=_MARGIN,
        rightMargin=_MARGIN,
        topMargin=10 * mm,
        bottomMargin=10 * mm,
        title=output_path.stem,
        author="APOS",
        creator="APOS Spreadsheet Renderer",
    )
    try:
        doc.build(story)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "render-failed",
            "The workbook could not be rendered to PDF.",
            status_code=500,
        ) from error

    pages, text = validate_pdf_output(output_path, require_text=True)
    return ConversionResult(
        summary={
            "pages": pages,
            "sheets": rendered_sheets,
            "rows": total_rows,
            "maxColumns": total_columns,
            "cells": total_cells,
            "formulas": formulas,
            "cachedFormulaValues": cached_formulas,
            "renderer": "APOS XLSX content renderer",
            "outputBytes": output_path.stat().st_size,
        },
        warnings=warnings,
    )
