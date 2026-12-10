"""Shared PDF parsing helpers for the APOS conversion engines.

This module uses pdfplumber for layout-aware text/table extraction and pypdf for
page structure and embedded images. It never renders a full page to an image for
PDF-to-Word/Excel/PowerPoint, so the generated office files remain editable.
"""

from __future__ import annotations

import hashlib
import io
import re
import statistics
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber
from PIL import Image, ImageOps
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from pypdf.generic import ContentStream

from .config import (
    MAX_IMAGES_PER_PAGE,
    MAX_IMAGES_TOTAL,
    MAX_PDF_PAGES,
    MAX_TABLES_PER_PAGE,
)
from .errors import ConversionError, ConversionWarning

_CURRENCY = "$€£¥₹"
_NUMERIC = re.compile(
    rf"^\s*(?P<prefix>[{_CURRENCY}])?\s*"
    r"(?P<number>[+-]?\(?\d[\d,\s]*(?:\.\d+)?\)?-?)\s*"
    rf"(?P<suffix>%|[{_CURRENCY}])?\s*$"
)
_BOLD_FONT = re.compile(r"(bold|black|heavy|semibold|demi)", re.IGNORECASE)


@dataclass(slots=True)
class PageTable:
    rows: list[list[str]]
    top: float
    row_count: int
    column_count: int
    column_widths: list[float] | None = None
    cell_colors: list[list[tuple[float, float, float] | None]] | None = None
    x0: float = 0.0
    x1: float | None = None
    bottom: float | None = None


@dataclass(slots=True)
class TextRun:
    text: str
    color: tuple[float, float, float] | None = None


@dataclass(slots=True)
class PageParagraph:
    text: str
    top: float
    heading_level: int | None = None
    x0: float = 36.0
    x1: float | None = None
    size: float = 11.0
    bold: bool = False
    runs: list[TextRun] = field(default_factory=list)
    right_text: str = ""
    right_color: tuple[float, float, float] | None = None
    rule: bool = False
    rotation: float = 0.0


@dataclass(slots=True)
class PageImage:
    data: bytes
    width: int
    height: int
    top: float | None = None
    bbox: tuple[float, float, float, float] | None = None


@dataclass(slots=True)
class PageLink:
    label: str
    uri: str | None = None


@dataclass(slots=True)
class PageStructure:
    page_number: int
    width: float
    height: float
    paragraphs: list[PageParagraph] = field(default_factory=list)
    tables: list[PageTable] = field(default_factory=list)
    images: list[PageImage] = field(default_factory=list)
    links: list[PageLink] = field(default_factory=list)
    text_characters: int = 0


def open_pdf(path: Path) -> PdfReader:
    try:
        reader = PdfReader(str(path), strict=False)
    except (PdfReadError, ValueError, OSError) as error:
        raise ConversionError(
            "invalid-pdf",
            "This file could not be opened as a PDF. It may be corrupted.",
        ) from error

    if reader.is_encrypted:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is password-protected. Remove the password before converting it.",
        )

    page_count = len(reader.pages)
    if page_count == 0:
        raise ConversionError("no-pages", "This PDF has no pages.")
    if page_count > MAX_PDF_PAGES:
        raise ConversionError(
            "page-limit",
            f"This PDF has {page_count} pages. The conversion limit is {MAX_PDF_PAGES} pages.",
        )
    try:
        reader.pages[0].mediabox
    except Exception as error:  # noqa: BLE001 - parser errors vary
        raise ConversionError(
            "invalid-pdf",
            "This PDF page tree could not be read. It may be malformed.",
        ) from error
    return reader


def _median_size(lines: list[list[dict]]) -> float:
    values: list[float] = []
    for line in lines:
        for word in line:
            size = float(word.get("size") or 0)
            if size > 0:
                values.append(size)
    if not values:
        return 11.0
    return statistics.median(values)


def _line_key(word: dict) -> float:
    return float(word.get("top") or 0)


def _group_lines(words: list[dict]) -> list[list[dict]]:
    ordered = sorted(words, key=lambda word: (_line_key(word), float(word.get("x0") or 0)))
    lines: list[list[dict]] = []
    for word in ordered:
        if not lines:
            lines.append([word])
            continue
        last = lines[-1]
        last_top = statistics.median(_line_key(item) for item in last)
        threshold = max(2.0, min(4.0, float(word.get("size") or 10) * 0.25))
        if abs(_line_key(word) - last_top) <= threshold:
            last.append(word)
        else:
            lines.append([word])
    for line in lines:
        line.sort(key=lambda word: float(word.get("x0") or 0))
    return lines


def _line_text(line: list[dict]) -> str:
    parts: list[str] = []
    previous_x1: float | None = None
    for word in line:
        text = str(word.get("text") or "").strip()
        if not text:
            continue
        x0 = float(word.get("x0") or 0)
        if previous_x1 is not None and x0 - previous_x1 > 12:
            # Preserve a visible gap (for example a column boundary) as a
            # slightly wider space rather than merging two words.
            parts.append(" ")
        parts.append(text)
        previous_x1 = float(word.get("x1") or x0)
    return " ".join(" ".join(parts).split())


