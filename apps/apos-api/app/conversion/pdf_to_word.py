"""PDF to editable DOCX.

The document is reconstructed from real PDF text, tables and embedded images.
It is not a collection of page screenshots. Layout is approximate: Word is a
flow document format, so exact absolute positioning from a PDF is not claimed.
"""

from __future__ import annotations

import io
import math
import re
from pathlib import Path

from PIL import Image as PILImage
from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.opc.constants import RELATIONSHIP_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu, Inches, Pt, RGBColor

from .config import MAX_TABLE_CELLS, MAX_TABLE_ROWS
from .errors import ConversionError, ConversionResult, ConversionWarning
from .pdf_common import PageStructure, iterate_structures
from .validation import safe_output_stem

_ACCENT = RGBColor(0xB4, 0x23, 0x18)
_LINK = RGBColor(0x1F, 0x3A, 0x93)
_MUTED = RGBColor(0x5F, 0x63, 0x6B)

# Style levels used by the density-aware fitter. "normal" mirrors the classic
# airy layout; "compact" and "tight" progressively shrink type, spacing and
# margins so dense single-page sources (resumes, forms) stay on one page.
_STYLE_LEVELS = ("normal", "compact", "tight", "ultra")

_LEVEL_STYLES: dict[str, dict[str, object]] = {
    "normal": {
        "font": 11.0,
        "space_after": 6.0,
        "line": 1.12,
        "top_margin": 0.7,
        "side_margin": 0.75,
        "headings": {1: 22.0, 2: 17.0, 3: 14.0},
        "heading_before": {1: 12.0, 2: 9.0, 3: 7.0},
        "heading_after": 5.0,
        "image_scale": 1.0,
    },
    "compact": {
        "font": 9.5,
        "space_after": 1.5,
        "line": 1.0,
        "top_margin": 0.35,
        "side_margin": 0.5,
        "headings": {1: 16.0, 2: 12.0, 3: 10.5},
        "heading_before": {1: 4.0, 2: 3.5, 3: 3.0},
        "heading_after": 2.0,
        "image_scale": 0.9,
    },
    "tight": {
        "font": 8.5,
        "space_after": 0.5,
        "line": 0.95,
        "top_margin": 0.3,
        "side_margin": 0.4,
        "headings": {1: 13.0, 2: 11.0, 3: 9.5},
        "heading_before": {1: 3.0, 2: 2.5, 3: 2.0},
        "heading_after": 1.0,
        "image_scale": 0.8,
    },
    "ultra": {
        "font": 8.0,
        "space_after": 0.3,
        "line": 0.92,
        "top_margin": 0.28,
        "side_margin": 0.35,
        "headings": {1: 11.0, 2: 9.5, 3: 9.0},
        "heading_before": {1: 2.5, 2: 2.0, 3: 2.0},
        "heading_after": 1.0,
        "image_scale": 0.7,
    },
}

# Rough layout constants for the estimator. Calibri average glyph width is
# close to 0.5 em; rendered line boxes are about 1.2 em tall.
_CHAR_WIDTH_EM = 0.5
_LINE_FACTOR = 1.2
_TABLE_ROW_IN = 0.24
_FIT_SAFETY = 0.97


def _text_height_in(
    text: str,
    size_pt: float,
    available_width_pt: float,
    line_spacing: float,
    space_after_pt: float,
) -> float:
    """Estimate the rendered height of one paragraph in inches."""
    if not text.strip():
        return space_after_pt / 72.0
    chars_per_line = max(8.0, available_width_pt / (size_pt * _CHAR_WIDTH_EM))
    lines = max(1, math.ceil(len(text) / chars_per_line))
    height_pt = lines * size_pt * _LINE_FACTOR * line_spacing + space_after_pt
    return height_pt / 72.0


