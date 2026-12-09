"""PPTX to PDF slide renderer.

python-pptx supplies slide geometry, text, tables and pictures. ReportLab draws
each slide at its native aspect ratio. Animations, transitions, SmartArt, charts,
media and exact PowerPoint typography are not preserved and are reported.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.enum.text import PP_ALIGN
from reportlab.lib.colors import Color, HexColor, white
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas as pdf_canvas

from app.conversion.errors import ConversionError, ConversionResult
from app.conversion.pdf_render_common import (
    clean_text,
    ensure_fonts,
    glyph_fallback_count,
    validate_pdf_output,
    warning,
)

_EMU_PER_POINT = 12_700


def _points(value: int | None, fallback: float = 0.0) -> float:
    if value is None:
        return fallback
    return float(value) / _EMU_PER_POINT


def _colour(run) -> Color:
    try:
        rgb = run.font.color.rgb
        if rgb is not None:
            return HexColor(f"#{rgb}")
    except (AttributeError, ValueError):
        pass
    return HexColor("#161616")


def _font_name(bold: bool, italic: bool) -> str:
    if bold and italic:
        return "AposSans-BoldItalic"
    if bold:
        return "AposSans-Bold"
    if italic:
        return "AposSans-Italic"
    return "AposSans"


def _draw_text_frame(pdf, text_frame, x: float, y_top: float, width: float, height: float) -> None:
    # Pre-measure every paragraph so text that would overflow its box can be
    # scaled down the way PowerPoint's shrink-to-fit autofit does.
    measured = []  # (gap_before, text, run, font, size, lines, alignment)
    for paragraph in text_frame.paragraphs:
        text = clean_text(paragraph.text).strip()
        if not text:
            measured.append((4.0, "", None, None, 0.0, [], paragraph.alignment))
            continue
        run = paragraph.runs[0] if paragraph.runs else None
        size = 18.0
        bold = False
        italic = False
        if run is not None:
            if run.font.size is not None:
                size = max(6.0, min(72.0, float(run.font.size.pt)))
            bold = bool(run.font.bold)
            italic = bool(run.font.italic)
        if paragraph.level:
            text = f"{'  ' * min(paragraph.level, 4)}• {text}"
        font = _font_name(bold, italic)
        lines = simpleSplit(text, font, size, max(20.0, width - 6))
        measured.append((3.0, text, run, font, size, lines, paragraph.alignment))

    total_height = sum(
        gap + len(lines) * size * 1.18
        for gap, text, run, font, size, lines, align in measured
        if text
    )
    scale = 1.0
    if total_height > height > 0:
        scale = max(0.35, height / total_height)

    cursor = y_top - 3
    for gap, text, run, font, size, lines, align in measured:
        if not text:
            cursor -= gap
            continue
        size = max(5.0, size * scale)
        leading = size * 1.18
        if scale < 1.0:
            lines = simpleSplit(text, font, size, max(20.0, width - 6))
        for line in lines:
            if cursor - leading < 0:
                break
            pdf.setFont(font, size)
            pdf.setFillColor(_colour(run) if run is not None else HexColor("#161616"))
            line_width = pdf.stringWidth(line, font, size)
            draw_x = x + 3
            if align == PP_ALIGN.CENTER:
                draw_x = x + max(3, (width - line_width) / 2)
            elif align == PP_ALIGN.RIGHT:
                draw_x = x + width - line_width - 3
            pdf.drawString(draw_x, cursor - size * 0.92, line)
            cursor -= leading
        cursor -= 3


def _draw_table(pdf, table, x: float, y_top: float, width: float, height: float) -> None:
    column_widths = [
        _points(column.width, width / max(1, len(table.columns)))
        for column in table.columns
    ]
    total = sum(column_widths) or width
    column_widths = [width * value / total for value in column_widths]
    row_heights = [
        _points(row.height, height / max(1, len(table.rows))) for row in table.rows
    ]
    total_height = sum(row_heights) or height
    row_heights = [max(10.0, height * value / total_height) for value in row_heights]
    cursor = y_top
    pdf.setLineWidth(0.4)
    pdf.setStrokeColor(HexColor("#9a9a9a"))
    for row_index, row in enumerate(table.rows):
        row_height = row_heights[row_index]
        cursor_x = x
        for column_index, cell in enumerate(row.cells):
            cell_width = column_widths[column_index]
            pdf.rect(cursor_x, cursor - row_height, cell_width, row_height, stroke=1, fill=0)
            text = clean_text(cell.text).strip()
            if text:
                pdf.setFillColor(HexColor("#161616"))
                pdf.setFont("AposSans", 7.5)
                lines = simpleSplit(text, "AposSans", 7.5, max(8, cell_width - 4))
                line_y = cursor - 9
                for line in lines[: max(1, int(row_height // 9))]:
                    pdf.drawString(cursor_x + 2, line_y, line)
                    line_y -= 8.5
            cursor_x += cell_width
        cursor -= row_height


def _draw_picture(pdf, shape, temp_dir: Path, index: int, page_height: float) -> bool:
    try:
        blob = shape.image.blob
        content_type = shape.image.content_type or "image/png"
        suffix = ".jpg" if "jpeg" in content_type else ".png"
        path = temp_dir / f"slide-image-{index}{suffix}"
        path.write_bytes(blob)
        with Image.open(path) as image:
            if not image.size[0] or not image.size[1]:
                return False
        x = _points(shape.left)
        y_top = _points(shape.top)
        width = _points(shape.width)
        height = _points(shape.height)
        pdf.drawImage(
            str(path),
            x,
            page_height - y_top - height,
            width=width,
            height=height,
            preserveAspectRatio=True,
            anchor="c",
            mask="auto",
        )
        return True
    except Exception:  # noqa: BLE001
        return False


def convert_powerpoint_to_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    ensure_fonts()
    glyphs_before = glyph_fallback_count()
    try:
        presentation = Presentation(str(input_path))
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-presentation",
            "This PPTX file could not be opened. It may be damaged or not a PowerPoint presentation.",
        ) from error

    slide_width = _points(presentation.slide_width, 720.0)
    slide_height = _points(presentation.slide_height, 540.0)
    if slide_width <= 0 or slide_height <= 0:
        raise ConversionError(
            "invalid-presentation",
            "The presentation has invalid slide dimensions.",
        )
    if slide_width > 2_000 or slide_height > 2_000:
        raise ConversionError(
            "presentation-too-large",
            "The presentation slide dimensions exceed the renderer limit.",
        )

    warnings = []
    slide_count = 0
    image_count = 0
    table_count = 0
    shape_count = 0
    unsupported = 0
    notes_count = 0

    pdf = pdf_canvas.Canvas(
        str(output_path),
        pagesize=(slide_width, slide_height),
        pageCompression=1,
        pageCompressionLevel=6,
    )
    pdf.setTitle(output_path.stem)
    pdf.setAuthor("APOS")
    pdf.setCreator("APOS Presentation Renderer")

    with tempfile.TemporaryDirectory(
        prefix="apos-slide-img-", dir=str(output_path.parent)
    ) as temp_name:
        temp_dir = Path(temp_name)
        for slide in presentation.slides:
            slide_count += 1
            pdf.setFillColor(white)
            pdf.rect(0, 0, slide_width, slide_height, stroke=0, fill=1)
            for shape in slide.shapes:
                shape_count += 1
                if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                    try:
                        _draw_text_frame(
                            pdf,
                            shape.text_frame,
                            _points(shape.left),
                            slide_height - _points(shape.top),
                            max(10.0, _points(shape.width)),
                            max(10.0, _points(shape.height)),
                        )
                    except Exception:  # noqa: BLE001
                        unsupported += 1
                    continue
                if getattr(shape, "has_table", False) and shape.has_table:
                    try:
                        _draw_table(
                            pdf,
                            shape.table,
                            _points(shape.left),
                            slide_height - _points(shape.top),
                            max(10.0, _points(shape.width)),
                            max(10.0, _points(shape.height)),
                        )
                        table_count += 1
                    except Exception:  # noqa: BLE001
                        unsupported += 1
                    continue
                if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                    if _draw_picture(pdf, shape, temp_dir, image_count, slide_height):
                        image_count += 1
                    else:
                        unsupported += 1
                    continue
                if getattr(shape, "has_chart", False) and shape.has_chart:
                    unsupported += 1
                    warnings.append(
                        warning(
                            "chart-not-rendered",
                            f"Slide {slide_count} contains a chart; charts are not rendered by this phase.",
                        )
                    )
                    continue
                if shape.shape_type in {
                    MSO_SHAPE_TYPE.GROUP,
                    MSO_SHAPE_TYPE.MEDIA,
                    MSO_SHAPE_TYPE.EMBEDDED_OLE_OBJECT,
                }:
                    unsupported += 1
                    warnings.append(
                        warning(
                            "shape-not-rendered",
                            f"Slide {slide_count} contains a group, media or embedded object that is not rendered.",
                        )
                    )
                    continue
                # A shape without text/table/picture contributes geometry only.
                # It is intentionally not filled because theme colours may be
                # unresolved; this is disclosed as a limitation.
                unsupported += 1

            try:
                notes_text = slide.notes_slide.notes_text_frame.text.strip()
            except Exception:  # noqa: BLE001
                notes_text = ""
            if notes_text:
                notes_count += 1
            pdf.showPage()
    pdf.save()

    pages, text = validate_pdf_output(
        output_path, expected_pages=slide_count, require_text=False
    )
    if slide_count == 0:
        raise ConversionError(
            "empty-presentation",
            "The presentation contains no slides.",
        )
    if notes_count:
        warnings.append(
            warning(
                "notes-not-rendered",
                f"{notes_count} slide(s) contain speaker notes; notes are not included in the PDF.",
            )
        )
    if unsupported:
        warnings.append(
            warning(
                "unsupported-shapes",
                f"{unsupported} shape(s) (including non-text geometry, charts, SmartArt, media or groups) were not fully rendered.",
            )
        )
    warnings.append(
        warning(
            "presentation-renderer",
            "PowerPoint to PDF uses the APOS slide renderer. Slide order, dimensions, text, pictures and simple tables are preserved; animations, transitions, SmartArt, charts and exact PowerPoint layout are not.",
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
            "slides": slide_count,
            "shapes": shape_count,
            "images": image_count,
            "tables": table_count,
            "unsupportedShapes": unsupported,
            "slideWidthPt": round(slide_width, 1),
            "slideHeightPt": round(slide_height, 1),
            "renderer": "APOS PPTX content renderer",
            "outputBytes": output_path.stat().st_size,
        },
        warnings=warnings,
    )