def _is_bold(line: list[dict]) -> bool:
    fonts = [str(word.get("fontname") or "") for word in line]
    if not fonts:
        return False
    return sum(bool(_BOLD_FONT.search(font)) for font in fonts) >= max(1, len(fonts) // 2)


def _heading_level(
    text: str,
    size: float,
    body_size: float,
    bold: bool,
    average_width: float,
) -> int | None:
    if not text or len(text) > 180:
        return None
    ratio = size / body_size if body_size else 1.0
    if ratio >= 1.55:
        return 1
    if ratio >= 1.32:
        return 2
    if ratio >= 1.14:
        return 3
    if bold and average_width < 260 and len(text) < 90 and not text.endswith("."):
        return 3
    return None


def _single_cell_row_spill(rows: list[list[str]]) -> tuple[int, int]:
    """Count leading/trailing rows that carry text in a single cell.

    pdfplumber often absorbs page titles above a ruled table into the grid;
    those rows appear as degenerate one-cell rows. They belong in the
    paragraph flow, so the caller moves them out of the table.
    """

    def filled_cells(row: list[str]) -> int:
        return sum(1 for cell in row if str(cell or "").strip())

    lead = 0
    while lead < len(rows) and filled_cells(rows[lead]) <= 1:
        lead += 1
    trail = 0
    while (
        trail < len(rows) - lead
        and filled_cells(rows[len(rows) - 1 - trail]) <= 1
    ):
        trail += 1
    return lead, trail


def _dedupe_glyph_copies(
    chars: list[dict], y_window: float = 8.0, x_grid: float = 0.6
) -> tuple[list[dict], int]:
    """Collapse glyphs re-painted on top of each other by text-effect layers.

    Designer exports (Canva, Word glow/shadow effects) often fake bold or
    glow by painting every glyph several to dozens of times at (nearly) the
    same x with sub-point vertical offsets. The copies poison extraction with
    tripled letters, shredded words and interleaved lines. The first paint in
    stream order is the real text; later paints of the same glyph at the same
    position within a small vertical window are effect copies and are dropped.
    The window chains through the stack so an entire glow column collapses.
    """
    last_seen_y: dict[tuple[str, int, float], float] = {}
    kept: list[dict] = []
    removed = 0
    for char in chars:
        text = str(char.get("text") or "")
        if not text.strip():
            kept.append(char)
            continue
        try:
            x = float(char.get("x0") or 0.0)
            y = float(char.get("top") or 0.0)
            size = round(float(char.get("size") or 0.0), 1)
        except (TypeError, ValueError):
            kept.append(char)
            continue
        bucket = round(x / x_grid)
        duplicate = False
        for offset in (-1, 0, 1):
            previous_y = last_seen_y.get((text, bucket + offset, size))
            if previous_y is not None and abs(y - previous_y) < y_window:
                duplicate = True
                last_seen_y[(text, bucket + offset, size)] = y
                break
        if duplicate:
            removed += 1
            continue
        last_seen_y[(text, bucket, size)] = y
        kept.append(char)
    return kept, removed


def _table_rows(table) -> list[list[str]]:
    try:
        raw_rows = table.extract()
    except Exception:  # noqa: BLE001 - malformed table geometry
        return []
    rows: list[list[str]] = []
    for raw in raw_rows or []:
        if raw is None:
            continue
        row = [
            re.sub(r"\s+", " ", str(cell)).strip() if cell is not None else ""
            for cell in raw
        ]
        if any(cell for cell in row):
            rows.append(row)
    if not rows:
        return []
    width = max(len(row) for row in rows)
    for row in rows:
        row.extend([""] * (width - len(row)))
    return rows


def _table_column_widths(table) -> list[float] | None:
    """Return normalized column width fractions from real cell geometry."""

    try:
        first_row = table.rows[0].cells
    except Exception:  # noqa: BLE001 - no geometry available
        return None
    widths: list[float] = []
    for cell in first_row:
        if cell is None:
            return None
        width = float(cell[2]) - float(cell[0])
        if width <= 0:
            return None
        widths.append(width)
    if len(widths) < 2:
        return None
    total = sum(widths)
    return [round(width / total, 4) for width in widths]


def _table_cell_colors(
    table, words: list[dict]
) -> list[list[tuple[float, float, float] | None]] | None:
    """Return the dominant non-black fill color per table cell, if any."""

    try:
        rows = table.rows
    except Exception:  # noqa: BLE001
        return None
    prepared: list[tuple[float, float, tuple[float, float, float], int]] = []
    for word in words:
        text = str(word.get("text") or "")
        if not text.strip():
            continue
        color = _norm_color(word.get("non_stroking_color"))
        if color is None:
            continue
        prepared.append(
            (
                (float(word.get("x0") or 0) + float(word.get("x1") or 0)) / 2,
                (float(word.get("top") or 0) + float(word.get("bottom") or 0)) / 2,
                color,
                len(text),
            )
        )
    if not prepared:
        return None
    grid: list[list[tuple[float, float, float] | None]] = []
    found = False
    for row in rows:
        row_colors: list[tuple[float, float, float] | None] = []
        for cell in row.cells:
            if cell is None:
                row_colors.append(None)
                continue
            x0, top, x1, bottom = (float(value) for value in cell)
            counts: dict[tuple[float, float, float], int] = {}
            for center_x, center_y, color, weight in prepared:
                if x0 <= center_x <= x1 and top <= center_y <= bottom:
                    counts[color] = counts.get(color, 0) + weight
            if counts:
                found = True
                row_colors.append(max(counts.items(), key=lambda item: item[1])[0])
            else:
                row_colors.append(None)
        grid.append(row_colors)
    return grid if found else None


def _word_in_boxes(word: dict, boxes: list[tuple[float, float, float, float]]) -> bool:
    cx = (float(word.get("x0") or 0) + float(word.get("x1") or 0)) / 2
    cy = (float(word.get("top") or 0) + float(word.get("bottom") or 0)) / 2
    return any(x0 <= cx <= x1 and top <= cy <= bottom for x0, top, x1, bottom in boxes)


def _word_in_cell_text(
    word: dict,
    coverage: list[tuple[tuple[float, float, float, float], str]],
) -> bool:
    """True when the word's center sits in a cell whose extracted text contains it.

    Words inside a detected table's outer box but not captured by any cell's
    text must stay in the paragraph flow, otherwise they silently disappear.
    """

    text = str(word.get("text") or "").strip()
    if not text:
        return True
    cx = (float(word.get("x0") or 0) + float(word.get("x1") or 0)) / 2
    cy = (float(word.get("top") or 0) + float(word.get("bottom") or 0)) / 2
    normalized = re.sub(r"\s+", "", text.lower())
    for (x0, top, x1, bottom), cell_text in coverage:
        if x0 <= cx <= x1 and top <= cy <= bottom:
            return bool(cell_text) and normalized in cell_text
    return False


def _is_link_color(value) -> bool:
    try:
        red, green, blue = (float(component) for component in value)
    except (TypeError, ValueError):
        return False
    return blue > 0.35 and blue > red * 1.4 and blue > green * 1.2 and red < 0.4


def _norm_color(value) -> tuple[float, float, float] | None:
    """Normalize a PDF fill color to an RGB tuple in 0-1, or None for black/default.

    pdfplumber reports non-stroking colors as a grayscale scalar, an RGB
    3-tuple or a CMYK 4-tuple, all in 0-1. Some producers emit 0-255 values.
    Black is collapsed to None so the Word default color is used.
    """

    if value is None:
        return None
    try:
        if isinstance(value, (int, float)):
            components = [float(value)]
        else:
            components = [float(component) for component in value]
    except (TypeError, ValueError):
        return None
    if not components:
        return None
    if any(component > 1.0001 for component in components):
        components = [component / 255.0 for component in components]
    if len(components) == 1:
        red = green = blue = components[0]
    elif len(components) == 3:
        red, green, blue = components
    elif len(components) == 4:
        cyan, magenta, yellow, key = components
        red = (1.0 - cyan) * (1.0 - key)
        green = (1.0 - magenta) * (1.0 - key)
        blue = (1.0 - yellow) * (1.0 - key)
    else:
        return None
    rgb = tuple(round(max(0.0, min(1.0, channel)), 3) for channel in (red, green, blue))
    if rgb[0] < 0.05 and rgb[1] < 0.05 and rgb[2] < 0.05:
        return None
    return rgb  # type: ignore[return-value]


def _line_runs(line: list[dict]) -> list[TextRun]:
    """Split one visual line into text runs grouped by fill color."""

    runs: list[TextRun] = []
    previous_x1: float | None = None
    for word in line:
        text = str(word.get("text") or "").strip()
        if not text:
            continue
        x0 = float(word.get("x0") or 0)
        color = _norm_color(word.get("non_stroking_color"))
        gap = previous_x1 is not None and x0 - previous_x1 > 12
        if runs and runs[-1].color == color:
            runs[-1] = TextRun(runs[-1].text + " " + text, color)
        else:
            # Words in one visual line are always separated by a space, even
            # when the fill color changes between them.
            prefix = " " if runs else ""
            runs.append(TextRun(prefix + text, color))
        previous_x1 = float(word.get("x1") or x0)
    return runs


def _merge_runs(runs: list[TextRun]) -> list[TextRun]:
    """Merge adjacent runs with the same color across merged lines."""

    merged: list[TextRun] = []
    for run in runs:
        if not run.text:
            continue
        if merged and merged[-1].color == run.color:
            merged[-1] = TextRun(merged[-1].text + run.text, run.color)
        else:
            merged.append(TextRun(run.text, run.color))
    return merged


_DATE_HINT = re.compile(
    r"(?:19|20)\d{2}"
    r"|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"
    r"|\d+\s*months?|present|ongoing",
    re.IGNORECASE,
)


def _split_right_cluster(
    tokens: list[tuple[str, float, float, tuple[float, float, float] | None]],
    width: float,
) -> tuple[
    list[tuple[str, float, float, tuple[float, float, float] | None]],
    str,
    tuple[float, float, float] | None,
]:
    """Split a visual line into main text and a right-aligned trailing cluster.

    Resumes right-align dates on the same line as the entry text. The cluster
    must start beyond 62% of the page width, be separated from the main text
    by a clear gap and look like a date/duration. Returns the main tokens plus
    the right text and its dominant color.
    """

    if len(tokens) < 2:
        return tokens, "", None
    if tokens[-1][1] < width * 0.62:
        return tokens, "", None
    split: int | None = None
    for index in range(1, len(tokens)):
        if (
            tokens[index][1] > width * 0.62
            and tokens[index][1] - tokens[index - 1][2] > 24
        ):
            split = index
            break
    if split is None:
        return tokens, "", None
    right = tokens[split:]
    right_text = " ".join(token[0] for token in right).strip()
    if not right_text or len(right_text) > 60 or not _DATE_HINT.search(right_text):
        return tokens, "", None
    main = tokens[:split]
    if not main or main[-1][2] > width * 0.78:
        return tokens, "", None
    counts: dict[tuple[float, float, float], int] = {}
    for token in right:
        color = token[3]
        if color:
            counts[color] = counts.get(color, 0) + len(token[0])
    right_color = max(counts, key=counts.get) if counts else None
    return main, right_text, right_color


def _attach_section_rules(
    paragraphs: list[PageParagraph], plumber_page, width: float
) -> None:
    """Mark headings that sit directly above a long thin horizontal rule so the
    Word output can reproduce the section divider line."""

    try:
        candidates: list[tuple[float, float]] = []
        items = list(getattr(plumber_page, "lines", []) or []) + list(
            getattr(plumber_page, "rects", []) or []
        )
        for item in items:
            x0 = float(item.get("x0") or 0)
            x1 = float(item.get("x1") or 0)
            top = float(item.get("top") or 0)
            bottom = float(item.get("bottom") or top)
            if x1 - x0 > width * 0.3 and bottom - top < 3:
                candidates.append((top, bottom))
    except Exception:  # noqa: BLE001 - optional page geometry
        return
    if not candidates:
        return
    for paragraph in paragraphs:
        if not paragraph.heading_level:
            continue
        lower = paragraph.top + paragraph.size * 1.1
        upper = paragraph.top + paragraph.size * 3.2
        for top, bottom in candidates:
            if lower <= top <= upper or lower <= bottom <= upper:
                paragraph.rule = True
                break


def _page_links(pdf_page, plumber_page) -> list[PageLink]:
    """Return link labels and external URIs from PDF link annotations."""

    try:
        annotations = pdf_page.get("/Annots") or []
        page_height = float(pdf_page.mediabox.height)
    except Exception:  # noqa: BLE001
        return []
    try:
        words = plumber_page.extract_words(
            extra_attrs=["size", "fontname", "non_stroking_color"],
            keep_blank_chars=False,
        )
    except Exception:  # noqa: BLE001
        words = []

    links: list[PageLink] = []
    seen: set[tuple[str, str]] = set()
    for reference in list(annotations)[:200]:
        try:
            annotation = reference.get_object()
            if annotation.get("/Subtype") != "/Link":
                continue
            rect = annotation.get("/Rect")
            if not rect or len(rect) != 4:
                continue
            x0, y0, x1, y1 = (float(value) for value in rect)
            top = page_height - max(y0, y1)
            bottom = page_height - min(y0, y1)
            selected = []
            for word in words:
                center_x = (float(word.get("x0") or 0) + float(word.get("x1") or 0)) / 2
                center_y = (float(word.get("top") or 0) + float(word.get("bottom") or 0)) / 2
                if (
                    min(x0, x1) <= center_x <= max(x0, x1)
                    and top <= center_y <= bottom
                ):
                    selected.append(word)
            blue_words = [
                word
                for word in selected
                if _is_link_color(word.get("non_stroking_color"))
            ]
            if blue_words:
                selected = blue_words
            deduped = []
            seen_words: set[tuple[str, float, float]] = set()
            for word in sorted(
                selected, key=lambda item: float(item.get("x0") or 0)
            ):
                key_word = (
                    str(word.get("text") or ""),
                    round(float(word.get("x0") or 0), 1),
                    round(float(word.get("top") or 0), 1),
                )
                if key_word in seen_words:
                    continue
                seen_words.add(key_word)
                deduped.append(word)
            unique_texts: list[str] = []
            for word in deduped:
                text = str(word.get("text") or "").strip()
                if text and text not in unique_texts:
                    unique_texts.append(text)
            label = re.sub(r"\s+", " ", " ".join(unique_texts)).strip()
            if not label:
                continue
            uri = None
            action = annotation.get("/A")
            if action:
                action = action.get_object()
                candidate = action.get("/URI")
                if candidate:
                    uri = str(candidate)
            key = (label, uri or "")
            if key in seen:
                continue
            seen.add(key)
            links.append(PageLink(label=label, uri=uri))
        except Exception:  # noqa: BLE001
            continue
    return links


def _image_assets(
    pdf_page,
    plumber_page,
    page_number: int,
) -> list[PageImage]:
    bboxes: list[tuple[float, float, float, float]] = []
    try:
        for image in sorted(
            plumber_page.images,
            key=lambda item: (float(item.get("top") or 0), float(item.get("x0") or 0)),
        ):
            bboxes.append(
                (
                    float(image.get("x0") or 0),
                    float(image.get("top") or 0),
                    float(image.get("x1") or 0),
                    float(image.get("bottom") or 0),
                )
            )
    except Exception:  # noqa: BLE001 - optional metadata
        bboxes = []

    results: list[PageImage] = []
    seen: set[str] = set()
    try:
        raw_images = list(pdf_page.images)
    except Exception:  # noqa: BLE001 - malformed image streams
        return results

    for index, item in enumerate(raw_images[:MAX_IMAGES_PER_PAGE]):
        try:
            pil_image = item.image
            if pil_image is None:
                continue
            pil_image = ImageOps.exif_transpose(pil_image)
            width, height = pil_image.size
            if width < 24 or height < 24:
                continue
            longest = max(width, height)
            if longest > 2400:
                scale = 2400 / longest
                pil_image = pil_image.resize(
                    (max(1, int(width * scale)), max(1, int(height * scale))),
                    Image.Resampling.LANCZOS,
                )
            if pil_image.mode not in {"RGB", "RGBA"}:
                pil_image = pil_image.convert("RGBA" if "A" in pil_image.mode else "RGB")
            buffer = io.BytesIO()
            pil_image.save(buffer, format="PNG", optimize=True)
            data = buffer.getvalue()
            digest = hashlib.sha1(data).hexdigest()
            if digest in seen:
                continue
            seen.add(digest)
            results.append(
                PageImage(
                    data=data,
                    width=pil_image.width,
                    height=pil_image.height,
                    top=bboxes[index][1] if index < len(bboxes) else None,
                    bbox=bboxes[index] if index < len(bboxes) else None,
                )
            )
        except Exception:  # noqa: BLE001 - skip undecodable embedded images
            continue
    return results


_MAX_CMAP_BYTES = 4 * 1024 * 1024
_MAX_CMAP_ENTRIES = 65_536
_MAX_STRIP_RECORDS = 100_000
_MAX_STRIP_FORMS = 2_048


def _parse_tounicode(font) -> tuple[dict[int, str], int]:
    """Parse a simple ToUnicode CMap into ``code -> text``.

    Some LibreOffice exports use clipped Form XObjects with a single-byte
    TrueType encoding. The normal PDF text extractor sees every clipped copy;
    this small decoder is used only by the strip-form fallback below.
    """

    try:
        cmap_ref = font.get("/ToUnicode")
        if cmap_ref is None:
            return {}, 1
        data = cmap_ref.get_object().get_data()
        if len(data) > _MAX_CMAP_BYTES:
            return {}, 1
        data = data.decode("latin1", "ignore")
    except Exception:  # noqa: BLE001 - optional font metadata
        return {}, 1

    code_bytes = 1
    match = re.search(
        r"begincodespacerange\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>",
        data,
    )
    if match:
        code_bytes = max(1, len(match.group(1)) // 2)

    mapping: dict[int, str] = {}
    for block in re.findall(r"beginbfchar(.*?)endbfchar", data, re.S):
        for source, target in re.findall(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block
        ):
            if len(mapping) >= _MAX_CMAP_ENTRIES:
                return mapping, code_bytes
            try:
                mapping[int(source, 16)] = bytes.fromhex(target).decode(
                    "utf-16-be", "ignore"
                )
            except ValueError:
                continue

    for block in re.findall(r"beginbfrange(.*?)endbfrange", data, re.S):
        for source, end, target in re.findall(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>",
            block,
        ):
            try:
                start_code = int(source, 16)
                end_code = int(end, 16)
                if end_code < start_code:
                    continue
                start_text = int(target, 16)
                for code in range(
                    start_code, min(end_code, start_code + _MAX_CMAP_ENTRIES) + 1
                ):
                    if len(mapping) >= _MAX_CMAP_ENTRIES:
                        return mapping, code_bytes
                    mapping[code] = chr(start_text + code - start_code)
            except (ValueError, OverflowError):
                continue
        for source, end, target_list in re.findall(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[(.*?)\]",
            block,
            re.S,
        ):
            try:
                start_code = int(source, 16)
                targets = re.findall(r"<([0-9A-Fa-f]+)>", target_list)
                for offset, target in enumerate(targets):
                    if len(mapping) >= _MAX_CMAP_ENTRIES:
                        return mapping, code_bytes
                    mapping[start_code + offset] = bytes.fromhex(target).decode(
                        "utf-16-be", "ignore"
                    )
            except ValueError:
                continue
    return mapping, code_bytes


def _decode_pdf_text(value, cmap: dict[int, str], code_bytes: int) -> str:
    if hasattr(value, "original_bytes"):
        raw = value.original_bytes
    elif isinstance(value, bytes):
        raw = value
    else:
        raw = str(value).encode("latin-1", "ignore")
    if not cmap:
        return raw.decode("latin-1", "ignore")
    output: list[str] = []
    for index in range(0, len(raw), code_bytes):
        code = int.from_bytes(raw[index : index + code_bytes], "big")
        output.append(cmap.get(code, ""))
    return "".join(output)


def _strip_form_base(pdf_page):
    """Return the shared full-page Form XObject for a strip-form page.

    LibreOffice can export a page as many clipped horizontal strips, each
    drawing the same full-page form. PDF text extractors then see dozens of
    copies. Detecting this structure lets APOS read the base form once.
    """

    try:
        page_width = float(pdf_page.mediabox.width)
        page_height = float(pdf_page.mediabox.height)
        resources = pdf_page.get("/Resources") or {}
        xobjects = resources.get("/XObject") or {}
    except Exception:  # noqa: BLE001 - optional page metadata
        return None
    if not xobjects:
        return None

    candidates: list[tuple[object, str]] = []
    inner_names: set[str] = set()
    for _, reference in list(xobjects.items())[:_MAX_STRIP_FORMS]:
        try:
            form = reference.get_object()
            if form.get("/Subtype") != "/Form":
                continue
            bbox = form.get("/BBox")
            if not bbox or len(bbox) != 4:
                continue
            x0, y0, x1, y1 = (float(value) for value in bbox)
            width = abs(x1 - x0)
            height = abs(y1 - y0)
            if width < page_width * 0.8 or height > page_height * 0.5:
                continue
            data = form.get_data()
            match = re.search(rb"/([A-Za-z0-9_.-]+)\s+Do", data)
            if not match:
                continue
            inner_name = match.group(1).decode("latin-1")
            inner_ref = (
                (form.get("/Resources") or {}).get("/XObject") or {}
            ).get("/" + inner_name)
            if inner_ref is None:
                continue
            inner = inner_ref.get_object()
            if inner.get("/Subtype") != "/Form":
                continue
            candidates.append((form, inner_name))
            inner_names.add(inner_name)
        except Exception:  # noqa: BLE001 - skip malformed forms
            continue

    if len(candidates) < 4 or len(inner_names) != 1:
        return None

    intervals: list[tuple[float, float]] = []
    for form, _ in candidates:
        try:
            _, y0, _, y1 = (float(value) for value in form["/BBox"])
            intervals.append((min(y0, y1), max(y0, y1)))
        except Exception:  # noqa: BLE001
            continue
    intervals.sort()
    covered = 0.0
    covered_to = 0.0
    for start, end in intervals:
        if end <= covered_to:
            continue
        covered += end - max(start, covered_to)
        covered_to = max(covered_to, end)
    if covered < page_height * 0.85:
        return None

    first_form = candidates[0][0]
    inner_ref = (
        (first_form.get("/Resources") or {}).get("/XObject") or {}
    ).get("/" + candidates[0][1])
    inner = inner_ref.get_object()
    try:
        inner_bbox = inner["/BBox"]
        inner_width = abs(float(inner_bbox[2]) - float(inner_bbox[0]))
        inner_height = abs(float(inner_bbox[3]) - float(inner_bbox[1]))
        if inner_width < page_width * 0.9 or inner_height < page_height * 0.9:
            return None
    except Exception:  # noqa: BLE001
        return None

    strips: list[tuple[tuple[float, float, float, float], list[float]]] = []
    for form, _ in candidates:
        try:
            bbox_values = tuple(float(value) for value in form["/BBox"])
            matrix_values = form.get("/Matrix") or [1, 0, 0, 1, 0, 0]
            matrix = [float(value) for value in matrix_values]
            strips.append(
                (
                    (
                        bbox_values[0],
                        bbox_values[1],
                        bbox_values[2],
                        bbox_values[3],
                    ),
                    matrix,
                )
            )
        except Exception:  # noqa: BLE001
            continue
    return inner, strips


def _strip_form_structure(
    pdf_page,
    reader,
    plumber_page,
    page_number: int,
    *,
    include_images: bool,
    image_budget: int,
) -> PageStructure | None:
    base_info = _strip_form_base(pdf_page)
    if base_info is None:
        return None
    base, strips = base_info

    try:
        width = float(pdf_page.mediabox.width)
        height = float(pdf_page.mediabox.height)
    except Exception:  # noqa: BLE001
        return None

    fonts = {}
    try:
        for name, reference in (base.get("/Resources") or {}).get(
            "/Font", {}
        ).items():
            fonts[str(name)] = reference.get_object()
    except Exception:  # noqa: BLE001
        return None
    cmaps = {
        name: _parse_tounicode(font) for name, font in fonts.items()
    }
    font_bold = {}
    for name, font in fonts.items():
        try:
            font_bold[name] = bool(
                _BOLD_FONT.search(str(font.get("/BaseFont") or ""))
            )
        except Exception:  # noqa: BLE001
            font_bold[name] = False

    # Page-level text can exist outside the clipped forms (for example a title
    # and experience bullets). It uses the page's own font resources, which are
    # different from the base form's fonts.
    outer_font_names: set[str] = set()
    try:
        base_names = {
            str(font.get("/BaseFont") or "").lstrip("/")
            for font in fonts.values()
        }
        page_fonts = (pdf_page.get("/Resources") or {}).get("/Font", {})
        for reference in page_fonts.values():
            base_name = str(
                reference.get_object().get("/BaseFont") or ""
            ).lstrip("/")
            if base_name and base_name not in base_names:
                outer_font_names.add(base_name)
    except Exception:  # noqa: BLE001
        outer_font_names = set()

    records: list[dict[str, object]] = []
    font_name = "/F1"
    font_size = 10.0
    x = 0.0
    y = 0.0
    fill_color: tuple[float, float, float] | None = None
    try:
        stream = ContentStream(base, reader)
    except Exception:  # noqa: BLE001
        return None

    for operands, operator in stream.operations:
        op = (
            operator.decode("latin-1")
            if isinstance(operator, bytes)
            else str(operator)
        )
        try:
            if op == "Tf":
                font_name = str(operands[0])
                font_size = float(operands[1])
            elif op == "rg":
                fill_color = _norm_color([float(v) for v in operands[:3]])
            elif op == "g":
                fill_color = _norm_color(float(operands[0]))
            elif op == "k":
                fill_color = _norm_color([float(v) for v in operands[:4]])
            elif op in {"sc", "scn"}:
                values = [float(v) for v in operands]
                if len(values) in (1, 3, 4):
                    fill_color = _norm_color(values)
            elif op == "TD":
                x = float(operands[0])
                y = float(operands[1])
            elif op == "Td":
                x += float(operands[0])
                y += float(operands[1])
            elif op == "Tm":
                x = float(operands[4])
                y = float(operands[5])
            elif op == "T*":
                y -= max(1.0, font_size * 1.2)
            elif op in {"Tj", "TJ"}:
                cmap, code_bytes = cmaps.get(font_name, ({}, 1))
                values = (
                    [operands[0]]
                    if op == "Tj"
                    else [
                        item
                        for item in operands[0]
                        if not isinstance(item, (int, float))
                    ]
                )
                text = "".join(
                    _decode_pdf_text(value, cmap, code_bytes)
                    for value in values
                )
                text = re.sub(r"\s+", " ", text).strip()
                if text and len(records) < _MAX_STRIP_RECORDS:
                    records.append(
                        {
                            "top": height - y - font_size,
                            "y": y,
                            "x": x,
                            "size": font_size,
                            "font": font_name,
                            "text": text,
                            "color": fill_color,
                            "source": "base",
                        }
                    )
        except (IndexError, TypeError, ValueError):
            continue

    if outer_font_names:
        try:
            outer_words = plumber_page.extract_words(
                extra_attrs=["size", "fontname", "non_stroking_color"],
                keep_blank_chars=False,
            )
        except Exception:  # noqa: BLE001 - optional page-level text
            outer_words = []
        for word in outer_words:
            try:
                if str(word.get("fontname")) not in outer_font_names:
                    continue
                text = re.sub(r"\s+", " ", str(word.get("text") or "")).strip()
                if not text or len(records) >= _MAX_STRIP_RECORDS:
                    continue
                records.append(
                    {
                        "top": float(word.get("top") or 0),
                        "y": None,
                        "x": float(word.get("x0") or 0),
                        "size": float(word.get("size") or 10),
                        "font": str(word.get("fontname") or ""),
                        "text": text,
                        "color": _norm_color(word.get("non_stroking_color")),
                        "source": "outer",
                    }
                )
            except (TypeError, ValueError):
                continue

    visible_records: list[dict[str, object]] = []
    unmatched_records: list[dict[str, object]] = []
    matched_count = 0
    seen_records: set[tuple[str, float, float]] = set()
    for record in records:
        if record.get("source") == "outer":
            visible_records.append(record)
            continue
        raw_y = record.get("y")
        if raw_y is None:
            continue
        try:
            raw_x = float(record["x"])
            raw_y = float(raw_y)
            size = float(record["size"])
        except (TypeError, ValueError):
            continue
        matches: list[tuple[float, float, float]] = []
        for bbox, matrix in strips:
            y0, y1 = sorted((bbox[1], bbox[3]))
            visible_x = matrix[0] * raw_x + matrix[2] * raw_y + matrix[4]
            visible_y = matrix[1] * raw_x + matrix[3] * raw_y + matrix[5]
            overlap = max(
                0.0,
                min(visible_y + size, y1) - max(visible_y, y0),
            )
            if overlap > 0:
                matches.append((overlap, visible_x, visible_y))
        if not matches:
            unmatched_records.append(record)
            continue
        matched_count += 1
        _, visible_x, visible_y = max(matches, key=lambda item: item[0])
        top = height - visible_y - size
        key = (
            str(record.get("text") or ""),
            round(visible_x, 1),
            round(top, 1),
        )
        if key in seen_records:
            continue
        seen_records.add(key)
        visible_records.append(
            {
                **record,
                "x": visible_x,
                "top": top,
                "source": "base-visible",
            }
        )

    if matched_count == 0 and unmatched_records:
        # The strip geometry/matrix mapping failed for every record. Falling
        # back to raw base-form coordinates keeps the text visible instead of
        # silently dropping whole lines.
        for record in unmatched_records:
            key = (
                str(record.get("text") or ""),
                round(float(record.get("x") or 0), 1),
                round(float(record.get("top") or 0), 1),
            )
            if key in seen_records:
                continue
            seen_records.add(key)
            visible_records.append(record)

    if not visible_records:
        return None
    visible_records.sort(
        key=lambda item: (float(item["top"]), float(item["x"]))
    )
    records = visible_records

    lines: list[list[dict[str, object]]] = []
    for record in records:
        if not lines:
            lines.append([record])
            continue
        previous = lines[-1][0]
        if abs(float(record["top"]) - float(previous["top"])) <= max(
            2.0, min(4.0, float(record["size"]) * 0.25)
        ):
            lines[-1].append(record)
        else:
            lines.append([record])

    body_size = statistics.median(
        float(record["size"]) for record in records
    )

    paragraphs: list[PageParagraph] = []
    current: list[str] = []
    current_runs: list[TextRun] = []
    current_top = 0.0
    current_x0 = 0.0
    current_x1 = 0.0
    current_size = body_size
    current_bold = False
    current_right_text = ""
    current_right_color: tuple[float, float, float] | None = None
    previous_bottom: float | None = None
    previous_x1: float | None = None
    previous_bold = False

    def flush() -> None:
        nonlocal current, current_runs, current_right_text, current_right_color
        text = re.sub(r"\s+", " ", " ".join(current)).strip()
        if text:
            paragraphs.append(
                PageParagraph(
                    text=text,
                    top=current_top,
                    x0=current_x0,
                    x1=current_x1,
                    size=current_size,
                    bold=current_bold,
                    runs=_merge_runs(current_runs),
                    right_text=current_right_text,
                    right_color=current_right_color,
                )
            )
        current = []
        current_runs = []
        current_right_text = ""
        current_right_color = None

    pending_bullet = ""
    for line in lines:
        ordered = sorted(line, key=lambda item: float(item["x"]))
        tokens = []
        for item in ordered:
            item_size = float(item["size"])
            item_x = float(item["x"])
            item_color = item.get("color")
            tokens.append(
                (
                    str(item["text"]),
                    item_x,
                    item_x + len(str(item["text"])) * item_size * 0.55,
                    item_color if isinstance(item_color, tuple) else None,
                )
            )
        main_tokens, right_text, right_color = _split_right_cluster(tokens, width)
        text = re.sub(
            r"\s+", " ", " ".join(token[0] for token in main_tokens)
        ).strip()
        if not text:
            continue
        if text in {"•", "-", "–", "*", "●"}:
            pending_bullet = text
            continue
        if pending_bullet:
            text = f"{pending_bullet} {text}"
            pending_bullet = ""
        if right_text and current:
            flush()

        bullet = ""
        bare_text = text
        for marker in ("•", "-", "–", "●", "*"):
            if text.startswith(marker):
                bullet = marker
                bare_text = text[len(marker) :].strip()
                break
        if (
            current
            and bullet
            and bare_text[:1].islower()
            and previous_x1 is not None
            and previous_x1 >= width * 0.72
            and previous_bottom is not None
            and -2.0
            <= float(ordered[0]["top"]) - previous_bottom
            <= max(2.5, float(ordered[0]["size"]) * 0.7)
            and abs(float(ordered[0]["x"]) - current_x0) <= 8
        ):
            # A clipped bullet marker can land on the wrapped continuation
            # line. Move it back to the first line and merge the continuation.
            current[0] = f"{bullet} {current[0]}".strip()
            text = bare_text

        main_ordered = ordered[: len(main_tokens)]
        size = max(float(item["size"]) for item in main_ordered)
        bold = any(
            font_bold.get(str(item["font"]), False)
            or _BOLD_FONT.search(str(item["font"]))
            for item in main_ordered
        )
        top = min(float(item["top"]) for item in main_ordered)
        x0 = min(float(item["x"]) for item in main_ordered)
        x1 = max(token[2] for token in main_tokens)
        heading = _heading_level(text, size, body_size, bold, x1 - x0)

        runs: list[TextRun] = []
        for token_text, _token_x0, _token_x1, token_color in main_tokens:
            if runs and runs[-1].color == token_color:
                runs[-1] = TextRun(runs[-1].text + " " + token_text, token_color)
            else:
                runs.append(TextRun((" " if runs else "") + token_text, token_color))
        runs = _merge_runs(runs)

        if heading is not None:
            flush()
            paragraphs.append(
                PageParagraph(
                    text=text,
                    top=top,
                    heading_level=heading,
                    x0=x0,
                    x1=x1,
                    size=size,
                    bold=bold,
                    runs=runs,
                    right_text=right_text,
                    right_color=right_color,
                )
            )
            previous_bottom = top + size * 1.2
            previous_x1 = x1
            previous_bold = bold
            continue

        if current:
            gap = top - (previous_bottom if previous_bottom is not None else top)
            continuation = (
                gap <= max(2.5, size * 0.7)
                and abs(x0 - current_x0) <= 8
                and previous_x1 is not None
                and previous_x1 >= width * 0.72
                and not text.startswith(("•", "-", "–", "*", "●"))
                and not bold
                and not previous_bold
            )
            if not continuation:
                flush()
        if not current:
            current_top = top
            current_x0 = x0
            current_size = size
            current_bold = bold
            current_right_text = right_text
            current_right_color = right_color
        if current_runs and current_runs[-1].text:
            current_runs[-1] = TextRun(
                current_runs[-1].text + " ", current_runs[-1].color
            )
        current_runs.extend(runs)
        current.append(text)
        current_x1 = max(current_x1, x1)
        previous_bottom = top + size * 1.2
        previous_x1 = x1
        previous_bold = bold
    flush()

    _attach_section_rules(paragraphs, plumber_page, width)

    structure = PageStructure(
        page_number=page_number,
        width=width,
        height=height,
        paragraphs=paragraphs,
    )
    structure.text_characters = sum(len(paragraph.text) for paragraph in paragraphs)
    if include_images and image_budget > 0:
        structure.images = _image_assets(
            pdf_page, plumber_page, page_number
        )[:image_budget]
    structure.links = _page_links(pdf_page, plumber_page)
    return structure


_CID_PATTERN = re.compile(r"\(cid:\d+\)")


def _warn_cid_text(
    words: list[dict[str, object]], page_number: int, warnings: list
) -> None:
    """Warn when a page's font lacks a ToUnicode map for many glyphs."""

    total = 0
    affected = 0
    for word in words:
        text = str(word.get("text") or "")
        if not text.strip():
            continue
        total += 1
        if _CID_PATTERN.search(text):
            affected += 1
    if total and affected >= 5 and affected / total >= 0.08:
        warnings.append(
            ConversionWarning(
                "font-unicode-missing",
                f"Page {page_number}: {affected} words use a font without a proper "
                "Unicode mapping. Those characters may appear as (cid:xx) in the "
                "output; OCR is needed to recover them.",
            )
        )


def _column_runs(column: list[dict[str, object]]) -> list[TextRun]:
    """Split one rotated text column into runs grouped by fill color.

    Word gaps detected from character geometry become spaces so the runs match
    the paragraph text exactly.
    """

    runs: list[TextRun] = []
    previous_bottom: float | None = None
    for char in column:
        text = str(char.get("text") or "")
        if not text.strip():
            continue
        size = float(char.get("size") or 10.0)
        top = float(char.get("top") or 0)
        bottom = float(char.get("bottom") or top)
        separator = ""
        if previous_bottom is not None and top - previous_bottom > size * 0.18:
            separator = " "
        color = _norm_color(char.get("non_stroking_color"))
        if runs and runs[-1].color == color:
            runs[-1] = TextRun(runs[-1].text + separator + text, color)
        else:
            runs.append(TextRun((separator if runs else "") + text, color))
        previous_bottom = bottom
    return runs


def _rotated_paragraphs(
    rotated_chars: list[dict[str, object]],
) -> list[PageParagraph]:
    """Build paragraphs for sideways (rotated) text such as vertical dates.

    Rotated characters are grouped into columns by x position. Characters are
    used instead of words because pdfplumber's rotated word grouping is not
    reliable, while chars carry a deterministic stream order and matrix. Each
    column becomes one paragraph whose box is the pre-rotation horizontal box
    around the column center, so rotating the text box reproduces the layout.
    """

    if not rotated_chars:
        return []
    columns: dict[int, list[dict[str, object]]] = {}
    for char in rotated_chars:
        try:
            key = int(round(float(char.get("x0") or 0) / 4))
        except (TypeError, ValueError):
            continue
        columns.setdefault(key, []).append(char)
    paragraphs: list[PageParagraph] = []
    for key in sorted(columns):
        raw_column = columns[key]
        try:
            col_x0 = min(float(c.get("x0") or 0) for c in raw_column)
            col_x1 = max(float(c.get("x1") or 0) for c in raw_column)
        except (TypeError, ValueError):
            continue
        # The text advance direction in PDF space is (a, b) from the char
        # matrix; b < 0 means the line reads top-to-bottom on the page,
        # b > 0 bottom-to-top.
        reading_down = True
        for char in raw_column:
            matrix = char.get("matrix")
            if matrix:
                try:
                    reading_down = float(matrix[1]) <= 0
                except (TypeError, ValueError, IndexError):
                    reading_down = True
                break
        column = sorted(
            raw_column,
            key=lambda c: float(c.get("top") or 0),
            reverse=not reading_down,
        )
        parts: list[str] = []
        previous_bottom: float | None = None
        for char in column:
            text = str(char.get("text") or "")
            if not text.strip():
                continue
            size = float(char.get("size") or 10.0)
            top = float(char.get("top") or 0)
            bottom = float(char.get("bottom") or top)
            if previous_bottom is not None and top - previous_bottom > size * 0.18:
                parts.append(" ")
            parts.append(text)
            previous_bottom = bottom
        text = "".join(parts).strip()
        if not text:
            continue
        try:
            x0 = min(float(c.get("x0") or 0) for c in column)
            x1 = max(float(c.get("x1") or 0) for c in column)
            top = min(float(c.get("top") or 0) for c in column)
            bottom = max(float(c.get("bottom") or 0) for c in column)
        except (TypeError, ValueError):
            continue
        size = max(float(c.get("size") or 10.0) for c in column)
        bold = any(
            _BOLD_FONT.search(str(c.get("fontname") or "")) for c in column
        )
        center_x = (x0 + x1) / 2
        center_y = (top + bottom) / 2
        long_side = max(12.0, bottom - top)
        short_side = max(6.0, x1 - x0)
        paragraphs.append(
            PageParagraph(
                text=text,
                top=center_y - short_side / 2,
                x0=center_x - long_side / 2,
                x1=center_x + long_side / 2,
                size=size,
                bold=bold,
                runs=_merge_runs(_column_runs(column)),
                rotation=90.0 if reading_down else 270.0,
            )
        )
    return paragraphs


def extract_page_structure(
    plumber_page,
    pdf_page,
    page_number: int,
    *,
    include_images: bool,
    image_budget: int,
    reader: PdfReader | None = None,
) -> tuple[PageStructure, list[ConversionWarning]]:
    warnings: list[ConversionWarning] = []

    if reader is not None:
        stripped = _strip_form_structure(
            pdf_page,
            reader,
            plumber_page,
            page_number,
            include_images=include_images,
            image_budget=image_budget,
        )
        if stripped is not None:
            warnings.append(
                ConversionWarning(
                    "strip-form-reconstruction",
                    "This PDF repeats clipped text layers. APOS reconstructed the visible text from the base page form once.",
                )
            )
            return stripped, warnings
    width = float(plumber_page.width)
    height = float(plumber_page.height)
    structure = PageStructure(page_number=page_number, width=width, height=height)

    # Collapse glow/shadow glyph copies before word extraction so effect
    # layers never reach the text reconstruction.
    deduped_chars = plumber_page.chars
    if deduped_chars:
        deduped_chars, removed_paints = _dedupe_glyph_copies(deduped_chars)
        if removed_paints > 0:
            warnings.append(
                ConversionWarning(
                    "overlay-layers-removed",
                    f"Page {page_number}: {removed_paints} duplicate glyph paints "
                    "from text effect layers (bold/glow copies) were removed "
                    "before reconstruction.",
                )
            )

    try:
        # Page.extract_words always feeds the page's own (undeduped) chars to
        # pdfplumber.utils.extract_words, so call the utility directly with
        # the deduped glyph list.
        words = pdfplumber.utils.extract_words(
            deduped_chars,
            extra_attrs=["size", "fontname", "non_stroking_color"],
            keep_blank_chars=False,
        )
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "text-extraction-failed",
            f"Page {page_number} text could not be extracted.",
        ) from error
    _warn_cid_text(words, page_number, warnings)

    tables: list[PageTable] = []
    boxes: list[tuple[float, float, float, float]] = []
    table_coverage: list[
        list[tuple[tuple[float, float, float, float], str]]
    ] = []
    all_coverage: list[tuple[tuple[float, float, float, float], str]] = []
    try:
        found_tables = plumber_page.find_tables()
    except Exception:  # noqa: BLE001 - table detection is heuristic
        found_tables = []
        warnings.append(
            ConversionWarning(
                "table-detection",
                f"Page {page_number}: table detection failed; page text was still extracted.",
            )
        )
    for table in found_tables[:MAX_TABLES_PER_PAGE]:
        rows = _table_rows(table)
        if (
            not rows
            or len(rows) < 2
            or max(len(row) for row in rows) < 2
        ):
            # A single row or single column is not a data grid. Card frames,
            # cut lines and decorative rules are often misread as such
            # "tables" spanning the whole page; keeping their words in the
            # paragraph flow avoids swallowing the page into one cell.
            continue

        # Page titles above a ruled table are often absorbed into the grid as
        # rows whose text sits in a single cell. They read as degenerate
        # one-cell rows in Word/Excel, so return them to the paragraph flow.
        lead, trail = _single_cell_row_spill(rows)
        if lead + trail >= len(rows):
            # Every detected row holds at most one text line: this is a text
            # frame, not a data grid.
            continue
        if lead or trail:
            keep_until = len(rows) - trail if trail else len(rows)
            rows = rows[lead:keep_until]
            warnings.append(
                ConversionWarning(
                    "table-title-rows-recovered",
                    f"Page {page_number}: {lead + trail} absorbed title line(s) were "
                    "moved out of the detected table into the text flow.",
                )
            )

        try:
            x0, top, x1, bottom = table.bbox
        except Exception:  # noqa: BLE001
            x0 = top = x1 = bottom = 0.0

        plumber_rows = table.rows
        if lead or trail:
            keep_until = len(plumber_rows) - trail if trail else len(plumber_rows)
            kept_plumber_rows = plumber_rows[lead:keep_until]
            try:
                kept_tops = [
                    float(cell[1])
                    for row in kept_plumber_rows
                    for cell in row.cells
                    if cell is not None
                ]
                kept_bottoms = [
                    float(cell[3])
                    for row in kept_plumber_rows
                    for cell in row.cells
                    if cell is not None
                ]
                if kept_tops:
                    top = min(kept_tops)
                if kept_bottoms:
                    bottom = max(kept_bottoms)
            except Exception:  # noqa: BLE001 - geometry nicety only
                pass
        else:
            kept_plumber_rows = plumber_rows

        boxes.append((float(x0), float(top), float(x1), float(bottom)))
        coverage: list[tuple[tuple[float, float, float, float], str]] = []
        try:
            for row_index, plumber_row in enumerate(kept_plumber_rows):
                for column_index, plumber_cell in enumerate(plumber_row.cells):
                    if plumber_cell is None:
                        continue
                    cell_text = ""
                    if row_index < len(rows) and column_index < len(rows[row_index]):
                        cell_text = re.sub(
                            r"\s+", "", str(rows[row_index][column_index]).lower()
                        )
                    coverage.append(
                        (
                            (
                                float(plumber_cell[0]),
                                float(plumber_cell[1]),
                                float(plumber_cell[2]),
                                float(plumber_cell[3]),
                            ),
                            cell_text,
                        )
                    )
        except Exception:  # noqa: BLE001 - no cell geometry available
            coverage = []
        table_coverage.append(coverage)
        all_coverage.extend(coverage)
        cell_colors = _table_cell_colors(table, words)
        if cell_colors and (lead or trail):
            keep_until = len(cell_colors) - trail if trail else len(cell_colors)
            cell_colors = cell_colors[lead:keep_until]
        tables.append(
            PageTable(
                rows=rows,
                top=float(top),
                row_count=len(rows),
                column_count=max(len(row) for row in rows),
                column_widths=_table_column_widths(table),
                cell_colors=cell_colors,
                x0=float(x0),
                x1=float(x1),
                bottom=float(bottom),
            )
        )
    if len(found_tables) > MAX_TABLES_PER_PAGE:
        warnings.append(
            ConversionWarning(
                "table-limit",
                f"Page {page_number}: only the first {MAX_TABLES_PER_PAGE} tables were converted.",
            )
        )
    structure.tables = tables

    content_words = []
    recovered_words = 0
    for word in words:
        if _word_in_boxes(word, boxes) and not _word_in_cell_text(word, all_coverage):
            # The word sits inside a detected table region but the table
            # reconstruction did not capture its text. Restore it to the
            # paragraph flow so no line silently disappears.
            recovered_words += 1
            content_words.append(word)
        elif not _word_in_boxes(word, boxes):
            content_words.append(word)
    if recovered_words:
        warnings.append(
            ConversionWarning(
                "table-text-recovered",
                f"Page {page_number}: {recovered_words} words inside detected table "
                "borders were not captured by the table reconstruction and were kept "
                "as regular text.",
            )
        )
    rotated_words = [
        word for word in content_words if word.get("upright") is False
    ]
    upright_words = [
        word for word in content_words if word.get("upright") is not False
    ]
    lines = _group_lines(upright_words)
    body_size = _median_size(lines)
    paragraphs: list[PageParagraph] = []
    current: list[str] = []
    current_runs: list[TextRun] = []
    current_top = 0.0
    previous_bottom: float | None = None
    current_x0: float | None = None
    current_x1: float | None = None
    current_size = body_size
    current_bold = False
    current_right_text = ""
    current_right_color: tuple[float, float, float] | None = None

    def flush() -> None:
        nonlocal current, current_runs, current_top, current_x1
        nonlocal current_right_text, current_right_color
        text = " ".join(current).strip()
        text = re.sub(r"\s+", " ", text)
        if text:
            paragraphs.append(
                PageParagraph(
                    text=text,
                    top=current_top,
                    x0=current_x0 or 36.0,
                    x1=current_x1,
                    size=current_size,
                    bold=current_bold,
                    runs=_merge_runs(current_runs),
                    right_text=current_right_text,
                    right_color=current_right_color,
                )
            )
        current = []
        current_runs = []
        current_right_text = ""
        current_right_color = None
        current_x1 = None

    for line in lines:
        filtered = [
            word for word in line if str(word.get("text") or "").strip()
        ]
        if not filtered:
            continue
        tokens = [
            (
                str(word.get("text")).strip(),
                float(word.get("x0") or 0),
                float(word.get("x1") or 0),
                _norm_color(word.get("non_stroking_color")),
            )
            for word in filtered
        ]
        main_tokens, right_text, right_color = _split_right_cluster(tokens, width)
        main_words = filtered[: len(main_tokens)] if right_text else filtered
        text = _line_text(main_words)
        if not text:
            continue
        if right_text and current:
            flush()
        size = statistics.median(
            float(word.get("size") or body_size) for word in main_words
        )
        bold = _is_bold(main_words)
        top = min(float(word.get("top") or 0) for word in main_words)
        bottom = max(float(word.get("bottom") or top) for word in main_words)
        x0 = min(float(word.get("x0") or 0) for word in main_words)
        x1 = max(float(word.get("x1") or x0) for word in main_words)
        heading = _heading_level(text, size, body_size, bold, x1 - x0)

        if heading is not None:
            flush()
            paragraphs.append(
                PageParagraph(
                    text=text,
                    top=top,
                    heading_level=heading,
                    x0=x0,
                    x1=x1,
                    size=size,
                    bold=bold,
                    runs=_merge_runs(_line_runs(main_words)),
                    right_text=right_text,
                    right_color=right_color,
                )
            )
            previous_bottom = bottom
            current_x0 = None
            current_x1 = None
            continue

        if current:
            gap = top - (previous_bottom or top)
            line_height = max(9.0, size * 1.2)
            indentation_break = (
                current_x0 is not None
                and abs(x0 - current_x0) > 22
                and gap > line_height * 0.9
            )
            if gap > line_height * 1.55 or indentation_break:
                flush()
        if not current:
            current_top = top
            current_x0 = x0
            current_size = size
            current_bold = bold
            current_right_text = right_text
            current_right_color = right_color
        if current_runs and current_runs[-1].text:
            current_runs[-1] = TextRun(
                current_runs[-1].text + " ", current_runs[-1].color
            )
        current_runs.extend(_line_runs(main_words))
        current_x1 = max(current_x1 or x1, x1)
        current.append(text)
        previous_bottom = bottom

    flush()
    _attach_section_rules(paragraphs, plumber_page, width)
    try:
        rotated_chars = [
            char
            for char in (plumber_page.chars or [])
            if char.get("upright") is False
        ]
    except Exception:  # noqa: BLE001 - optional char geometry
        rotated_chars = []
    paragraphs.extend(_rotated_paragraphs(rotated_chars))
    paragraphs.sort(key=lambda p: p.top)
    structure.paragraphs = paragraphs
    structure.text_characters = sum(len(paragraph.text) for paragraph in paragraphs)
    # Count table text as extractable too, so a table-only PDF is not
    # misclassified as a scanned document.
    structure.text_characters += sum(
        len(cell) for table in tables for row in table.rows for cell in row
    )

    if include_images and image_budget > 0:
        structure.images = _image_assets(pdf_page, plumber_page, page_number)[
            :image_budget
        ]
        if len(structure.images) >= image_budget:
            warnings.append(
                ConversionWarning(
                    "image-limit",
                    f"The conversion reached its {MAX_IMAGES_TOTAL}-image limit. Later images were skipped.",
                )
            )
    structure.links = _page_links(pdf_page, plumber_page)
    return structure, warnings


def iterate_structures(
    path: Path,
    *,
    include_images: bool,
) -> tuple[list[PageStructure], list[ConversionWarning]]:
    """Parse every page once and return structures plus conversion warnings."""

    reader = open_pdf(path)
    structures: list[PageStructure] = []
    warnings: list[ConversionWarning] = []
    image_budget = MAX_IMAGES_TOTAL if include_images else 0
    images_used = 0

    with pdfplumber.open(str(path)) as plumber:
        if len(plumber.pages) != len(reader.pages):
            raise ConversionError(
                "invalid-pdf",
                "The PDF page structures disagree. The file may be malformed.",
            )
        for index, page in enumerate(plumber.pages):
            structure, page_warnings = extract_page_structure(
                page,
                reader.pages[index],
                index + 1,
                include_images=include_images,
                image_budget=max(0, image_budget - images_used),
                reader=reader,
            )
            images_used += len(structure.images)
            structures.append(structure)
            warnings.extend(page_warnings)
            if structure.text_characters == 0 and not structure.images:
                warnings.append(
                    ConversionWarning(
                        "scanned-page",
                        f"Page {index + 1} contains no extractable text or images. It may be a scanned page.",
                    )
                )
    return structures, warnings


def normalize_numeric(value: str) -> tuple[int | float, str] | None:
    """Return a safe numeric value and Excel number format, or ``None``.

    Ambiguous identifiers (leading zeros) and formula-like text stay strings.
    Currency and percent symbols are represented as number formats so the
    displayed value is preserved without turning identifiers into numbers.
    """

    text = value.strip()
    if not text or len(text) > 40:
        return None
    if text.startswith(("=", "+", "@")):
        return None
    match = _NUMERIC.match(text)
    if not match:
        return None
    raw_number = match.group("number")
    if not raw_number:
        return None
    negative = raw_number.startswith("(") and raw_number.endswith(")")
    raw_number = raw_number.strip("()").replace(",", "").replace(" ", "")
    if raw_number.endswith("-"):
        raw_number = raw_number[:-1]
        negative = True
    try:
        number = float(raw_number)
    except ValueError:
        return None
    if negative:
        number = -abs(number)

    prefix = match.group("prefix") or ""
    suffix = match.group("suffix") or ""
    percent = suffix == "%"
    currency = prefix or (suffix if suffix in _CURRENCY else "")

    integer_source = "." not in raw_number and not percent and not currency
    if integer_source:
        if re.match(r"^0\d+", raw_number) or re.match(r"^\d{13,}$", raw_number):
            return None
        return int(number), "0"
    if percent:
        return number / 100, "0.00%"
    if currency:
        return number, f'{currency}#,##0.00'
    return number, "#,##0.00"
