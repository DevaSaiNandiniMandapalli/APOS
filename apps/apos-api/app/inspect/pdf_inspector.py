"""Read-only PDF structural inspection for the local APOS service.

The inspector deliberately does not extract document text. It reports structural
metadata, fonts, images, forms, attachments and JavaScript presence so the
Developer Studio can diagnose a PDF without dumping its contents into logs or a
browser response.
"""

from __future__ import annotations

import re
from pathlib import Path

from pypdf import PdfReader

from app.conversion.errors import ConversionError, ConversionWarning
from app.conversion.validation import validate_pdf_file

_PDF_VERSION = re.compile(rb"%PDF-(\d\.\d)")
_MAX_INSPECT_PAGES = 300
_MAX_FONTS = 500
_MAX_IMAGES = 1000
_MAX_METADATA_VALUE_LENGTH = 2000
_METADATA_KEYS = {
    "/Title",
    "/Author",
    "/Subject",
    "/Creator",
    "/Producer",
    "/CreationDate",
    "/ModDate",
    "/Keywords",
}


def _get_object(value):
    return value.get_object() if hasattr(value, "get_object") else value


def _collect_fonts(reader: PdfReader) -> list[dict]:
    fonts: dict[object, dict] = {}
    for page in reader.pages:
        resources = _get_object(page.get("/Resources"))
        if resources is None:
            continue
        font_dict = _get_object(resources.get("/Font"))
        if font_dict is None:
            continue
        for ref in font_dict.values():
            font = _get_object(ref)
            key = getattr(ref, "idnum", id(font))
            if key in fonts:
                continue
            descriptor = _get_object(font.get("/FontDescriptor"))
            encoding = font.get("/Encoding")
            fonts[key] = {
                "name": str(font.get("/BaseFont") or "unknown"),
                "subtype": str(font.get("/Subtype") or "unknown"),
                "encoding": str(encoding) if encoding is not None else None,
                "embedded": bool(
                    descriptor
                    and any(
                        descriptor.get(name)
                        for name in ("/FontFile", "/FontFile2", "/FontFile3")
                    )
                ),
            }
            if len(fonts) >= _MAX_FONTS:
                return list(fonts.values())
    return list(fonts.values())


def _collect_images(reader: PdfReader) -> list[dict]:
    images: dict[object, dict] = {}
    for page in reader.pages:
        resources = _get_object(page.get("/Resources"))
        if resources is None:
            continue
        xobjects = _get_object(resources.get("/XObject"))
        if xobjects is None:
            continue
        for ref in xobjects.values():
            obj = _get_object(ref)
            if str(obj.get("/Subtype") or "") != "/Image":
                continue
            key = getattr(ref, "idnum", id(obj))
            if key in images:
                continue
            images[key] = {
                "width": int(obj.get("/Width") or 0),
                "height": int(obj.get("/Height") or 0),
                "filter": str(obj.get("/Filter") or ""),
                "colorSpace": str(obj.get("/ColorSpace") or ""),
            }
            if len(images) >= _MAX_IMAGES:
                return list(images.values())
    return list(images.values())


def _has_javascript(value, depth: int = 0, seen: set[int] | None = None) -> bool:
    if depth > 6:
        return False
    if seen is None:
        seen = set()
    marker = id(value)
    if marker in seen:
        return False
    seen.add(marker)
    try:
        obj = _get_object(value)
    except Exception:  # noqa: BLE001
        return False
    if isinstance(obj, dict):
        if str(obj.get("/S") or "") == "/JavaScript":
            return True
        if "/JavaScript" in obj and depth == 0:
            return True
        for item in obj.values():
            if _has_javascript(item, depth + 1, seen):
                return True
    elif isinstance(obj, list):
        for item in obj:
            if _has_javascript(item, depth + 1, seen):
                return True
    return False


def _count_outline(reader: PdfReader) -> int:
    count = 0
    stack = list(reader.outline or [])
    seen: set[int] = set()
    while stack:
        item = stack.pop()
        if isinstance(item, list):
            stack.extend(item)
            continue
        marker = id(item)
        if marker in seen:
            continue
        seen.add(marker)
        count += 1
    return count


