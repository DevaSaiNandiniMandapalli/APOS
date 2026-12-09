"""PDF to editable PPTX.

Every source page becomes a slide. Extracted paragraphs become editable text
boxes positioned approximately from their PDF coordinates. Embedded images are
extracted and placed in their detected regions where possible. The deck is not a
set of full-page screenshots.
"""

from __future__ import annotations

import io
import math
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.util import Emu

from .config import MAX_PPTX_TEXT_LINES_PER_PAGE
from .errors import ConversionError, ConversionResult, ConversionWarning
from .pdf_common import PageStructure, PageTable, iterate_structures

_EMU_PER_PT = 12_700
_MAX_SLIDE_EMU = 56 * 914_400
_MIN_SLIDE_EMU = 914_400
_INK = RGBColor(0x11, 0x11, 0x11)
_MUTED = RGBColor(0x5F, 0x63, 0x6B)


def _clamp_slide(value: float) -> int:
    return int(min(_MAX_SLIDE_EMU, max(_MIN_SLIDE_EMU, value)))


def _text_height(paragraph, width_pt: float) -> float:
    estimated_chars_per_line = max(8.0, width_pt / max(4.0, paragraph.size * 0.52))
    line_count = max(1, math.ceil(len(paragraph.text) / estimated_chars_per_line))
    return max(paragraph.size * 1.55, line_count * paragraph.size * 1.28)


def _style_run(run, *, size_pt: float, bold: bool, color: RGBColor) -> None:
    run.font.name = "Calibri"
    run.font.size = Emu(int(min(54.0, max(6.0, size_pt)) * _EMU_PER_PT))
    run.font.bold = bold
    run.font.color.rgb = color


def _add_text_box(slide, paragraph, *, scale: float, offset_x: float, offset_y: float):
    left_pt = offset_x + paragraph.x0 * scale
    top_pt = offset_y + paragraph.top * scale
    width_pt = max(
        24.0,
        ((paragraph.x1 or paragraph.x0 + 220) - paragraph.x0) * scale,
    )
    height_pt = _text_height(paragraph, width_pt / max(scale, 0.01)) * scale
    box = slide.shapes.add_textbox(
        Emu(int(left_pt * _EMU_PER_PT)),
        Emu(int(top_pt * _EMU_PER_PT)),
        Emu(int(width_pt * _EMU_PER_PT)),
        Emu(int(height_pt * _EMU_PER_PT)),
    )
    if paragraph.rotation:
        # Rotated (sideways) text: the paragraph geometry already describes
        # the pre-rotation horizontal box, so a simple rotation reproduces it.
        box.rotation = paragraph.rotation
    frame = box.text_frame
    frame.clear()
    frame.word_wrap = True
    frame.auto_size = MSO_AUTO_SIZE.NONE
    frame.vertical_anchor = MSO_ANCHOR.TOP
    frame.margin_left = 0
    frame.margin_right = 0
    frame.margin_top = 0
    frame.margin_bottom = 0
    text_paragraph = frame.paragraphs[0]
    text_paragraph.alignment = PP_ALIGN.LEFT
    text_paragraph.space_before = 0
    text_paragraph.space_after = 0
    size_pt = min(54.0, max(6.0, paragraph.size * scale))
    bold = bool(paragraph.heading_level or paragraph.bold)
    base_color = _INK if paragraph.heading_level else RGBColor(0x22, 0x22, 0x22)
    if paragraph.runs:
        # Explicit per-word fill colors extracted from the PDF win over the
        # default ink so colored text keeps its original appearance.
        for run_data in paragraph.runs:
            if not run_data.text:
                continue
            run = text_paragraph.add_run()
            run.text = run_data.text
            color = base_color
            if run_data.color:
                color = RGBColor(
                    int(run_data.color[0] * 255 + 0.5),
                    int(run_data.color[1] * 255 + 0.5),
                    int(run_data.color[2] * 255 + 0.5),
                )
            _style_run(run, size_pt=size_pt, bold=bold, color=color)
    else:
        run = text_paragraph.add_run()
        run.text = paragraph.text
        _style_run(run, size_pt=size_pt, bold=bold, color=base_color)
    if paragraph.right_text:
        # Right-aligned dates/durations split off in extraction must not be
        # lost; append them after a tab inside the same box.
        run = text_paragraph.add_run()
        run.text = "\t" + paragraph.right_text
        color = base_color
        if paragraph.right_color:
            color = RGBColor(
                int(paragraph.right_color[0] * 255 + 0.5),
                int(paragraph.right_color[1] * 255 + 0.5),
                int(paragraph.right_color[2] * 255 + 0.5),
            )
        _style_run(run, size_pt=size_pt, bold=bold, color=color)
    return box