def _estimate_page_height_in(structure: PageStructure, level: str) -> float:
    """Estimate how tall this source page's content renders in Word, in inches."""
    style = _LEVEL_STYLES[level]
    page_width_in = structure.width / 72.0
    available_width_pt = max(
        72.0, (page_width_in - 2 * float(style["side_margin"])) * 72.0
    )
    height = 0.0
    for paragraph in structure.paragraphs:
        combined = paragraph.text
        if paragraph.right_text:
            combined = f"{combined}  {paragraph.right_text}"
        if paragraph.heading_level:
            heading_level = paragraph.heading_level
            headings: dict[int, float] = style["headings"]  # type: ignore[assignment]
            before: dict[int, float] = style["heading_before"]  # type: ignore[assignment]
            size = headings.get(heading_level, headings[3])
            height += before.get(heading_level, 3.0) / 72.0
            height += _text_height_in(
                combined,
                size,
                available_width_pt,
                float(style["line"]),
                float(style["heading_after"]),
            )
        else:
            height += _text_height_in(
                combined,
                float(style["font"]),
                available_width_pt,
                float(style["line"]),
                float(style["space_after"]),
            )
    for table in structure.tables:
        height += table.row_count * _TABLE_ROW_IN
        height += (float(style["font"]) * _LINE_FACTOR + float(style["space_after"])) / 72.0
    for image in structure.images:
        max_width_in = max(1.0, page_width_in - 2 * float(style["side_margin"]) - 0.2)
        if image.bbox and image.bbox[2] > image.bbox[0] and image.bbox[3] > image.bbox[1]:
            width_in = min(max_width_in, max(0.05, (image.bbox[2] - image.bbox[0]) / 72))
            height_in = max(0.05, (image.bbox[3] - image.bbox[1]) / 72)
        else:
            natural_width_in = max(1.0, image.width / 96.0)
            width_in = min(max_width_in, natural_width_in) * float(style["image_scale"])
            ratio = 0.75
            if image.bbox and image.bbox[2] > image.bbox[0]:
                ratio = (image.bbox[3] - image.bbox[1]) / (image.bbox[2] - image.bbox[0])
            height_in = width_in * max(0.1, ratio)
        height += height_in + 0.06
    return height


def _available_page_height_in(structure: PageStructure, level: str) -> float:
    style = _LEVEL_STYLES[level]
    return max(1.0, structure.height / 72.0 - 2 * float(style["top_margin"]))


def _layout_fits(structures: list[PageStructure], level: str, mode: str) -> bool:
    if mode == "pages":
        return all(
            _estimate_page_height_in(structure, level)
            <= _available_page_height_in(structure, level) * _FIT_SAFETY
            for structure in structures
        )
    # Flow mode renders everything into one section sized by the first page.
    first = structures[0]
    total_content = sum(_estimate_page_height_in(item, level) for item in structures)
    total_available = _available_page_height_in(first, level) * len(structures)
    return total_content <= total_available * _FIT_SAFETY


def _choose_style_level(
    structures: list[PageStructure], mode: str, strip_forms: bool
) -> tuple[str, bool]:
    """Pick the loosest style level whose estimated layout fits the source pages.

    Returns the level and whether it actually fits; when nothing fits the
    tightest level is returned so the caller can warn honestly.
    """
    start = "compact" if strip_forms else "normal"
    levels = _STYLE_LEVELS[_STYLE_LEVELS.index(start) :]
    for level in levels:
        if _layout_fits(structures, level, mode):
            return level, True
    return levels[-1], False


def _add_hyperlink(paragraph, text: str, url: str) -> None:
    relationship_id = paragraph.part.relate_to(
        url, RELATIONSHIP_TYPE.HYPERLINK, is_external=True
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), relationship_id)
    run = OxmlElement("w:r")
    properties = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "1F3A93")
    properties.append(color)
    run.append(properties)
    text_node = OxmlElement("w:t")
    text_node.set(qn("xml:space"), "preserve")
    text_node.text = text
    run.append(text_node)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def _link_map(links) -> dict[str, str | None]:
    grouped: dict[str, set[str]] = {}
    for link in links:
        label = str(link.label or "").strip()
        if len(label) < 2:
            continue
        grouped.setdefault(label, set())
        if link.uri:
            grouped[label].add(str(link.uri))
    result: dict[str, str | None] = {}
    for label, uris in grouped.items():
        result[label] = next(iter(uris)) if len(uris) == 1 else None
    return result


def _run_rgb(color: tuple[float, float, float] | None):
    if color is None:
        return None
    return RGBColor(
        int(color[0] * 255 + 0.5),
        int(color[1] * 255 + 0.5),
        int(color[2] * 255 + 0.5),
    )


