"""PDF security, repair, optimization and form-flattening operations.

All processing is in-process; no shell commands, external conversion APIs or
document-content logging. Password values are passed as function arguments and
never written to logs, URLs or persisted state.
"""

from __future__ import annotations

import re
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.constants import UserAccessPermissions as Perm
from pypdf.errors import FileNotDecryptedError, PdfReadError
from pypdf.generic import ArrayObject, NameObject

from app.conversion.errors import ConversionError, ConversionResult, ConversionWarning

# Reserved bits that PDF encryption dictionaries expect to remain set.
_RESERVED_PERMISSIONS = (
    Perm.R7
    | Perm.R8
    | Perm.R13
    | Perm.R14
    | Perm.R15
    | Perm.R16
    | Perm.R17
    | Perm.R18
    | Perm.R19
    | Perm.R20
    | Perm.R21
    | Perm.R22
    | Perm.R23
    | Perm.R24
    | Perm.R25
    | Perm.R26
    | Perm.R27
    | Perm.R28
    | Perm.R29
    | Perm.R30
    | Perm.R31
    | Perm.R32
)


def _open_reader(path: Path, *, password: str | None = None) -> PdfReader:
    try:
        reader = PdfReader(str(path), strict=False)
    except (PdfReadError, ValueError, OSError, KeyError) as error:
        raise ConversionError(
            "invalid-pdf",
            "This file could not be opened as a PDF.",
        ) from error
    if password is not None and reader.is_encrypted:
        result = reader.decrypt(password)
        if result == 0:
            raise ConversionError(
                "incorrect-password",
                "The password is incorrect. APOS cannot decrypt this document.",
            )
    return reader


def _assert_page_count(reader: PdfReader) -> int:
    try:
        count = len(reader.pages)
    except (FileNotDecryptedError, PdfReadError, ValueError, KeyError) as error:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is encrypted. Enter its password before processing it.",
        ) from error
    if count == 0:
        raise ConversionError("no-pages", "This PDF has no readable pages.")
    return count


def _permissions(options: dict) -> tuple[Perm, dict[str, bool]]:
    flags = int(_RESERVED_PERMISSIONS)
    allowed = {
        "print": bool(options.get("allow_print", True)),
        "copy": bool(options.get("allow_copy", True)),
        "modify": bool(options.get("allow_modify", True)),
        "annotations": bool(options.get("allow_annotations", True)),
        "forms": bool(options.get("allow_forms", True)),
    }
    if allowed["print"]:
        flags |= int(Perm.PRINT | Perm.PRINT_TO_REPRESENTATION)
    if allowed["copy"]:
        flags |= int(Perm.EXTRACT | Perm.EXTRACT_TEXT_AND_GRAPHICS)
    if allowed["modify"]:
        flags |= int(Perm.MODIFY | Perm.ASSEMBLE_DOC)
    if allowed["annotations"]:
        flags |= int(Perm.ADD_OR_MODIFY)
    if allowed["forms"]:
        flags |= int(Perm.FILL_FORM_FIELDS)
    return Perm(flags), allowed


