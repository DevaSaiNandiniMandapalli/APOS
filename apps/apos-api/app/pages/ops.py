"""Bounded local page operations for the optional APOS API.

The browser UI performs these operations with pdf-lib. These endpoints provide a
local-service parity surface for API clients and automated tests. They use pypdf
only, keep jobs in the existing in-memory store, and never call an external
service.
"""

from __future__ import annotations

from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.errors import FileNotDecryptedError, PdfReadError

from app.conversion.config import MAX_PDF_PAGES
from app.conversion.errors import ConversionError, ConversionResult

MAX_PAGE_OPS_OUTPUT = 500
MAX_DUPLICATE_COPIES = 20
MAX_BLANK_PAGES = 50

PAGE_SIZES = {
    "A4": (595.28, 841.89),
    "A3": (841.89, 1190.55),
    "LETTER": (612.0, 792.0),
    "LEGAL": (612.0, 1008.0),
}


def _read_pdf(path: Path) -> PdfReader:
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
            "This PDF is password-protected. Unlock it before changing pages.",
        )
    return reader


def _page_count(reader: PdfReader) -> int:
    try:
        count = len(reader.pages)
    except (FileNotDecryptedError, PdfReadError, ValueError, KeyError) as error:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is encrypted. Unlock it before changing pages.",
        ) from error
    if count == 0:
        raise ConversionError("no-pages", "This PDF has no readable pages.")
    if count > MAX_PDF_PAGES:
        raise ConversionError(
            "page-limit",
            f"This PDF has {count} pages. The local limit is {MAX_PDF_PAGES}.",
        )
    return count


def _page_numbers(raw: object, page_count: int, label: str) -> list[int]:
    if not isinstance(raw, list) or not raw:
        raise ConversionError("no-pages", f"Select at least one page to {label}.")
    result: list[int] = []
    for value in raw:
        if isinstance(value, bool) or not isinstance(value, int):
            raise ConversionError("invalid-page-range", "Page numbers must be integers.")
        if value < 1 or value > page_count:
            raise ConversionError(
                "invalid-page-range",
                f"Page {value} is outside this PDF.",
            )
        if value in result:
            raise ConversionError(
                "invalid-page-range",
                "Each page can be selected only once.",
            )
        result.append(value)
    return sorted(result)


def _assert_output_count(count: int) -> None:
    if count < 1:
        raise ConversionError("no-pages", "Keep at least one page.")
    if count > MAX_PAGE_OPS_OUTPUT:
        raise ConversionError(
            "page-limit",
            f"This operation would produce {count} pages. The limit is {MAX_PAGE_OPS_OUTPUT}.",
        )


def _validate_output(path: Path, expected_pages: int) -> None:
    try:
        reader = PdfReader(str(path), strict=False)
        actual = len(reader.pages)
    except (PdfReadError, ValueError, OSError, KeyError) as error:
        raise ConversionError(
            "output-invalid",
            "The generated PDF could not be reopened.",
        ) from error
    if actual != expected_pages:
        raise ConversionError(
            "output-invalid",
            "The generated PDF did not contain the expected number of pages.",
        )


def _copy_metadata(reader: PdfReader, writer: PdfWriter) -> None:
    try:
        if reader.metadata:
            writer.add_metadata(reader.metadata)
    except (ValueError, KeyError):
        # A malformed metadata dictionary must not block page operations.
        pass


def _write(writer: PdfWriter, output_path: Path) -> None:
    try:
        with output_path.open("wb") as handle:
            writer.write(handle)
    except (OSError, ValueError, PdfReadError) as error:
        raise ConversionError(
            "output-failed",
            "The processed PDF could not be written.",
        ) from error


