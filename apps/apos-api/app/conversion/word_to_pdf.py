"""Content-preserving DOCX to PDF renderer.

This is an APOS renderer, not LibreOffice. It preserves document text, basic run
formatting, headings, simple lists, tables, inline images and page breaks. It
does not claim Word-identical pagination or advanced layout fidelity.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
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
    alignment_style,
    body_style,
    clean_text,
    ensure_fonts,
    glyph_fallback_count,
    heading_style,
    paragraph_markup,
    render_image,
    safe_markup,
    validate_pdf_output,
    warning,
)

_PAGE_MARGIN = 16 * mm
_CONTENT_WIDTH = A4[0] - (2 * _PAGE_MARGIN)


def _iter_blocks(document):
    for child in document.element.body.iterchildren():
        if child.tag == qn("w:p"):
            yield Paragraph(child, document)
        elif child.tag == qn("w:tbl"):
            yield Table(child, document)


def _heading_level(paragraph: Paragraph) -> int | None:
    name = (paragraph.style.name if paragraph.style is not None else "").lower()
    if name.startswith("title"):
        return 1
    for level in range(1, 5):
        if name == f"heading {level}" or name.startswith(f"heading {level} "):
            return level
    return None


def _is_list(paragraph: Paragraph) -> bool:
    name = (paragraph.style.name if paragraph.style is not None else "").lower()
    return "list bullet" in name or "list number" in name


def _paragraph_markup(paragraph: Paragraph) -> str:
    parts: list[str] = []
    for run in paragraph.runs:
        text = clean_text(run.text)
        if not text:
            continue
        text = paragraph_markup(
            text,
            bold=bool(run.bold),
            italic=bool(run.italic),
            underline=bool(run.underline),
        )
        text = text.replace("\n", "<br/>")
        parts.append(text)
    if not parts and paragraph.text:
        parts.append(paragraph_markup(paragraph.text))
    return "".join(parts)


def _extract_paragraph_images(paragraph: Paragraph, image_dir: Path, start: int):
    images = []
    blips = paragraph._p.xpath(".//a:blip")
    for index, blip in enumerate(blips):
        relation_id = blip.get(qn("r:embed"))
        if not relation_id:
            continue
        try:
            part = paragraph.part.related_parts[relation_id]
            blob = part.blob
        except (KeyError, AttributeError):
            continue
        content_type = getattr(part, "content_type", "image/png")
        suffix = ".jpg" if "jpeg" in content_type else ".png"
        path = image_dir / f"word-image-{start + index}{suffix}"
        path.write_bytes(blob)
        images.append(path)
    return images


def _table_flowable(table: Table) -> tuple[PdfTable, int, int]:
    row_count = len(table.rows)
    if row_count == 0:
        return PdfTable([[""]], colWidths=[_CONTENT_WIDTH]), 0, 0
    max_columns = max((len(row.cells) for row in table.rows), default=1)
    # Wide tables get proportionally smaller cell text so tokens fit their
    # narrow columns instead of being split mid-word.
    font_size = 8.5
    if max_columns > 6:
        font_size = max(6.0, 8.5 * 6.0 / max_columns)
    data: list[list[object]] = []
    spans: list[tuple[str, tuple[int, int], tuple[int, int]]] = []
    cell_style = ParagraphStyle(
        "AposWordTableCell",
        fontName="AposSans",
        fontSize=font_size,
        leading=font_size * 1.24,
        textColor=colors.HexColor("#161616"),
    )
    for row_index, row in enumerate(table.rows):
        cells = row.cells
        values: list[object] = []
        column_index = 0
        for cell in cells:
            if column_index >= max_columns:
                break
            span = 1
            try:
                span = max(1, int(cell._tc.grid_span))
            except (AttributeError, TypeError, ValueError):
                span = 1
            span = min(span, max_columns - column_index)
            text = clean_text(cell.text).strip()
            values.append(PdfParagraph(safe_markup(text), cell_style) if text else "")
            if span > 1:
                spans.append(
                    ("SPAN", (column_index, row_index), (column_index + span - 1, row_index))
                )
                values.extend([""] * (span - 1))
            column_index += span
        while len(values) < max_columns:
            values.append("")
        data.append(values[:max_columns])

    declared_widths = []
    for column in table.columns:
        try:
            declared_widths.append(max(18.0, float(column.width) / 20.0))
        except (TypeError, ValueError):
            declared_widths.append(60.0)
    if len(declared_widths) < max_columns:
        declared_widths.extend([60.0] * (max_columns - len(declared_widths)))
    total = sum(declared_widths[:max_columns]) or 1.0
    widths = [
        max(22.0, _CONTENT_WIDTH * (value / total))
        for value in declared_widths[:max_columns]
    ]

    pdf_table = PdfTable(
        data,
        colWidths=widths,
        repeatRows=1 if row_count > 1 else 0,
        splitByRow=1,
    )
    style = [
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#b8b8b8")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]
    if row_count > 1:
        style.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eeeeee")))
    style.extend(spans)
    pdf_table.setStyle(TableStyle(style))
    return pdf_table, row_count, max_columns


def _header_footer_warnings(document) -> list:
    warnings = []
    for section in document.sections:
        for label, container in (
            ("header", section.header),
            ("footer", section.footer),
            ("first-page header", section.first_page_header),
            ("first-page footer", section.first_page_footer),
        ):
            try:
                text = " ".join(p.text for p in container.paragraphs if p.text).strip()
            except Exception:  # noqa: BLE001
                text = ""
            if text:
                warnings.append(
                    warning(
                        "header-footer-not-rendered",
                        f"The document {label} text was not rendered by the content renderer.",
                    )
                )
                break
    return warnings


def convert_word_to_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    ensure_fonts()
    glyphs_before = glyph_fallback_count()
    try:
        document = Document(str(input_path))
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-document",
            "This DOCX file could not be opened. It may be damaged or not a Word document.",
        ) from error

    include_images = bool(options.get("include_images", True))
    include_tables = bool(options.get("include_tables", True))
    story: list[object] = []
    paragraph_count = 0
    heading_count = 0
    table_count = 0
    image_count = 0
    warnings = _header_footer_warnings(document)
    list_counters: dict[str, int] = {}

    with tempfile.TemporaryDirectory(
        prefix="apos-word-img-", dir=str(output_path.parent)
    ) as image_dir_name:
        image_dir = Path(image_dir_name)
        for block in _iter_blocks(document):
            if isinstance(block, Paragraph):
                if block.text.strip():
                    paragraph_count += 1
                    heading_level = _heading_level(block)
                    style = (
                        heading_style(heading_level)
                        if heading_level
                        else body_style()
                    )
                    if heading_level:
                        heading_count += 1
                    style.alignment = alignment_style(block.alignment)
                    markup = _paragraph_markup(block)
                    if _is_list(block):
                        list_name = block.style.name.lower()
                        if "number" in list_name:
                            list_counters[list_name] = list_counters.get(list_name, 0) + 1
                            markup = f"{list_counters[list_name]}. {markup}"
                        else:
                            markup = f"• {markup}"
                    if markup:
                        story.append(PdfParagraph(markup, style))
                if block._p.xpath(".//w:br[@w:type='page']"):
                    story.append(PageBreak())
                if include_images:
                    image_paths = _extract_paragraph_images(
                        block, image_dir, image_count
                    )
                    for path in image_paths:
                        try:
                            story.append(
                                render_image(path, _CONTENT_WIDTH, 160 * mm)
                            )
                            story.append(Spacer(1, 4))
                            image_count += 1
                        except Exception:  # noqa: BLE001
                            warnings.append(
                                warning(
                                    "image-not-rendered",
                                    "An embedded image could not be rendered.",
                                )
                            )
            elif include_tables:
                table_flowable, table_rows, table_columns = _table_flowable(block)
                table_count += 1
                story.append(PdfParagraph(f"Table {table_count}", heading_style(4)))
                if table_rows * table_columns > 2_000:
                    warnings.append(
                        warning(
                            "large-table",
                            "A table contains many cells; it may span several pages.",
                        )
                    )
                story.append(table_flowable)
                story.append(Spacer(1, 6))

    if not story:
        story.append(
            PdfParagraph(
                "This document contained no renderable text, tables or images.",
                body_style(),
            )
        )
    if document.element.xpath("//w:ins|//w:del"):
        warnings.append(
            warning(
                "tracked-changes",
                "Tracked changes are rendered as their visible text; change markup is not preserved.",
            )
        )
    if document.element.xpath("//w:txbxContent"):
        warnings.append(
            warning(
                "text-boxes",
                "Word text boxes are not rendered by the content renderer.",
            )
        )

    title = clean_text(document.core_properties.title or output_path.stem)
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        leftMargin=_PAGE_MARGIN,
        rightMargin=_PAGE_MARGIN,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
        title=title,
        author=clean_text(document.core_properties.author or "APOS"),
        creator="APOS Word Renderer",
    )
    try:
        doc.build(story)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "render-failed",
            "The DOCX content could not be rendered to PDF.",
            status_code=500,
        ) from error

    pages, text = validate_pdf_output(output_path)
    if not text.strip() and (paragraph_count or table_count):
        raise ConversionError(
            "output-invalid",
            "The generated PDF contains no extractable document text.",
            status_code=500,
        )
    warnings.append(
        warning(
            "content-renderer",
            "Word to PDF uses the APOS content renderer. It preserves text, basic formatting, tables and images, not exact Word pagination or advanced layout.",
        )
    )
    if glyph_fallback_count() > glyphs_before:
        warnings.append(
            warning(
                "symbols-approximated",
                "Some special symbols (arrows, checkboxes or box-drawing characters) are not available in the built-in PDF font and were drawn as ASCII equivalents.",
            )
        )
    return ConversionResult(
        summary={
            "pages": pages,
            "paragraphs": paragraph_count,
            "headings": heading_count,
            "tables": table_count,
            "images": image_count,
            "renderer": "APOS DOCX content renderer",
            "outputBytes": output_path.stat().st_size,
        },
        warnings=warnings,
    )