def protect_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    user_password = str(options.get("user_password") or "")
    owner_password = str(options.get("owner_password") or "")
    if not user_password:
        raise ConversionError(
            "invalid-options",
            "Enter a user/open password for the protected PDF.",
        )
    if len(user_password) > 128 or len(owner_password) > 128:
        raise ConversionError(
            "invalid-options",
            "Passwords must be at most 128 characters.",
        )

    reader = _open_reader(input_path)
    if reader.is_encrypted:
        raise ConversionError(
            "already-encrypted",
            "This PDF is already encrypted. Unlock it before applying new protection.",
        )
    page_count = _assert_page_count(reader)

    permissions, allowed = _permissions(options)
    writer = PdfWriter(clone_from=reader)
    try:
        writer.encrypt(
            user_password=user_password,
            owner_password=owner_password or user_password,
            algorithm="AES-256",
            permissions_flag=permissions,
        )
    except Exception as error:  # noqa: BLE001 - do not expose password material
        raise ConversionError(
            "encryption-failed",
            "The PDF could not be encrypted with AES-256.",
        ) from error

    try:
        with output_path.open("wb") as handle:
            writer.write(handle)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-failed",
            "The protected PDF could not be written.",
            status_code=500,
        ) from error

    # Validate the actual output: it must be encrypted, reject a blank password,
    # accept the user password and accept the owner password.
    try:
        check = PdfReader(str(output_path), strict=False)
        if not check.is_encrypted:
            raise ValueError("not encrypted")
        if check.decrypt("") != 0:
            raise ValueError("empty password accepted")
        try:
            # Accessing a page must fail until a password is supplied.
            check.pages[0]
            raise ValueError("encrypted pages readable without a password")
        except FileNotDecryptedError:
            pass
        user_reader = PdfReader(str(output_path), strict=False)
        if user_reader.decrypt(user_password) == 0:
            raise ValueError("user password rejected")
        _assert_page_count(user_reader)
        owner_reader = PdfReader(str(output_path), strict=False)
        if owner_reader.decrypt(owner_password or user_password) == 0:
            raise ValueError("owner password rejected")
        _assert_page_count(owner_reader)
        encryption = check.trailer.get("/Encrypt")
        encryption = encryption.get_object() if encryption is not None else {}
        if str(encryption.get("/Filter")) != "/Standard":
            raise ValueError("non-standard encryption")
        if int(encryption.get("/V", 0)) != 5 or int(encryption.get("/R", 0)) != 6:
            raise ValueError("not AES-256 revision 6")
        std_cf = encryption.get("/CF", {}).get("/StdCF", {})
        if std_cf and str(std_cf.get("/CFM")) != "/AESV3":
            raise ValueError("not AESV3")
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The protected PDF failed validation and was discarded.",
            status_code=500,
        ) from error

    warnings = [
        ConversionWarning(
            "permission-limits",
            "PDF permission flags are advisory. Some PDF viewers and tools may allow printing, copying or modification despite the restrictions.",
        )
    ]
    return ConversionResult(
        summary={
            "encryption": "AES-256 (AESV3, R6)",
            "keyLength": 256,
            "userPasswordRequired": True,
            "ownerPasswordSet": bool(owner_password),
            "permissions": allowed,
            "pages": page_count,
            "outputBytes": output_path.stat().st_size,
        },
        warnings=warnings,
    )


def unlock_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    password = str(options.get("password") or "")
    if not password:
        raise ConversionError(
            "invalid-options",
            "Enter the password for this PDF.",
        )
    reader = PdfReader(str(input_path), strict=False)
    if not reader.is_encrypted:
        raise ConversionError(
            "not-encrypted",
            "This PDF is not encrypted, so there is nothing to unlock.",
        )
    password_type = reader.decrypt(password)
    if password_type == 0:
        raise ConversionError(
            "incorrect-password",
            "The password is incorrect. APOS cannot unlock this document.",
        )
    page_count = _assert_page_count(reader)
    writer = PdfWriter(clone_from=reader)
    try:
        with output_path.open("wb") as handle:
            writer.write(handle)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-failed",
            "The decrypted PDF could not be written.",
            status_code=500,
        ) from error

    try:
        check = PdfReader(str(output_path), strict=False)
        if check.is_encrypted:
            raise ValueError("output remains encrypted")
        if len(check.pages) != page_count:
            raise ValueError("page count changed")
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The decrypted PDF failed validation and was discarded.",
            status_code=500,
        ) from error

    return ConversionResult(
        summary={
            "encryptionRemoved": True,
            "passwordType": "owner" if password_type == 2 else "user",
            "pages": page_count,
            "outputBytes": output_path.stat().st_size,
        },
        warnings=[],
    )


def _structure_warnings(data: bytes) -> list[ConversionWarning]:
    warnings: list[ConversionWarning] = []
    if b"%%EOF" not in data[-4096:]:
        warnings.append(
            ConversionWarning(
                "missing-eof",
                "The PDF EOF marker was missing or outside the expected location.",
            )
        )
    matches = re.findall(rb"startxref\s+(\d+)", data)
    if not matches:
        warnings.append(
            ConversionWarning(
                "missing-startxref",
                "No startxref pointer was found; the cross-reference table may be damaged.",
            )
        )
    else:
        offset = int(matches[-1])
        if offset < 0 or offset >= len(data):
            warnings.append(
                ConversionWarning(
                    "invalid-startxref",
                    "The startxref pointer is outside the file; cross-reference recovery was attempted.",
                )
            )
    if b"/Root" not in data:
        warnings.append(
            ConversionWarning(
                "missing-root",
                "The catalog /Root entry was not found in the raw file.",
            )
        )
    return warnings


