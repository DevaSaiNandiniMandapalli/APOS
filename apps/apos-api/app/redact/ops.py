"""Bounded local secure-redaction parity engine.

Browser-local redaction is the primary APOS path. This optional local endpoint
uses PDFium (through pypdfium2), Pillow and ReportLab to render every page,
paint black regions into the rendered image, and rebuild an image-only PDF.
No original PDF objects are copied into the output.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pypdfium2 as pdfium
from PIL import ImageDraw
from pypdf import PdfReader, PdfWriter
from pypdf.errors import FileNotDecryptedError, PdfReadError
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as reportlab_canvas

from app.conversion.errors import ConversionError, ConversionResult

MAX_REDACT_PAGES = 100
MAX_REDACT_REGIONS = 500
RENDER_DPI = 200
MAX_PAGE_PIXELS = 16_000_000


def _read_source(path: Path) -> PdfReader:
    try:
        reader = PdfReader(str(path), strict=False)
    except (PdfReadError, ValueError, OSError, KeyError) as error:
        raise ConversionError(
            "invalid-pdf",
            "This file could not be opened as a PDF.",
        ) from error
    if reader.is_encrypted:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is password-protected. Unlock it before redacting.",
        )
    try:
        page_count = len(reader.pages)
    except (FileNotDecryptedError, PdfReadError, ValueError, KeyError) as error:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is encrypted. Unlock it before redacting.",
        ) from error
    if page_count == 0:
        raise ConversionError("no-pages", "This PDF has no readable pages.")
    if page_count > MAX_REDACT_PAGES:
        raise ConversionError(
            "page-limit",
            f"Secure redaction supports at most {MAX_REDACT_PAGES} pages.",
        )
    root = reader.trailer.get("/Root") or {}
    acroform = root.get("/AcroForm")
    if acroform and "/XFA" in acroform:
        raise ConversionError(
            "unsupported-xfa",
            "XFA forms are not supported by secure redaction.",
        )
    return reader


def _regions(raw: object, page_count: int) -> list[dict[str, Any]]:
    if not isinstance(raw, list) or not raw:
        raise ConversionError(
            "invalid-options",
            "Redaction requires at least one marked region.",
        )
    if len(raw) > MAX_REDACT_REGIONS:
        raise ConversionError(
            "invalid-options",
            f"At most {MAX_REDACT_REGIONS} redaction regions are allowed.",
        )
    result = []
    for item in raw:
        if not isinstance(item, dict):
            raise ConversionError("invalid-options", "Each redaction region must be an object.")
        try:
            page_number = int(item.get("pageNumber"))
            x = float(item.get("x"))
            y = float(item.get("y"))
            width = float(item.get("width"))
            height = float(item.get("height"))
        except (TypeError, ValueError) as error:
            raise ConversionError(
                "invalid-options",
                "Each redaction region needs numeric pageNumber, x, y, width and height.",
            ) from error
        if page_number < 1 or page_number > page_count:
            raise ConversionError(
                "invalid-page-range",
                f"Redaction region page {page_number} is outside this PDF.",
            )
        if (
            x < 0
            or y < 0
            or width <= 0
            or height <= 0
            or x + width > 1.001
            or y + height > 1.001
        ):
            raise ConversionError(
                "invalid-options",
                "Redaction regions must use normalized 0..1 page bounds.",
            )
        result.append(
            {
                "pageNumber": page_number,
                "x": x,
                "y": y,
                "width": width,
                "height": height,
            }
        )
    return result


def _scale_for(width: float, height: float) -> float:
    target = RENDER_DPI / 72
    pixels = width * height * target * target
    if pixels <= MAX_PAGE_PIXELS:
        return target
    return target * (MAX_PAGE_PIXELS / pixels) ** 0.5


def _sanitize_writer(writer: PdfWriter, preserve_metadata: dict[str, str] | None) -> None:
    writer.metadata = preserve_metadata
    root = writer._root_object
    for key in (
        "/Metadata",
        "/Names",
        "/AcroForm",
        "/AF",
        "/Outlines",
        "/OpenAction",
        "/AA",
        "/StructTreeRoot",
    ):
        root.pop(key, None)
    for page in writer.pages:
        page.pop("/Annots", None)
        page.pop("/AA", None)


def redact_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    reader = _read_source(input_path)
    page_count = len(reader.pages)
    regions = _regions(options.get("regions"), page_count)
    preserve_metadata: dict[str, str] | None = None
    if not options.get("sanitizeMetadata", True):
        preserve_metadata = {
            str(key): str(value)
            for key, value in (reader.metadata or {}).items()
            if key
            in {
                "/Title",
                "/Author",
                "/Subject",
                "/Keywords",
                "/Creator",
                "/Producer",
            }
        }

    temporary_pdf = output_path.with_suffix(".render.pdf")
    try:
        pdf = pdfium.PdfDocument(str(input_path))
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-pdf",
            "The PDF could not be opened for secure rendering.",
        ) from error

    try:
        try:
            pdf.init_forms()
        except Exception:  # noqa: BLE001
            pass
        if len(pdf) != page_count:
            raise ConversionError(
                "invalid-pdf",
                "The PDF renderer reported an inconsistent page count.",
            )
        document = reportlab_canvas.Canvas(
            str(temporary_pdf),
            pagesize=(595, 842),
            pageCompression=1,
        )
        images = []
        try:
            for index in range(page_count):
                page = pdf[index]
                width, height = page.get_size()
                scale = _scale_for(width, height)
                bitmap = page.render(
                    scale=scale,
                    draw_annots=True,
                    may_draw_forms=True,
                )
                image = bitmap.to_pil().convert("RGB")
                draw = ImageDraw.Draw(image)
                padding = max(1, round(scale * 1.25))
                for region in (item for item in regions if item["pageNumber"] == index + 1):
                    x0 = round(region["x"] * image.width) - padding
                    y0 = round(region["y"] * image.height) - padding
                    x1 = round((region["x"] + region["width"]) * image.width) + padding
                    y1 = round((region["y"] + region["height"]) * image.height) + padding
                    draw.rectangle(
                        (
                            max(0, x0),
                            max(0, y0),
                            min(image.width - 1, x1),
                            min(image.height - 1, y1),
                        ),
                        fill=(0, 0, 0),
                    )
                document.setPageSize((width, height))
                document.drawImage(
                    ImageReader(image),
                    0,
                    0,
                    width=width,
                    height=height,
                    preserveAspectRatio=False,
                    mask=None,
                )
                document.showPage()
                images.append(image)
        finally:
            document.save()
            for image in images:
                image.close()
    finally:
        pdf.close()

    try:
        writer = PdfWriter(clone_from=str(temporary_pdf))
        _sanitize_writer(writer, preserve_metadata)
        with output_path.open("wb") as handle:
            writer.write(handle)
    finally:
        temporary_pdf.unlink(missing_ok=True)

    try:
        check = PdfReader(str(output_path), strict=False)
        if len(check.pages) != page_count:
            raise ValueError("page count changed")
        if any((page.extract_text() or "").strip() for page in check.pages):
            raise ValueError("text remains")
        if check.get_fields():
            raise ValueError("form fields remain")
        if any(page.get("/Annots") for page in check.pages):
            raise ValueError("annotations remain")
        if list(check.attachments.keys()):
            raise ValueError("attachments remain")
        if options.get("sanitizeMetadata", True) and check.metadata:
            raise ValueError("metadata remains")
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The redacted PDF failed validation and was discarded.",
            status_code=500,
        ) from error

    output_bytes = output_path.stat().st_size
    return ConversionResult(
        summary={
            "operation": "secure-redact",
            "engine": "PDFium render + Pillow + ReportLab + pypdf",
            "pageCount": page_count,
            "regionCount": len(regions),
            "pagesRasterized": page_count,
            "sanitizedMetadata": bool(options.get("sanitizeMetadata", True)),
            "outputBytes": output_bytes,
            "flattened": True,
            "outputMode": "image-only",
            "widthPt": [round(float(page.mediabox.width), 2) for page in reader.pages],
            "heightPt": [round(float(page.mediabox.height), 2) for page in reader.pages],
        }
    )