def _add_table(slide, table: PageTable, *, scale: float, offset_x: float, offset_y: float) -> bool:
    """Place an extracted PDF table as a real editable PowerPoint table."""

    if not table.rows or table.x1 is None or table.bottom is None:
        return False
    left_pt = offset_x + table.x0 * scale
    top_pt = offset_y + table.top * scale
    width_pt = max(40.0, (table.x1 - table.x0) * scale)
    height_pt = max(24.0, (table.bottom - table.top) * scale)
    row_count = len(table.rows)
    col_count = max(len(row) for row in table.rows)
    if row_count < 1 or col_count < 1:
        return False
    shape = slide.shapes.add_table(
        row_count,
        col_count,
        Emu(int(left_pt * _EMU_PER_PT)),
        Emu(int(top_pt * _EMU_PER_PT)),
        Emu(int(width_pt * _EMU_PER_PT)),
        Emu(int(height_pt * _EMU_PER_PT)),
    )
    pptx_table = shape.table
    widths = table.column_widths
    if widths and len(widths) == col_count and sum(widths) > 0:
        total = float(sum(widths))
        for index, width in enumerate(widths):
            pptx_table.columns[index].width = Emu(
                max(1, int(width_pt * float(width) / total * _EMU_PER_PT))
            )
    row_height = max(12.0, height_pt / row_count)
    cell_size = min(18.0, max(6.0, 9.0 * scale))
    for row_index in range(row_count):
        pptx_table.rows[row_index].height = Emu(int(row_height * _EMU_PER_PT))
        for col_index in range(col_count):
            text = ""
            if col_index < len(table.rows[row_index]):
                text = table.rows[row_index][col_index]
            cell = pptx_table.cell(row_index, col_index)
            cell.text = text
            color = None
            if table.cell_colors and row_index < len(table.cell_colors):
                row_colors = table.cell_colors[row_index]
                if col_index < len(row_colors):
                    color = row_colors[col_index]
            for cell_paragraph in cell.text_frame.paragraphs:
                for run in cell_paragraph.runs:
                    rgb = RGBColor(0x22, 0x22, 0x22)
                    if color:
                        rgb = RGBColor(
                            int(color[0] * 255 + 0.5),
                            int(color[1] * 255 + 0.5),
                            int(color[2] * 255 + 0.5),
                        )
                    _style_run(run, size_pt=cell_size, bold=False, color=rgb)
    return True


def _add_image(slide, image, structure: PageStructure, *, scale: float, offset_x: float, offset_y: float):
    if image.bbox:
        x0, top, x1, bottom = image.bbox
        box_w = max(12.0, (x1 - x0) * scale)
        box_h = max(12.0, (bottom - top) * scale)
        box_left = offset_x + x0 * scale
        box_top = offset_y + top * scale
    else:
        box_w = min(240.0, max(90.0, image.width * 0.5)) * scale
        box_h = min(200.0, max(70.0, image.height * 0.5)) * scale
        box_left = offset_x + 24.0 * scale
        box_top = offset_y + structure.height * scale - box_h - 24.0 * scale

    ratio = min(box_w / image.width, box_h / image.height)
    width = max(1, int(image.width * ratio * _EMU_PER_PT))
    height = max(1, int(image.height * ratio * _EMU_PER_PT))
    left = int((box_left + (box_w - width / _EMU_PER_PT) / 2) * _EMU_PER_PT)
    top = int((box_top + (box_h - height / _EMU_PER_PT) / 2) * _EMU_PER_PT)
    slide.shapes.add_picture(io.BytesIO(image.data), Emu(left), Emu(top), Emu(width), Emu(height))