def repair_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    data = input_path.read_bytes()
    warnings = _structure_warnings(data)
    try:
        reader = PdfReader(str(input_path), strict=False)
        if reader.is_encrypted:
            raise ConversionError(
                "encrypted-pdf",
                "This PDF is encrypted. Unlock it before repairing it.",
            )
        before = len(reader.pages)
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "unrecoverable-pdf",
            "This PDF could not be parsed. The damaged structure is not recoverable by this engine.",
        ) from error
    if before == 0:
        raise ConversionError(
            "unrecoverable-pdf",
            "This PDF has no recoverable pages.",
        )

    try:
        writer = PdfWriter(clone_from=reader)
        with output_path.open("wb") as handle:
            writer.write(handle)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "repair-failed",
            "The PDF structure could not be rebuilt.",
        ) from error

    try:
        check = PdfReader(str(output_path), strict=False)
        after = len(check.pages)
        if after != before:
            raise ValueError("page count changed")
        if after == 0:
            raise ValueError("no pages")
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The repaired PDF failed validation and was discarded.",
            status_code=500,
        ) from error

    warnings.append(
        ConversionWarning(
            "rebuild-scope",
            "Repair rebuilds the cross-reference/object structure. It does not reconstruct missing page content or damaged embedded images.",
        )
    )
    return ConversionResult(
        summary={
            "sourceStrictParse": False,
            "pagesBefore": before,
            "pagesAfter": after,
            "structureRebuilt": True,
            "errorsDetected": [warning.code for warning in warnings],
            "outputBytes": output_path.stat().st_size,
        },
        warnings=warnings,
    )


def _pdf_structure_stats(reader: PdfReader) -> tuple[int, int]:
    """Count embedded image objects and uncompressed content streams.

    This is an inspection only. It does not decode image data.
    """

    image_ids: set[object] = set()
    uncompressed_streams = 0
    for page in reader.pages:
        resources = page.get("/Resources")
        resources = resources.get_object() if resources is not None else None
        if resources is not None:
            xobjects = resources.get("/XObject")
            xobjects = xobjects.get_object() if xobjects is not None else None
            if xobjects is not None:
                for ref in xobjects.values():
                    obj = ref.get_object() if hasattr(ref, "get_object") else ref
                    if str(obj.get("/Subtype") or "") == "/Image":
                        image_ids.add(getattr(ref, "idnum", id(obj)))
        contents = page.get("/Contents")
        if contents is None:
            continue
        streams = contents if isinstance(contents, list) else [contents]
        for ref in streams:
            stream = ref.get_object() if hasattr(ref, "get_object") else ref
            if "/Filter" not in stream:
                uncompressed_streams += 1
    return len(image_ids), uncompressed_streams


def optimize_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    profile = str(options.get("profile") or "lossless")
    if profile not in {"lossless", "compact"}:
        raise ConversionError(
            "invalid-options",
            "This optimization profile is not enabled. Use lossless or compact.",
        )
    reader = PdfReader(str(input_path), strict=False)
    page_count = _assert_page_count(reader)
    try:
        images_detected, uncompressed_streams = _pdf_structure_stats(reader)
    except Exception:  # noqa: BLE001 - inspection must not block optimization
        images_detected, uncompressed_streams = 0, 0
    before_bytes = input_path.stat().st_size
    before_sizes = [
        (round(float(page.mediabox.width), 2), round(float(page.mediabox.height), 2))
        for page in reader.pages
    ]
    writer = PdfWriter(clone_from=reader)
    try:
        for page in writer.pages:
            page.compress_content_streams()
        if profile == "compact":
            writer.compress_identical_objects(
                remove_duplicates=True,
                remove_unreferenced=True,
            )
        with output_path.open("wb") as handle:
            writer.write(handle)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "optimization-failed",
            "The PDF could not be optimized with the selected lossless profile.",
        ) from error

    try:
        check = PdfReader(str(output_path), strict=False)
        after_pages = len(check.pages)
        after_sizes = [
            (round(float(page.mediabox.width), 2), round(float(page.mediabox.height), 2))
            for page in check.pages
        ]
        if after_pages != page_count or after_sizes != before_sizes:
            raise ValueError("page structure changed")
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The optimized PDF failed page-structure validation and was discarded.",
            status_code=500,
        ) from error

    after_bytes = output_path.stat().st_size
    saved = before_bytes - after_bytes
    percent = round((saved / before_bytes) * 100, 2) if before_bytes else 0.0
    warnings = [
        ConversionWarning(
            "lossless-only",
            "Only lossless optimization is enabled. Image downsampling/JPEG recompression is not applied.",
        )
    ]
    if after_bytes >= before_bytes:
        warnings.append(
            ConversionWarning(
                "no-size-reduction",
                "The optimized file is not smaller than the source. APOS reports the actual result rather than claiming compression.",
            )
        )
    return ConversionResult(
        summary={
            "profile": profile,
            "pages": page_count,
            "originalBytes": before_bytes,
            "outputBytes": after_bytes,
            "bytesSaved": saved,
            "percentReduction": percent,
            "outputLarger": after_bytes > before_bytes,
            "lossy": False,
            "imagesDetected": images_detected,
            "uncompressedContentStreams": uncompressed_streams,
            "objectDeduplication": profile == "compact",
        },
        warnings=warnings,
    )