def delete_pages(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    reader = _read_pdf(input_path)
    page_count = _page_count(reader)
    pages = _page_numbers(options.get("pages"), page_count, "delete")
    if len(pages) >= page_count:
        raise ConversionError(
            "no-pages",
            "Keep at least one page. Deleting every page is not allowed.",
        )
    selected = set(pages)
    remaining = [index for index in range(page_count) if index + 1 not in selected]
    _assert_output_count(len(remaining))

    writer = PdfWriter()
    _copy_metadata(reader, writer)
    for index in remaining:
        writer.add_page(reader.pages[index])
    _write(writer, output_path)
    _validate_output(output_path, len(remaining))
    return ConversionResult(
        summary={
            "operation": "delete-pages",
            "pageCountBefore": page_count,
            "pageCountAfter": len(remaining),
            "selectedPages": pages,
            "engine": "pypdf",
        }
    )


def _placement(placement: object, page_count: int) -> tuple[str, int | None]:
    if not isinstance(placement, dict):
        raise ConversionError("invalid-options", "Choose a duplication placement.")
    mode = placement.get("mode")
    if mode in {"after-each", "at-end"}:
        return mode, None
    if mode not in {"before", "after"}:
        raise ConversionError("invalid-options", "Choose a supported duplication placement.")
    page_index = placement.get("pageIndex")
    if isinstance(page_index, bool) or not isinstance(page_index, int):
        raise ConversionError("invalid-page-range", "Choose a valid reference page.")
    if page_index < 0 or page_index >= page_count:
        raise ConversionError("invalid-page-range", "The reference page is outside this PDF.")
    return mode, page_index


def _duplicate_order(
    page_count: int,
    pages: list[int],
    copies: int,
    placement: object,
) -> list[int]:
    if isinstance(copies, bool) or not isinstance(copies, int) or copies < 1 or copies > MAX_DUPLICATE_COPIES:
        raise ConversionError(
            "invalid-options",
            f"Choose between 1 and {MAX_DUPLICATE_COPIES} copies per selected page.",
        )
    mode, target = _placement(placement, page_count)
    selected = [page - 1 for page in pages]
    selected_set = set(selected)
    order: list[int] = []

    if mode == "after-each":
        for page in range(page_count):
            order.append(page)
            if page in selected_set:
                order.extend([page] * copies)
    elif mode == "at-end":
        order.extend(range(page_count))
        for _ in range(copies):
            order.extend(selected)
    else:
        assert target is not None
        for page in range(page_count):
            if mode == "before" and page == target:
                for _ in range(copies):
                    order.extend(selected)
            order.append(page)
            if mode == "after" and page == target:
                for _ in range(copies):
                    order.extend(selected)

    _assert_output_count(len(order))
    return order


def duplicate_pages(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    reader = _read_pdf(input_path)
    page_count = _page_count(reader)
    pages = _page_numbers(options.get("pages"), page_count, "duplicate")
    order = _duplicate_order(page_count, pages, options.get("copies"), options.get("placement"))
    writer = PdfWriter()
    _copy_metadata(reader, writer)
    for index in order:
        writer.add_page(reader.pages[index])
    _write(writer, output_path)
    _validate_output(output_path, len(order))
    return ConversionResult(
        summary={
            "operation": "duplicate-pages",
            "pageCountBefore": page_count,
            "pageCountAfter": len(order),
            "selectedPages": pages,
            "copies": options.get("copies"),
            "placement": options.get("placement"),
            "engine": "pypdf",
        }
    )


def _blank_size(size: object, orientation: object) -> tuple[float, float]:
    if not isinstance(size, str) or size.upper() not in PAGE_SIZES:
        raise ConversionError("invalid-options", "Choose A4, A3, Letter or Legal.")
    if orientation not in {"portrait", "landscape"}:
        raise ConversionError("invalid-options", "Choose portrait or landscape.")
    width, height = PAGE_SIZES[size.upper()]
    return (height, width) if orientation == "landscape" else (width, height)


def _insertion_index(position: object, page_count: int) -> int:
    if not isinstance(position, dict):
        raise ConversionError("invalid-options", "Choose an insertion position.")
    mode = position.get("mode")
    if mode == "start":
        return 0
    if mode == "end":
        return page_count
    if mode not in {"before", "after"}:
        raise ConversionError("invalid-options", "Choose start, end, before or after.")
    page_index = position.get("pageIndex")
    if isinstance(page_index, bool) or not isinstance(page_index, int):
        raise ConversionError("invalid-page-range", "Choose a valid reference page.")
    if page_index < 0 or page_index >= page_count:
        raise ConversionError("invalid-page-range", "The reference page is outside this PDF.")
    return page_index if mode == "before" else page_index + 1


def add_blank_pages(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    reader = _read_pdf(input_path)
    page_count = _page_count(reader)
    count = options.get("count")
    if isinstance(count, bool) or not isinstance(count, int) or count < 1 or count > MAX_BLANK_PAGES:
        raise ConversionError(
            "invalid-options",
            f"Choose between 1 and {MAX_BLANK_PAGES} blank pages.",
        )
    width, height = _blank_size(options.get("size"), options.get("orientation"))
    insert_at = _insertion_index(options.get("position"), page_count)
    _assert_output_count(page_count + count)

    writer = PdfWriter()
    _copy_metadata(reader, writer)
    for index in range(page_count):
        if index == insert_at:
            for _ in range(count):
                writer.add_blank_page(width=width, height=height)
        writer.add_page(reader.pages[index])
    if insert_at == page_count:
        for _ in range(count):
            writer.add_blank_page(width=width, height=height)

    _write(writer, output_path)
    _validate_output(output_path, page_count + count)
    return ConversionResult(
        summary={
            "operation": "add-blank-pages",
            "pageCountBefore": page_count,
            "pageCountAfter": page_count + count,
            "blankPages": count,
            "insertIndex": insert_at,
            "size": options.get("size"),
            "orientation": options.get("orientation"),
            "engine": "pypdf",
        }
    )


def compress_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    """Structural compression for the optional local API.

    The browser tool also re-encodes safe JPEG images. This API fallback is
    deliberately structural-only: it compresses content streams and removes
    duplicate/unreferenced objects without rasterizing or recompressing images.
    """

    mode = options.get("mode", "balanced")
    if mode not in {"low", "balanced", "high"}:
        raise ConversionError("invalid-options", "Choose a valid compression mode.")
    reader = _read_pdf(input_path)
    page_count = _page_count(reader)
    writer = PdfWriter()
    writer.clone_document_from_reader(reader)
    for page in writer.pages:
        page.compress_content_streams()
    writer.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    _write(writer, output_path)
    _validate_output(output_path, page_count)
    original_bytes = input_path.stat().st_size
    output_bytes = output_path.stat().st_size
    bytes_saved = original_bytes - output_bytes
    percent = round((bytes_saved / original_bytes) * 100, 2) if original_bytes else 0
    return ConversionResult(
        summary={
            "operation": "compress-pdf",
            "mode": mode,
            "engine": "pypdf structural compression",
            "imageOptimization": False,
            "pageCount": page_count,
            "originalBytes": original_bytes,
            "outputBytes": output_bytes,
            "bytesSaved": bytes_saved,
            "percentReduction": percent,
            "outputLarger": output_bytes > original_bytes,
            "noReduction": output_bytes >= original_bytes,
        }
    )