def _append_colored(paragraph, text: str, color, bold: bool = False) -> None:
    if not text:
        return
    run = paragraph.add_run(text)
    rgb = _run_rgb(color)
    if rgb is not None:
        run.font.color.rgb = rgb
    if bold:
        run.bold = True


def _hex_color(color: tuple[float, float, float] | None, fallback: str) -> str:
    if color is None:
        return fallback
    return "{}{:02X}{:02X}{:02X}".format(
        "", int(color[0] * 255 + 0.5), int(color[1] * 255 + 0.5), int(color[2] * 255 + 0.5)
    )


def _add_bottom_rule(paragraph, color: tuple[float, float, float] | None) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "3")
    bottom.set(qn("w:color"), _hex_color(color, "555555"))
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def _add_right_tab(document: Document, paragraph) -> None:
    """Add a right-aligned tab stop at the content width for right dates."""
    try:
        section = document.sections[-1]
        content_width = (
            int(section.page_width)
            - int(section.left_margin)
            - int(section.right_margin)
        )
        paragraph.paragraph_format.tab_stops.add_tab_stop(
            Emu(max(1, content_width)), WD_TAB_ALIGNMENT.RIGHT
        )
    except Exception:  # noqa: BLE001 - tab stop is a fidelity nicety
        pass


def _fill_colored_runs(paragraph, runs, links: dict[str, str | None], bold: bool = False) -> None:
    labels = sorted(links, key=len, reverse=True) if links else []
    pattern = (
        re.compile("(" + "|".join(re.escape(label) for label in labels) + ")")
        if labels
        else None
    )
    for run in runs:
        color = run.color
        if pattern is None:
            _append_colored(paragraph, run.text, color, bold)
            continue
        position = 0
        for match in pattern.finditer(run.text):
            if match.start() > position:
                _append_colored(paragraph, run.text[position : match.start()], color, bold)
            label = match.group(1)
            url = links.get(label)
            if url:
                _add_hyperlink(paragraph, label, url)
            else:
                _append_colored(paragraph, label, color if color else (0.12, 0.23, 0.58), bold)
            position = match.end()
        if position < len(run.text):
            _append_colored(paragraph, run.text[position:], color, bold)


def _add_text(
    document: Document,
    text: str,
    links: dict[str, str | None],
    level: int | None = None,
    runs: list | None = None,
    right_text: str = "",
    right_color: tuple[float, float, float] | None = None,
    rule: bool = False,
    bold: bool = False,
):
    paragraph = (
        document.add_heading("", level=level)
        if level is not None
        else document.add_paragraph()
    )
    explicit_color: tuple[float, float, float] | None = None
    if runs:
        # Explicit per-word fill colors extracted from the PDF win over the
        # heading style color, so colored text stays exactly as it looks.
        _fill_colored_runs(paragraph, runs, links, bold)
        for run in runs:
            if run.color:
                explicit_color = run.color
                break
    elif not links:
        run = paragraph.add_run(text)
        if bold:
            run.bold = True
    else:
        labels = sorted(links, key=len, reverse=True)
        pattern = re.compile(
            "(" + "|".join(re.escape(label) for label in labels) + ")"
        )
        position = 0
        for match in pattern.finditer(text):
            if match.start() > position:
                run = paragraph.add_run(text[position : match.start()])
                if bold:
                    run.bold = True
            label = match.group(1)
            url = links.get(label)
            if url:
                _add_hyperlink(paragraph, label, url)
            else:
                run = paragraph.add_run(label)
                run.font.color.rgb = _LINK
                if bold:
                    run.bold = True
            position = match.end()
        if position < len(text):
            run = paragraph.add_run(text[position:])
            if bold:
                run.bold = True

    if right_text:
        # Right-aligned dates/durations get a right tab stop at the content
        # width, exactly like the source layout.
        _add_right_tab(document, paragraph)
        _append_colored(paragraph, "\t" + right_text, right_color)
    if rule:
        _add_bottom_rule(paragraph, explicit_color)
    return paragraph