def _field_value(field) -> str | list[str]:
    field_type = str(field.get("/FT") or "")
    value = field.get("/V")
    if field_type == "/Btn":
        return str(value) if value is not None else "/Off"
    if field_type == "/Ch" and isinstance(value, list):
        return [str(item) for item in value]
    return str(value) if value is not None else ""


def flatten_pdf_forms(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    reader = PdfReader(str(input_path), strict=False)
    page_count = _assert_page_count(reader)
    fields = reader.get_fields() or {}
    if not fields:
        raise ConversionError(
            "no-form-fields",
            "No AcroForm fields were detected. This phase flattens form widgets only; arbitrary annotation flattening and rasterization are not enabled.",
        )
    annotation_counts: dict[str, int] = {}
    for page in reader.pages:
        for annot_ref in page.get("/Annots", []) or []:
            annot = annot_ref.get_object()
            subtype = str(annot.get("/Subtype") or "unknown")
            annotation_counts[subtype] = annotation_counts.get(subtype, 0) + 1

    values: dict[str, str | list[str]] = {}
    warnings: list[ConversionWarning] = []
    unsupported_fields: list[str] = []
    for name, field in fields.items():
        field_type = str(field.get("/FT") or "")
        if field_type not in {"/Tx", "/Btn", "/Ch"}:
            unsupported_fields.append(f"{name} ({field_type or 'unknown'})")
            continue
        values[name] = _field_value(field)
    if unsupported_fields:
        raise ConversionError(
            "unsupported-form-fields",
            "This PDF contains form fields that cannot be flattened reliably by the forms-only engine. No output was generated.",
            warnings=[
                ConversionWarning(
                    "unsupported-form-field",
                    f"Unsupported field(s): {', '.join(unsupported_fields[:8])}.",
                )
            ],
        )

    writer = PdfWriter(clone_from=reader)
    try:
        writer.update_page_form_field_values(
            None,
            values,
            flatten=True,
            auto_regenerate=False,
        )
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "flatten-failed",
            "The form field appearance could not be flattened.",
        ) from error

    # Remove only widget annotations; preserve links/other annotations and report
    # them rather than silently deleting their content.
    remaining = 0
    for page in writer.pages:
        annots = page.get("/Annots")
        if not annots:
            continue
        keep = []
        for annot_ref in annots:
            annot = annot_ref.get_object()
            if str(annot.get("/Subtype") or "") == "/Widget":
                continue
            keep.append(annot_ref)
        remaining += len(keep)
        if keep:
            page[NameObject("/Annots")] = ArrayObject(keep)
        else:
            page.pop("/Annots", None)

    if "/AcroForm" in writer._root_object:
        del writer._root_object["/AcroForm"]
    try:
        with output_path.open("wb") as handle:
            writer.write(handle)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-failed",
            "The flattened PDF could not be written.",
            status_code=500,
        ) from error

    try:
        check = PdfReader(str(output_path), strict=False)
        if len(check.pages) != page_count:
            raise ValueError("page count changed")
        if check.get_fields():
            raise ValueError("form fields remain")
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The flattened PDF failed validation and was discarded.",
            status_code=500,
        ) from error

    if remaining:
        warnings.append(
            ConversionWarning(
                "annotations-preserved",
                f"{remaining} non-form annotation(s) were preserved; annotation flattening is not enabled in this phase.",
            )
        )
    warnings.append(
        ConversionWarning(
            "forms-only",
            "Only AcroForm widget fields were flattened. Rasterization is a separate, lossy mode and is not enabled.",
        )
    )
    return ConversionResult(
        summary={
            "mode": "forms",
            "pages": page_count,
            "fieldsDetected": len(fields),
            "fieldsFlattened": len(values),
            "annotationsRemaining": remaining,
            "annotationTypes": annotation_counts,
            "rasterized": False,
        },
        warnings=warnings,
    )
