"""File signature and filename validation for conversion uploads.

The browser-supplied MIME type is never trusted. PDFs must carry a PDF header;
modern Office/OpenDocument files must be valid ZIP containers with an OOXML or
OpenDocument content manifest; legacy Office files must carry the OLE2 header.
"""

from __future__ import annotations

import re
import zipfile
from pathlib import Path

from .errors import ConversionError

_PDF_HEADER = re.compile(rb"%PDF-\d\.\d")
_OLE_HEADER = bytes.fromhex("D0CF11E0A1B11AE1")
_DANGEROUS_FILENAME = re.compile(r"[<>:\"/\\|?*\x00-\x1f]")
_WINDOWS_RESERVED = {
    "con",
    "prn",
    "aux",
    "nul",
    *(f"com{i}" for i in range(1, 10)),
    *(f"lpt{i}" for i in range(1, 10)),
}
_MAX_OFFICE_ENTRIES = 50_000
_MAX_OFFICE_UNCOMPRESSED = 500 * 1024 * 1024
_MAX_OFFICE_ZIP_RATIO = 200


def safe_filename(raw: str | None, fallback: str = "document") -> str:
    """Return a basename with no path components or control characters."""

    name = Path(raw or "").name
    name = _DANGEROUS_FILENAME.sub("-", name).strip(" .")
    if not name:
        return fallback
    stem = Path(name).stem.strip(" .")
    suffix = Path(name).suffix.lower()
    if not stem:
        stem = fallback
    if stem.lower() in _WINDOWS_RESERVED:
        stem = f"{fallback}-{stem}"
    return f"{stem[:100]}{suffix[:12]}"


def safe_output_stem(raw: str | None, fallback: str = "document") -> str:
    name = safe_filename(raw, fallback)
    stem = Path(name).stem.strip(" .")
    if not stem or stem.lower() in _WINDOWS_RESERVED:
        return fallback
    return stem[:100]


def validate_pdf_bytes(data: bytes) -> None:
    if not data:
        raise ConversionError("empty-file", "The uploaded PDF is empty.")
    if not _PDF_HEADER.search(data[:1024]):
        raise ConversionError(
            "invalid-signature",
            "This file does not contain a valid PDF header. Renaming a file to .pdf is not enough.",
        )


def validate_pdf_file(path: Path) -> None:
    with path.open("rb") as handle:
        head = handle.read(1024)
    validate_pdf_bytes(head)


def validate_office_file(path: Path, extension: str) -> None:
    """Validate the container signature for an Office/OpenDocument file."""

    extension = extension.lower()
    if extension not in {
        ".doc",
        ".docx",
        ".xls",
        ".xlsx",
        ".ppt",
        ".pptx",
        ".odt",
        ".ods",
        ".odp",
    }:
        raise ConversionError(
            "unsupported-format",
            f"{extension or 'This file type'} is not supported for Office to PDF.",
        )

    if extension in {".doc", ".xls", ".ppt"}:
        with path.open("rb") as handle:
            if handle.read(8) != _OLE_HEADER:
                raise ConversionError(
                    "invalid-signature",
                    "This legacy Office file does not have a valid OLE2 signature.",
                )
        return

    if not zipfile.is_zipfile(path):
        raise ConversionError(
            "invalid-signature",
            "This Office file is not a valid ZIP-based document.",
        )
    try:
        with zipfile.ZipFile(path) as archive:
            infos = archive.infolist()
            if len(infos) > _MAX_OFFICE_ENTRIES:
                raise ConversionError(
                    "archive-too-complex",
                    "This Office file contains too many package entries.",
                )
            total_uncompressed = sum(info.file_size for info in infos)
            if total_uncompressed > _MAX_OFFICE_UNCOMPRESSED:
                raise ConversionError(
                    "archive-too-large",
                    "This Office file expands beyond the safe package limit.",
                )
            if path.stat().st_size and total_uncompressed > max(
                16 * 1024 * 1024,
                path.stat().st_size * _MAX_OFFICE_ZIP_RATIO,
            ):
                raise ConversionError(
                    "archive-too-compressed",
                    "This Office file has an unsafe compression ratio and was rejected.",
                )
            names = set(archive.namelist())
            if "[Content_Types].xml" not in names:
                raise ConversionError(
                    "invalid-signature",
                    "The Office file is missing its content manifest.",
                )
            required_prefix = {
                ".docx": "word/",
                ".xlsx": "xl/",
                ".pptx": "ppt/",
                ".odt": "content.xml",
                ".ods": "content.xml",
                ".odp": "content.xml",
            }[extension]
            if required_prefix.endswith("/"):
                if not any(name.startswith(required_prefix) for name in names):
                    raise ConversionError(
                        "invalid-signature",
                        f"The file content does not match its {extension} extension.",
                    )
            elif required_prefix not in names:
                raise ConversionError(
                    "invalid-signature",
                    f"The file content does not match its {extension} extension.",
                )
    except zipfile.BadZipFile as error:
        raise ConversionError(
            "invalid-signature", "The Office file could not be opened as a ZIP archive."
        ) from error