def _configure_styles(document: Document, level: str = "normal") -> None:
    style = _LEVEL_STYLES[level]
    normal = document.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(float(style["font"]))
    normal.paragraph_format.space_after = Pt(float(style["space_after"]))
    normal.paragraph_format.line_spacing = float(style["line"])

    headings: dict[int, float] = style["headings"]  # type: ignore[assignment]
    before: dict[int, float] = style["heading_before"]  # type: ignore[assignment]
    for heading_level, size in headings.items():
        heading = document.styles[f"Heading {heading_level}"]
        heading.font.name = "Calibri"
        heading.font.size = Pt(size)
        heading.font.bold = True
        heading.font.color.rgb = _ACCENT if heading_level == 1 else RGBColor(0x11, 0x11, 0x11)
        heading.paragraph_format.space_before = Pt(before[heading_level])
        heading.paragraph_format.space_after = Pt(float(style["heading_after"]))
        heading.paragraph_format.keep_with_next = True


def _set_page_size(
    section, width_pt: float, height_pt: float, level: str = "normal"
) -> None:
    style = _LEVEL_STYLES[level]
    section.page_width = Inches(width_pt / 72)
    section.page_height = Inches(height_pt / 72)
    section.orientation = (
        WD_ORIENT.LANDSCAPE if width_pt > height_pt else WD_ORIENT.PORTRAIT
    )
    section.top_margin = Inches(float(style["top_margin"]))
    section.bottom_margin = Inches(float(style["top_margin"]))
    section.left_margin = Inches(float(style["side_margin"]))
    section.right_margin = Inches(float(style["side_margin"]))


def _section_for_page(
    document: Document,
    structure: PageStructure,
    page_index: int,
    mode: str,
    level: str = "normal",
):
    if page_index == 0:
        section = document.sections[0]
    elif mode == "pages":
        section = document.add_section(WD_SECTION.NEW_PAGE)
    else:
        return document.sections[0]
    _set_page_size(section, structure.width, structure.height, level)
    return section


def _add_table(
    document: Document,
    rows: list[list[str]],
    column_widths: list[float] | None = None,
    cell_colors: list[list[tuple[float, float, float] | None]] | None = None,
    available_width_in: float | None = None,
) -> bool:
    if not rows:
        return False
    column_count = max(len(row) for row in rows)
    if len(rows) > MAX_TABLE_ROWS or len(rows) * column_count > MAX_TABLE_CELLS:
        raise ConversionError(
            "table-limit",
            "A detected table is too large to convert safely. Reduce the PDF or split it first.",
        )
    table = document.add_table(rows=len(rows), cols=column_count)
    table.style = "Table Grid"
    fixed_width = False
    if column_widths and available_width_in and len(column_widths) >= 2:
        # Reproduce the PDF's real column proportions with a fixed layout so
        # Word does not re-balance them.
        widths = list(column_widths)[:column_count]
        widths.extend([widths[-1]] * (column_count - len(widths)))
        total = sum(widths)
        table.autofit = False
        layout = OxmlElement("w:tblLayout")
        layout.set(qn("w:type"), "fixed")
        table._tbl.tblPr.append(layout)
        for index, fraction in enumerate(widths):
            width = Inches(max(0.3, available_width_in * fraction / total))
            table.columns[index].width = width
            for cell in table.columns[index].cells:
                cell.width = width
        fixed_width = True
    else:
        table.autofit = True
    for row_index, row in enumerate(rows):
        for column_index in range(column_count):
            cell = table.cell(row_index, column_index)
            cell.text = row[column_index] if column_index < len(row) else ""
            color = None
            if cell_colors and row_index < len(cell_colors):
                colors_row = cell_colors[row_index]
                if column_index < len(colors_row):
                    color = colors_row[column_index]
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(1)
                for run in paragraph.runs:
                    run.font.size = Pt(9.5)
                    if row_index == 0:
                        run.font.bold = True
                    rgb = _run_rgb(color)
                    if rgb is not None:
                        run.font.color.rgb = rgb
    document.add_paragraph().paragraph_format.space_after = Pt(2)
    return fixed_width