def inspect_pdf(path: Path) -> tuple[dict, list[ConversionWarning]]:
    validate_pdf_file(path)
    data = path.read_bytes()
    match = _PDF_VERSION.search(data[:1024])
    warnings: list[ConversionWarning] = []
    try:
        reader = PdfReader(str(path), strict=False)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-pdf", "This file could not be parsed as a PDF."
        ) from error

    header_version = match.group(1).decode("ascii") if match else "unknown"
    result = {
        "fileHeaderVersion": header_version,
        "pdfHeader": str(getattr(reader, "pdf_header", "") or ""),
        "encrypted": bool(reader.is_encrypted),
        "pages": 0,
        "pageSizes": [],
        "metadata": {},
        "xrefEntries": 0,
        "fonts": [],
        "images": [],
        "annotations": 0,
        "formFields": 0,
        "attachments": 0,
        "outlines": 0,
        "hasJavaScript": False,
        "linearized": data.startswith(b"%PDF-") and b"/Linearized" in data[:2048],
    }

    try:
        xref = reader.xref
        if isinstance(xref, dict):
            result["xrefEntries"] = sum(
                len(value) if isinstance(value, dict) else 1
                for value in xref.values()
            )
        else:
            result["xrefEntries"] = len(xref)  # type: ignore[arg-type]
    except Exception:  # noqa: BLE001
        result["xrefEntries"] = 0

    encryption = reader.trailer.get("/Encrypt") if reader.trailer else None
    if encryption is not None:
        encryption = _get_object(encryption)
        std = _get_object(encryption.get("/CF")) or {}
        std = _get_object(std.get("/StdCF")) if std else {}
        result["encryption"] = {
            "filter": str(encryption.get("/Filter") or ""),
            "version": int(encryption.get("/V") or 0),
            "revision": int(encryption.get("/R") or 0),
            "keyLength": int(encryption.get("/Length") or 0),
            "streamMethod": str(std.get("/CFM") or "") if std else "",
        }
        warnings.append(
            ConversionWarning(
                "encrypted-pdf",
                "The PDF is encrypted. Structural page/font/image inspection requires unlocking it first.",
            )
        )
        return result, warnings

    try:
        pages = reader.pages
        result["pages"] = len(pages)
        if result["pages"] > _MAX_INSPECT_PAGES:
            raise ConversionError(
                "page-limit",
                f"PDF Inspector supports at most {_MAX_INSPECT_PAGES} pages.",
            )
        for page in pages:
            result["pageSizes"].append(
                {
                    "width": round(float(page.mediabox.width), 2),
                    "height": round(float(page.mediabox.height), 2),
                    "rotation": int(page.rotation or 0),
                }
            )
            result["annotations"] += len(page.get("/Annots") or [])
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-pdf", "The PDF page tree could not be inspected."
        ) from error

    metadata = reader.metadata or {}
    truncated_metadata = 0
    for key, value in metadata.items():
        if str(key) in _METADATA_KEYS and value is not None:
            text = str(value)
            if len(text) > _MAX_METADATA_VALUE_LENGTH:
                text = f"{text[:_MAX_METADATA_VALUE_LENGTH]}…"
                truncated_metadata += 1
            result["metadata"][str(key)] = text

    try:
        result["fonts"] = _collect_fonts(reader)
        if len(result["fonts"]) >= _MAX_FONTS:
            warnings.append(
                ConversionWarning(
                    "fonts-truncated",
                    f"Font inspection was capped at {_MAX_FONTS} entries.",
                )
            )
    except Exception:  # noqa: BLE001
        warnings.append(
            ConversionWarning("fonts-unavailable", "Font resources could not be fully inspected.")
        )
    try:
        result["images"] = _collect_images(reader)
        if len(result["images"]) >= _MAX_IMAGES:
            warnings.append(
                ConversionWarning(
                    "images-truncated",
                    f"Image inspection was capped at {_MAX_IMAGES} entries.",
                )
            )
    except Exception:  # noqa: BLE001
        warnings.append(
            ConversionWarning("images-unavailable", "Image resources could not be fully inspected.")
        )
    if truncated_metadata:
        warnings.append(
            ConversionWarning(
                "metadata-truncated",
                f"{truncated_metadata} metadata value(s) were truncated for safe output.",
            )
        )
    try:
        result["formFields"] = len(reader.get_fields() or {})
    except Exception:  # noqa: BLE001
        result["formFields"] = 0
    try:
        result["attachments"] = len(reader.attachments or {})
    except Exception:  # noqa: BLE001
        result["attachments"] = 0
    try:
        result["outlines"] = _count_outline(reader)
    except Exception:  # noqa: BLE001
        result["outlines"] = 0
    try:
        result["hasJavaScript"] = _has_javascript(reader.trailer.get("/Root"))
    except Exception:  # noqa: BLE001
        result["hasJavaScript"] = False

    if result["hasJavaScript"]:
        warnings.append(
            ConversionWarning(
                "javascript-present",
                "The PDF declares JavaScript actions. APOS detected them but never executes PDF JavaScript.",
            )
        )
    if result["attachments"]:
        warnings.append(
            ConversionWarning(
                "attachments-present",
                f"{result['attachments']} embedded attachment(s) are present; their contents were not extracted.",
            )
        )
    return result, warnings
