#!/usr/bin/env python
"""Independently inspect a PDF's AcroForm structure for P1.3 verification.

This script uses pypdf, not the browser pdf-lib engine, so generated output is
checked by a separate implementation. It returns JSON and never logs document
contents to stderr/stdout beyond the requested structure.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from pypdf import PdfReader
from pypdf.errors import FileNotDecryptedError, PdfReadError

FF_READ_ONLY = 1
FF_REQUIRED = 2
FF_MULTILINE = 4096
FF_RADIO = 32768
FF_PUSHBUTTON = 65536
FF_COMBO = 131072


def field_dict(field):
    reference = getattr(field, "indirect_reference", None)
    return reference.get_object() if reference is not None else field


def widgets(raw):
    kids = raw.get("/Kids")
    if not kids:
        return [raw]
    result = []
    for kid in kids:
        try:
            obj = kid.get_object()
        except (AttributeError, PdfReadError):
            continue
        if str(obj.get("/Subtype") or "") == "/Widget":
            result.append(obj)
    return result or [raw]


def page_numbers(raw, by_ref, by_object):
    pages = set()
    for widget in widgets(raw):
        page = by_object.get(id(widget))
        if page is not None:
            pages.add(page)
    return sorted(pages)


def options(raw):
    raw_options = raw.get("/Opt")
    if not raw_options:
        return []
    result = []
    for item in raw_options:
        try:
            item = item.get_object()
        except AttributeError:
            pass
        if isinstance(item, (list, tuple)) and len(item) >= 2:
            result.append(str(item[1]))
        else:
            result.append(str(item))
    return result


def kind(raw):
    field_type = str(raw.get("/FT") or "")
    flags = int(raw.get("/Ff") or 0)
    if field_type == "/Tx":
        return "text"
    if field_type == "/Btn":
        if flags & FF_PUSHBUTTON:
            return "button"
        if flags & FF_RADIO:
            return "radio"
        return "checkbox"
    if field_type == "/Ch":
        return "dropdown" if flags & FF_COMBO else "option-list"
    return "unknown"


def value(raw, field_kind, field_options):
    raw_value = raw.get("/V")
    if field_kind == "checkbox":
        return raw_value is not None and str(raw_value) != "/Off"
    if field_kind == "radio":
        if raw_value is None:
            return ""
        text = str(raw_value).lstrip("/")
        if text.isdigit() and int(text) < len(field_options):
            return field_options[int(text)]
        return text
    if field_kind == "option-list":
        return [str(raw_value)] if raw_value is not None else []
    return str(raw_value) if raw_value is not None else ""


def main() -> int:
    if len(sys.argv) != 2:
        print(json.dumps({"error": "usage: p1_3-inspect-forms.py FILE"}))
        return 2
    path = Path(sys.argv[1])
    if not path.is_file():
        print(json.dumps({"error": "missing file"}))
        return 2
    try:
        reader = PdfReader(str(path), strict=False)
    except Exception as error:  # noqa: BLE001
        print(json.dumps({"error": f"{type(error).__name__}: {error}"}))
        return 2
    if reader.is_encrypted:
        print(json.dumps({"error": "encrypted"}))
        return 2

    try:
        page_count = len(reader.pages)
    except (FileNotDecryptedError, PdfReadError, ValueError, KeyError) as error:
        print(json.dumps({"error": f"{type(error).__name__}: {error}"}))
        return 2

    by_ref = {}
    by_object = {}
    annotation_count = 0
    dangling_annotations = 0
    for index, page in enumerate(reader.pages):
        for annot_ref in page.get("/Annots") or []:
            annotation_count += 1
            try:
                annot = annot_ref.get_object()
            except (AttributeError, PdfReadError, ValueError, KeyError):
                dangling_annotations += 1
                continue
            if annot is None:
                dangling_annotations += 1
                continue
            if str(annot.get("/Subtype") or "") != "/Widget":
                continue
            by_object[id(annot)] = index + 1
            if hasattr(annot_ref, "idnum"):
                by_ref[(annot_ref.idnum, annot_ref.generation)] = index + 1

    root = reader.trailer.get("/Root") or {}
    acroform = root.get("/AcroForm")
    has_xfa = bool(acroform and "/XFA" in acroform)
    fields_by_name = {}
    try:
        fields_by_name = reader.get_fields() or {}
    except (PdfReadError, ValueError, KeyError, TypeError):
        fields_by_name = {}

    fields = []
    for name, field in fields_by_name.items():
        raw = field_dict(field)
        field_kind = kind(raw)
        field_options = options(raw)
        flags = int(raw.get("/Ff") or 0)
        max_length = raw.get("/MaxLen")
        fields.append(
            {
                "name": str(name),
                "kind": field_kind,
                "fieldType": str(raw.get("/FT") or ""),
                "value": value(raw, field_kind, field_options),
                "options": field_options,
                "required": bool(flags & FF_REQUIRED),
                "readOnly": bool(flags & FF_READ_ONLY),
                "multiline": bool(flags & FF_MULTILINE),
                "maxLength": int(max_length) if max_length is not None else None,
                "pageNumbers": page_numbers(raw, by_ref, by_object),
                "widgetCount": len(widgets(raw)),
                "supported": field_kind in {"text", "checkbox", "radio", "dropdown"},
            }
        )

    first_page_text = ""
    try:
        first_page_text = (reader.pages[0].extract_text() or "").strip()
    except Exception:  # noqa: BLE001
        first_page_text = ""

    print(
        json.dumps(
            {
                "pageCount": page_count,
                "hasAcroForm": bool(acroform),
                "hasXFA": has_xfa,
                "fieldCount": len(fields),
                "widgetCount": sum(field["widgetCount"] for field in fields),
                "annotationCount": annotation_count,
                "danglingAnnots": dangling_annotations,
                "fields": fields,
                "firstPageText": first_page_text[:500],
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