def _add_image(
    document: Document,
    data: bytes,
    width_px: int,
    height_px: int,
    page_width_pt: float,
    *,
    level: str = "normal",
    strip_forms: bool = False,
    x0: float | None = None,
    bbox: tuple[float, float, float, float] | None = None,
) -> None:
    """Add an embedded PDF image sized like its on-page display box.

    The PDF placement rectangle is the faithful size: a small emblem stays
    small and a photo stays photo-sized. Intrinsic pixel sizing is only a
    fallback for images without placement information. Display boxes whose
    orientation contradicts the pixel aspect are rotated 90 degrees first,
    which is how sideways strips are drawn in the source.
    """
    style = _LEVEL_STYLES[level]
    available = max(
        1.0, page_width_pt / 72 - 2 * float(style["side_margin"]) - 0.2
    )
    if strip_forms and level != "normal":
        available = min(available, 1.1)

    picture = data
    if bbox is not None and bbox[2] > bbox[0] and bbox[3] > bbox[1]:
        box_w_in = (bbox[2] - bbox[0]) / 72
        box_h_in = (bbox[3] - bbox[1]) / 72
        box_aspect = box_w_in / box_h_in
        pixel_aspect = width_px / max(1, height_px)
        mismatch = box_aspect / pixel_aspect if pixel_aspect else 1.0
        if mismatch > 3.0 or mismatch < 1 / 3:
            # The image is drawn sideways; rotate the bitmap so the content
            # matches the display box orientation.
            try:
                with PILImage.open(io.BytesIO(data)) as source:
                    picture_io = io.BytesIO()
                    source.convert("RGB").rotate(
                        90, expand=True
                    ).save(picture_io, format="PNG")
                    picture = picture_io.getvalue()
            except Exception:  # noqa: BLE001 - keep original on failure
                picture = data
        width_in = min(available, max(0.05, box_w_in))
        height_in = max(0.05, box_h_in)
    else:
        natural = max(1.0, width_px / 96)
        width_in = min(available, natural) * float(style["image_scale"])
        height_in = 0.0

    paragraph = document.add_paragraph()
    paragraph.alignment = (
        WD_ALIGN_PARAGRAPH.RIGHT
        if x0 is not None and x0 > page_width_pt * 0.5
        else WD_ALIGN_PARAGRAPH.CENTER
    )
    if height_in > 0:
        paragraph.add_run().add_picture(
            io.BytesIO(picture),
            width=Inches(width_in),
            height=Inches(height_in),
        )
    else:
        paragraph.add_run().add_picture(io.BytesIO(picture), width=Inches(width_in))
    paragraph.paragraph_format.space_after = Pt(float(style["space_after"]))


