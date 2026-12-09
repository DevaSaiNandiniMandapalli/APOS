"""Bounded local AcroForm inspection and filling for the optional APOS API.

The browser UI performs all P1.3 form operations with pdf-lib. These endpoints
provide a local-service parity surface for inspection and filling only. Form
creation and field editing remain browser-only in this phase. No external
service is called and document contents are never logged.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from pypdf import PdfReader, PdfWriter
from pypdf.errors import FileNotDecryptedError, PdfReadError
from pypdf.generic import IndirectObject

from app.conversion.config import MAX_PDF_PAGES
from app.conversion.errors import ConversionError, ConversionResult

MAX_FORM_FIELDS = 500
MAX_FORM_TEXT = 10_000
MAX_NAME_LENGTH = 80

SUPPORTED_KINDS = {"text", "checkbox", "radio", "dropdown"}

# AcroForm field flags from PDF 32000-1 table 221/226.
FF_READ_ONLY = 1
FF_REQUIRED = 2
FF_MULTILINE = 4096
FF_RADIO = 32768
FF_PUSHBUTTON = 65536
FF_COMBO = 131072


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
            "This PDF is password-protected. Unlock it before using its form.",
        )
    try:
        page_count = len(reader.pages)
    except (FileNotDecryptedError, PdfReadError, ValueError, KeyError) as error:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is encrypted. Unlock it before using its form.",
        ) from error
    if page_count == 0:
        raise ConversionError("no-pages", "This PDF has no readable pages.")
    if page_count > MAX_PDF_PAGES:
        raise ConversionError(
            "page-limit",
            f"This PDF has {page_count} pages. The local limit is {MAX_PDF_PAGES}.",
        )
    return reader


def _acroform(reader: PdfReader) -> Any:
    try:
        root = reader.trailer.get("/Root")
        if root is None:
            return None
        return root.get("/AcroForm")
    except (PdfReadError, ValueError, KeyError):
        return None


def _has_xfa(reader: PdfReader) -> bool:
    acroform = _acroform(reader)
    try:
        return bool(acroform and "/XFA" in acroform)
    except (TypeError, KeyError):
        return False


def _raw_fields(reader: PdfReader) -> dict[str, Any]:
    try:
        fields = reader.get_fields() or {}
    except (PdfReadError, ValueError, KeyError, TypeError) as error:
        raise ConversionError(
            "invalid-pdf",
            "The PDF form fields could not be read safely.",
        ) from error
    if len(fields) > MAX_FORM_FIELDS:
        raise ConversionError(
            "too-many-fields",
            f"This PDF has {len(fields)} form fields. The local limit is {MAX_FORM_FIELDS}.",
        )
    return fields


def _field_dict(field: Any) -> Any:
    reference = getattr(field, "indirect_reference", None)
    if reference is not None:
        return reference.get_object()
    return field


def _widgets(raw: Any) -> list[Any]:
    kids = raw.get("/Kids")
    if not kids:
        return [raw]
    widgets = []
    for kid in kids:
        try:
            obj = kid.get_object()
        except (AttributeError, PdfReadError):
            continue
        if str(obj.get("/Subtype") or "") == "/Widget":
            widgets.append(obj)
    return widgets or [raw]


def _page_map(reader: PdfReader) -> tuple[dict[tuple[int, int], int], dict[int, int]]:
    by_ref: dict[tuple[int, int], int] = {}
    by_object: dict[int, int] = {}
    for index, page in enumerate(reader.pages):
        annots = page.get("/Annots")
        if not annots:
            continue
        for annot_ref in annots:
            try:
                annot = annot_ref.get_object()
            except (AttributeError, PdfReadError, ValueError, KeyError):
                continue
            if annot is None:
                continue
            if str(annot.get("/Subtype") or "") != "/Widget":
                continue
            by_object[id(annot)] = index + 1
            if isinstance(annot_ref, IndirectObject):
                by_ref[(annot_ref.idnum, annot_ref.generation)] = index + 1
    return by_ref, by_object


def _page_numbers(
    raw: Any,
    by_ref: dict[tuple[int, int], int],
    by_object: dict[int, int],
) -> list[int]:
    pages = set()
    for widget in _widgets(raw):
        page = by_object.get(id(widget))
        if page is not None:
            pages.add(page)
    return sorted(pages)


def _field_flags(raw: Any) -> int:
    value = raw.get("/Ff")
    try:
        return int(value) if value is not None else 0
    except (TypeError, ValueError):
        return 0


def _options(raw: Any) -> list[str]:
    value = raw.get("/Opt")
    if not value:
        return []
    result = []
    for item in value:
        try:
            obj = item.get_object()
        except AttributeError:
            obj = item
        if isinstance(obj, (list, tuple)) and len(obj) >= 2:
            result.append(str(obj[1]))
        else:
            result.append(str(obj))
    return result


def _radio_value(raw: Any, options: list[str]) -> str:
    value = raw.get("/V")
    if value is None:
        return ""
    text = str(value).lstrip("/")
    if text.isdigit():
        index = int(text)
        if 0 <= index < len(options):
            return options[index]
    return text


def _checkbox_value(raw: Any) -> bool:
    value = raw.get("/V")
    if value is None:
        return False
    return str(value) != "/Off"


def _on_state(raw: Any) -> str:
    for widget in _widgets(raw):
        appearance = widget.get("/AP")
        if not appearance:
            continue
        normal = appearance.get("/N")
        if not normal:
            continue
        try:
            keys = [str(key) for key in normal.keys()]
        except AttributeError:
            continue
        for key in keys:
            if key != "/Off":
                return key
    return "/Yes"


def _kind_and_support(raw: Any) -> tuple[str, bool, str | None]:
    field_type = str(raw.get("/FT") or "")
    flags = _field_flags(raw)
    if field_type == "/Tx":
        return "text", True, None
    if field_type == "/Btn":
        if flags & FF_PUSHBUTTON:
            return "button", False, "Button fields are preserved but cannot be filled by this API."
        if flags & FF_RADIO:
            return "radio", True, None
        return "checkbox", True, None
    if field_type == "/Ch":
        if flags & FF_COMBO:
            return "dropdown", True, None
        return "option-list", False, "List-box fields are preserved but cannot be filled by this API."
    return "unknown", False, "This field type is not supported by the current form engine."


def _describe_fields(reader: PdfReader) -> list[dict]:
    raw_fields = _raw_fields(reader)
    by_ref, by_object = _page_map(reader)
    result = []
    for name, field in raw_fields.items():
        raw = _field_dict(field)
        kind, supported, reason = _kind_and_support(raw)
        flags = _field_flags(raw)
        options = _options(raw)
        if kind == "radio":
            value = _radio_value(raw, options)
        elif kind == "checkbox":
            value = _checkbox_value(raw)
        elif kind == "dropdown":
            selected = raw.get("/V")
            value = str(selected) if selected is not None else ""
        elif kind == "option-list":
            selected = raw.get("/V")
            value = [str(selected)] if selected is not None else []
        else:
            selected = raw.get("/V")
            value = str(selected) if selected is not None else ""
        max_length = raw.get("/MaxLen")
        try:
            max_length_value = int(max_length) if max_length is not None else None
        except (TypeError, ValueError):
            max_length_value = None
        result.append(
            {
                "name": str(name),
                "kind": kind,
                "value": value,
                "options": options,
                "required": bool(flags & FF_REQUIRED),
                "readOnly": bool(flags & FF_READ_ONLY),
                "pageNumbers": _page_numbers(raw, by_ref, by_object),
                "maxLength": max_length_value,
                "multiline": bool(flags & FF_MULTILINE),
                "supported": supported,
                "unsupportedReason": reason,
            }
        )
    return result


def inspect_form(input_path: Path) -> dict:
    reader = _read_pdf(input_path)
    has_xfa = _has_xfa(reader)
    fields = _describe_fields(reader)
    return {
        "mode": "local-service",
        "pageCount": len(reader.pages),
        "hasForm": bool(fields),
        "hasXFA": has_xfa,
        "supportedCount": sum(1 for field in fields if field["supported"]),
        "unsupportedCount": sum(1 for field in fields if not field["supported"]),
        "fields": fields,
        "notes": [
            "Inspection reads AcroForm dictionaries only; XFA is not evaluated.",
            "The browser APOS tools perform the same inspection locally without an upload.",
        ],
    }


def _value_is_empty(field: dict, value: Any) -> bool:
    if field["kind"] == "checkbox":
        return value is not True
    if field["kind"] in {"radio", "dropdown"}:
        return not str(value or "").strip()
    return not str(value or "").strip()


def _validate_value(field: dict, value: Any) -> None:
    name = field["name"]
    kind = field["kind"]
    if kind == "text":
        if not isinstance(value, str):
            raise ConversionError("invalid-options", f'Field "{name}" must be text.')
        if len(value) > MAX_FORM_TEXT:
            raise ConversionError(
                "invalid-options",
                f'Field "{name}" is longer than {MAX_FORM_TEXT} characters.',
            )
        maximum = field.get("maxLength")
        if maximum is not None and len(value) > maximum:
            raise ConversionError(
                "invalid-options",
                f'Field "{name}" accepts at most {maximum} characters.',
            )
    elif kind == "checkbox":
        if not isinstance(value, bool):
            raise ConversionError(
                "invalid-options",
                f'Field "{name}" must be checked or unchecked.',
            )
    elif kind in {"radio", "dropdown"}:
        if not isinstance(value, str):
            raise ConversionError(
                "invalid-options",
                f'Field "{name}" must be a single option.',
            )
        if value and field["options"] and value not in field["options"]:
            raise ConversionError(
                "invalid-options",
                f'Field "{name}" does not contain the option "{value}".',
            )


def fill_form(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    values = options.get("values")
    if not isinstance(values, dict):
        raise ConversionError("invalid-options", "Form values must be a JSON object.")
    if len(values) > MAX_FORM_FIELDS:
        raise ConversionError("invalid-options", "Too many form values were provided.")

    reader = _read_pdf(input_path)
    if _has_xfa(reader):
        raise ConversionError(
            "unsupported-xfa",
            "This PDF uses XFA forms. XFA filling is not supported by this API or the browser tool.",
        )
    fields = _describe_fields(reader)
    if not fields:
        raise ConversionError("no-form-fields", "This PDF has no AcroForm fields.")
    by_name = {field["name"]: field for field in fields}
    raw_fields = _raw_fields(reader)

    for name, value in values.items():
        field = by_name.get(str(name))
        if field is None:
            raise ConversionError("invalid-options", f'The field "{name}" does not exist.')
        if not field["supported"]:
            raise ConversionError(
                "unsupported-form-field",
                f'The field "{name}" is unsupported and was preserved. It cannot be filled here.',
            )
        _validate_value(field, value)

    for field in fields:
        if field["supported"] and field["required"]:
            current = values[field["name"]] if field["name"] in values else field["value"]
            if _value_is_empty(field, current):
                raise ConversionError(
                    "invalid-options",
                    f'Required field "{field["name"]}" is empty.',
                )

    pypdf_values: dict[str, Any] = {}
    for name, value in values.items():
        field = by_name[str(name)]
        if field["kind"] == "checkbox":
            raw = _field_dict(raw_fields[str(name)])
            pypdf_values[str(name)] = _on_state(raw) if value else "/Off"
        else:
            pypdf_values[str(name)] = value

    writer = PdfWriter(clone_from=reader)
    try:
        writer.update_page_form_field_values(
            None,
            pypdf_values,
            auto_regenerate=True,
            flatten=False,
        )
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "fill-failed",
            "The form values could not be written safely.",
        ) from error

    try:
        with output_path.open("wb") as handle:
            writer.write(handle)
    except (OSError, ValueError, PdfReadError) as error:
        raise ConversionError(
            "output-failed",
            "The filled PDF could not be written.",
            status_code=500,
        ) from error

    try:
        check = PdfReader(str(output_path), strict=False)
        if len(check.pages) != len(reader.pages):
            raise ValueError("page count changed")
        verified_fields = _describe_fields(check)
        verified_by_name = {field["name"]: field for field in verified_fields}
        for name, value in values.items():
            field = verified_by_name.get(str(name))
            if field is None:
                raise ValueError(f"field {name} missing")
            expected = value
            actual = field["value"]
            if field["kind"] == "checkbox":
                if bool(actual) != bool(expected):
                    raise ValueError(f"checkbox {name} mismatch")
            elif str(actual) != str(expected):
                raise ValueError(f"field {name} mismatch")
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "output-invalid",
            "The filled PDF failed validation and was discarded.",
            status_code=500,
        ) from error

    filled = len(values)
    return ConversionResult(
        summary={
            "operation": "fill-forms",
            "engine": "pypdf AcroForm fill",
            "fieldCount": len(fields),
            "filledCount": filled,
            "requiredCount": sum(1 for field in fields if field["required"]),
            "flattened": False,
            "pageCount": len(reader.pages),
            "outputBytes": output_path.stat().st_size,
        }
    )