def convert_pdf_to_powerpoint(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    mode = str(options.get("mode", "editable"))
    if mode != "editable":
        raise ConversionError(
            "invalid-options",
            "This build only provides editable PowerPoint reconstruction. A screenshot-background mode is not enabled.",
        )

    structures, warnings = iterate_structures(input_path, include_images=True)
    if not structures:
        raise ConversionError("no-pages", "This PDF has no pages to convert.")

    first = structures[0]
    slide_width = _clamp_slide(first.width * _EMU_PER_PT)
    slide_height = _clamp_slide(first.height * _EMU_PER_PT)
    slide_width_pt = slide_width / _EMU_PER_PT
    slide_height_pt = slide_height / _EMU_PER_PT

    presentation = Presentation()
    presentation.slide_width = Emu(slide_width)
    presentation.slide_height = Emu(slide_height)
    blank_layout = presentation.slide_layouts[6]

    text_boxes = 0
    pictures = 0
    tables_written = 0
    empty_pages = 0
    mixed_sizes = False

    for structure in structures:
        if (
            abs(structure.width - first.width) > 1
            or abs(structure.height - first.height) > 1
        ):
            mixed_sizes = True
        slide = presentation.slides.add_slide(blank_layout)
        scale = min(slide_width_pt / structure.width, slide_height_pt / structure.height)
        offset_x = (slide_width_pt - structure.width * scale) / 2
        offset_y = (slide_height_pt - structure.height * scale) / 2

        paragraphs = structure.paragraphs[:MAX_PPTX_TEXT_LINES_PER_PAGE]
        if len(structure.paragraphs) > MAX_PPTX_TEXT_LINES_PER_PAGE:
            warnings.append(
                ConversionWarning(
                    "text-limit",
                    f"Page {structure.page_number}: only the first {MAX_PPTX_TEXT_LINES_PER_PAGE} text blocks were placed on the slide.",
                )
            )
        for paragraph in paragraphs:
            _add_text_box(
                slide,
                paragraph,
                scale=scale,
                offset_x=offset_x,
                offset_y=offset_y,
            )
            text_boxes += 1

        for image in structure.images:
            _add_image(
                slide,
                image,
                structure,
                scale=scale,
                offset_x=offset_x,
                offset_y=offset_y,
            )
            pictures += 1

        for table in structure.tables:
            if _add_table(
                slide,
                table,
                scale=scale,
                offset_x=offset_x,
                offset_y=offset_y,
            ):
                tables_written += 1

        if not paragraphs and not structure.images and not structure.tables:
            empty_pages += 1
            note = slide.shapes.add_textbox(
                Emu(int((offset_x + 36) * _EMU_PER_PT)),
                Emu(int((offset_y + structure.height * scale / 2) * _EMU_PER_PT)),
                Emu(int(min(520, structure.width * scale - 72) * _EMU_PER_PT)),
                Emu(int(60 * _EMU_PER_PT)),
            )
            frame = note.text_frame
            frame.word_wrap = True
            frame.text = (
                f"Page {structure.page_number}: no extractable text or images. "
                "OCR is required for a scanned page."
            )
            for run in frame.paragraphs[0].runs:
                run.font.name = "Calibri"
                run.font.size = Emu(int(12 * _EMU_PER_PT))
                run.font.color.rgb = _MUTED
            text_boxes += 1

    warnings.append(
        ConversionWarning(
            "position-approximation",
            "Text boxes and images are positioned from extracted PDF coordinates. Font metrics, clipping and exact layout may differ in PowerPoint.",
        )
    )
    if mixed_sizes:
        warnings.append(
            ConversionWarning(
                "mixed-page-sizes",
                "PowerPoint uses one slide size per deck. Pages with a different size/orientation were scaled to fit the first page's slide size.",
            )
        )
    if empty_pages:
        warnings.append(
            ConversionWarning(
                "scanned-pages",
                f"{empty_pages} page(s) had no extractable text or images. OCR is required for those pages.",
            )
        )

    try:
        presentation.save(output_path)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-failed",
            "The PowerPoint presentation could not be written.",
            status_code=500,
        ) from error

    try:
        reopened = Presentation(str(output_path))
        slide_count = len(reopened.slides)
        editable_text_shapes = 0
        picture_shapes = 0
        table_shapes = 0
        for slide in reopened.slides:
            for shape in slide.shapes:
                if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                    if shape.text_frame.text.strip():
                        editable_text_shapes += 1
                if shape.shape_type == 13:  # MSO_SHAPE_TYPE.PICTURE
                    picture_shapes += 1
                if getattr(shape, "has_table", False) and shape.has_table:
                    table_shapes += 1
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-invalid",
            "The generated PowerPoint file could not be reopened for validation.",
            status_code=500,
        ) from error

    if slide_count != len(structures):
        raise ConversionError(
            "output-invalid",
            "The generated PowerPoint slide count does not match the source page count.",
            status_code=500,
        )

    return ConversionResult(
        summary={
            "converter": "pdf-to-powerpoint",
            "mode": mode,
            "pagesProcessed": len(structures),
            "slidesGenerated": slide_count,
            "textBoxes": editable_text_shapes,
            "pictures": picture_shapes,
            "tablesWritten": table_shapes,
            "slideSizeInches": [
                round(slide_width_pt / 72, 2),
                round(slide_height_pt / 72, 2),
            ],
            "editable": True,
        },
        warnings=warnings,
    )
