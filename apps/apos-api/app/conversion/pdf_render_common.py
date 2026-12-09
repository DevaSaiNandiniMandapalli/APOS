"""Shared ReportLab setup and output validation for APOS Phase 7 renderers.

The fonts shipped with ReportLab (Bitstream Vera, permissive licence) are used so
the renderer does not depend on fonts installed on the host. No shell command,
external converter or network request is involved.
"""

from __future__ import annotations

import re
import threading
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image
from pypdf import PdfReader
from reportlab import rl_config
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image as ReportImage

from app.conversion.errors import ConversionError, ConversionWarning

_FONT_DIR = Path(rl_config.__file__).resolve().parent / "fonts"
_FONTS_READY = False
# Reject decompression bombs before ReportLab/Pillow allocates an enormous
# raster. Pillow raises/warns above this limit.
Image.MAX_IMAGE_PIXELS = 40_000_000
_ILLEGAL_XML = re.compile(
    "[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]"
)
# Characters the bundled Bitstream Vera fonts cannot draw. They are replaced
# with honest ASCII approximations instead of rendering as empty boxes or
# notdef glyphs. Tracked per thread so renderers can disclose the change.
_GLYPH_FALLBACKS = {
    "\u2190": "<-",  # left arrow
    "\u2192": "->",  # right arrow
    "\u2191": "^",  # up arrow
    "\u2193": "v",  # down arrow
    "\u2194": "<->",
    "\u2610": "[ ]",  # ballot box
    "\u2611": "[x]",  # checked box
    "\u2612": "[x]",  # crossed box
    "\u2713": "[v]",  # check mark
    "\u2714": "[v]",  # heavy check mark
    "\u2715": "x",
    "\u2717": "x",  # ballot x
    "\u2718": "x",  # heavy ballot x
    "\u2500": "-", "\u2501": "-",  # box drawing horizontal
    "\u2502": "|", "\u2503": "|",  # box drawing vertical
    "\u250c": "+", "\u2510": "+", "\u2514": "+", "\u2518": "+",
    "\u251c": "+", "\u2524": "+", "\u252c": "+", "\u2534": "+", "\u253c": "+",
    "\u2550": "=", "\u2551": "|",
    "\u2605": "*", "\u2606": "*",
    "\u25aa": ".", "\u25ab": ".", "\u25a0": "[#]", "\u25a1": "[ ]",
    "\u25b6": ">", "\u25c0": "<", "\u25ba": ">", "\u25c4": "<",
}
_GLYPH_PATTERN = re.compile("|".join(re.escape(key) for key in _GLYPH_FALLBACKS))
_glyph_state = threading.local()


def glyph_fallback_count() -> int:
    """Number of characters approximated in this worker thread so far."""

    return int(getattr(_glyph_state, "count", 0))


def ensure_fonts() -> None:
    global _FONTS_READY
    if _FONTS_READY:
        return
    regular = _FONT_DIR / "Vera.ttf"
    bold = _FONT_DIR / "VeraBd.ttf"
    italic = _FONT_DIR / "VeraIt.ttf"
    bold_italic = _FONT_DIR / "VeraBI.ttf"
    if not all(path.is_file() for path in (regular, bold, italic, bold_italic)):
        raise RuntimeError("ReportLab Vera fonts are unavailable.")
    pdfmetrics.registerFont(TTFont("AposSans", str(regular)))
    pdfmetrics.registerFont(TTFont("AposSans-Bold", str(bold)))
    pdfmetrics.registerFont(TTFont("AposSans-Italic", str(italic)))
    pdfmetrics.registerFont(TTFont("AposSans-BoldItalic", str(bold_italic)))
    pdfmetrics.registerFontFamily(
        "AposSans",
        normal="AposSans",
        bold="AposSans-Bold",
        italic="AposSans-Italic",
        boldItalic="AposSans-BoldItalic",
    )
    _FONTS_READY = True


def clean_text(value: object) -> str:
    """Return safe, single-line-ish text for a PDF paragraph/cell."""

    text = "" if value is None else str(value)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = _ILLEGAL_XML.sub("", text)
    if _GLYPH_PATTERN.search(text):
        _glyph_state.count = glyph_fallback_count() + len(
            _GLYPH_PATTERN.findall(text)
        )
        text = _GLYPH_PATTERN.sub(lambda match: _GLYPH_FALLBACKS[match.group()], text)
    return text


def safe_markup(value: str) -> str:
    return escape(clean_text(value), {'"': "&quot;"})


def paragraph_markup(value: str, *, bold: bool = False, italic: bool = False,
                     underline: bool = False) -> str:
    text = safe_markup(value)
    if not text:
        return ""
    if underline:
        text = f"<u>{text}</u>"
    if italic:
        text = f"<i>{text}</i>"
    if bold:
        text = f"<b>{text}</b>"
    return text


def body_style(size: float = 10, leading: float | None = None) -> ParagraphStyle:
    ensure_fonts()
    return ParagraphStyle(
        "AposBody",
        fontName="AposSans",
        fontSize=size,
        leading=leading or size * 1.35,
        textColor=colors.HexColor("#161616"),
        spaceAfter=5,
    )


def heading_style(level: int) -> ParagraphStyle:
    ensure_fonts()
    size = {1: 20, 2: 15, 3: 13, 4: 11.5}.get(level, 11)
    return ParagraphStyle(
        f"AposHeading{level}",
        fontName="AposSans-Bold",
        fontSize=size,
        leading=size * 1.25,
        textColor=colors.HexColor("#111111"),
        spaceBefore=10 if level <= 2 else 7,
        spaceAfter=5,
        keepWithNext=1,
    )


def alignment_style(alignment: object) -> int:
    text = str(alignment).upper()
    if "CENTER" in text:
        return TA_CENTER
    if "RIGHT" in text:
        return TA_RIGHT
    if "JUSTIFY" in text:
        return TA_JUSTIFY
    return TA_LEFT


def render_image(path: Path, max_width: float, max_height: float) -> ReportImage:
    """Create a bounded ReportLab image without distorting its aspect ratio."""

    from io import BytesIO

    from PIL import Image

    data = path.read_bytes()
    with Image.open(BytesIO(data)) as source:
        width, height = source.size
    if not width or not height:
        raise ConversionError("invalid-image", "An embedded image is empty.")
    scale = min(max_width / width, max_height / height, 1.0)
    image = ReportImage(
        BytesIO(data), width=width * scale, height=height * scale
    )
    return image


def validate_pdf_output(
    path: Path,
    *,
    expected_pages: int | None = None,
    require_text: bool = False,
) -> tuple[int, str]:
    """Reopen the generated PDF with pypdf and return (pages, extracted text)."""

    try:
        reader = PdfReader(str(path))
        pages = len(reader.pages)
        if pages == 0:
            raise ValueError("no pages")
        if expected_pages is not None and pages != expected_pages:
            raise ValueError("page count changed")
        text = "\n".join((page.extract_text() or "") for page in reader.pages)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-invalid",
            "The generated PDF failed validation and was discarded.",
            status_code=500,
        ) from error
    if require_text and not text.strip():
        raise ConversionError(
            "output-invalid",
            "The generated PDF contains no extractable text; the renderer did not produce a usable document.",
            status_code=500,
        )
    return pages, text


def page_size_for_spreadsheet() -> tuple[float, float]:
    return landscape(A4)


def page_size_for_document() -> tuple[float, float]:
    return A4


def warning(code: str, message: str) -> ConversionWarning:
    return ConversionWarning(code, message)


def content_width(pagesize: tuple[float, float], margin: float = 16 * mm) -> float:
    return pagesize[0] - (2 * margin)