def convert_pdf_to_word(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    mode = str(options.get("mode", "flow"))
    if mode not in {"flow", "pages"}:
        raise ConversionError("invalid-options", "Unknown Word conversion mode.")

    structures, warnings = iterate_structures(input_path, include_images=True)
    if not any(structure.text_characters for structure in structures):
        raise ConversionError(
            "no-extractable-text",
            "No selectable text was found. This PDF looks scanned; OCR is required before an editable Word document can be produced.",
            warnings=warnings,
        )

    strip_forms = any(
        warning.code == "strip-form-reconstruction" for warning in warnings
    )
    level, fitted = _choose_style_level(structures, mode, strip_forms)
    if not fitted:
        warnings.append(
            ConversionWarning(
                "density-fit",
                "The source pages are denser than the output page size allows; "
                "the tightest safe styling was used and content may still flow "
                "onto extra pages.",
            )
        )
    document = Document()
    _configure_styles(document, level)
    document.core_properties.title = safe_output_stem(original_name)
    document.core_properties.author = "APOS"
    document.core_properties.comments = (
        "Reconstructed from PDF text, tables and embedded images by APOS. "
        "Layout is approximate."
    )

    paragraph_count = 0
    heading_count = 0
    table_count = 0
    image_count = 0
    table_rows = 0
    colored_runs = 0
    fixed_width_tables = 0
    right_date_count = 0

    for page_index, structure in enumerate(structures):
        _section_for_page(document, structure, page_index, mode, level)
        link_map = _link_map(structure.links)

        blocks: list[tuple[float, str, object]] = []
        for paragraph in structure.paragraphs:
            blocks.append((paragraph.top, "paragraph", paragraph))
        for table in structure.tables:
            blocks.append((table.top, "table", table))
        for image in structure.images:
            blocks.append(
                (
                    image.top if image.top is not None else 0.0,
                    "image",
                    image,
                )
            )
        blocks.sort(key=lambda item: item[0])

        for _, kind, payload in blocks:
            if kind == "paragraph":
                paragraph = payload
                right_text = paragraph.right_text or ""
                if right_text:
                    right_date_count += 1
                if paragraph.heading_level:
                    _add_text(
                        document,
                        paragraph.text,
                        link_map,
                        level=paragraph.heading_level,
                        runs=paragraph.runs or None,
                        right_text=right_text,
                        right_color=paragraph.right_color,
                        rule=paragraph.rule,
                        bold=paragraph.bold,
                    )
                    heading_count += 1
                else:
                    _add_text(
                        document,
                        paragraph.text,
                        link_map,
                        runs=paragraph.runs or None,
                        right_text=right_text,
                        right_color=paragraph.right_color,
                        rule=paragraph.rule,
                        bold=paragraph.bold,
                    )
                colored_runs += sum(1 for run in paragraph.runs if run.color)
                paragraph_count += 1
            elif kind == "table":
                section = document.sections[-1]
                try:
                    available_width_in = (
                        int(section.page_width)
                        - int(section.left_margin)
                        - int(section.right_margin)
                    ) / 914400
                except Exception:  # noqa: BLE001 - fall back to autofit
                    available_width_in = None
                if _add_table(
                    document,
                    payload.rows,
                    column_widths=payload.column_widths,
                    cell_colors=payload.cell_colors,
                    available_width_in=available_width_in,
                ):
                    fixed_width_tables += 1
                table_count += 1
                table_rows += payload.row_count
            else:
                image = payload
                x0 = image.bbox[0] if image.bbox else None
                _add_image(
                    document,
                    image.data,
                    image.width,
                    image.height,
                    structure.width,
                    level=level,
                    strip_forms=strip_forms,
                    x0=x0,
                    bbox=image.bbox,
                )
                image_count += 1

        if (
            not structure.paragraphs
            and not structure.tables
            and not structure.images
        ):
            warnings.append(
                ConversionWarning(
                    "empty-page",
                    f"Page {page_index + 1} had no extractable text, tables or images.",
                )
            )
        if page_index > 0 and mode == "flow":
            # In flow mode the document remains continuous; a page break would
            # misrepresent the source more than it helps. Only page-preserving
            # mode inserts sections.
            pass

    warnings.append(
        ConversionWarning(
            "layout-approximation",
            "Word output uses reconstructed reading order. Complex multi-column or absolutely positioned layouts may not match the PDF exactly.",
        )
    )
    if mode == "pages":
        warnings.append(
            ConversionWarning(
                "page-sections",
                "Page-preserving mode inserts a Word section per source page. It does not pin text to absolute PDF coordinates.",
            )
        )

    try:
        document.save(output_path)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-failed", "The Word document could not be written.", status_code=500
        ) from error

    try:
        reopened = Document(str(output_path))
        validated_paragraphs = len(reopened.paragraphs)
        validated_tables = len(reopened.tables)
        validated_images = len(reopened.inline_shapes)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-invalid",
            "The generated Word document could not be reopened for validation.",
            status_code=500,
        ) from error

    if validated_paragraphs == 0 and validated_tables == 0 and validated_images == 0:
        raise ConversionError(
            "output-invalid",
            "The generated Word document is empty and was discarded.",
            status_code=500,
        )

    return ConversionResult(
        summary={
            "converter": "pdf-to-word",
            "mode": mode,
            "styleLevel": level,
            "pagesProcessed": len(structures),
            "paragraphsWritten": paragraph_count,
            "headingsWritten": heading_count,
            "tablesWritten": table_count,
            "tableRowsWritten": table_rows,
            "imagesWritten": image_count,
            "coloredRunsWritten": colored_runs,
            "fixedWidthTables": fixed_width_tables,
            "rightAlignedDates": right_date_count,
            "validatedParagraphs": validated_paragraphs,
            "validatedTables": validated_tables,
            "validatedImages": validated_images,
            "editable": True,
        },
        warnings=warnings,
    )
