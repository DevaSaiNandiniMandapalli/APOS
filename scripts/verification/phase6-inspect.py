#!/usr/bin/env python
"""Inspect Phase 6 security outputs without trusting the APOS UI."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from pypdf import PdfReader


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("usage: phase6-inspect.py <pdf> [password]")
    path = Path(sys.argv[1]).resolve()
    password = sys.argv[2] if len(sys.argv) > 2 else None
    reader = PdfReader(str(path))
    encrypted = bool(reader.is_encrypted)
    password_result = None
    if encrypted and password is not None:
        password_result = reader.decrypt(password)
    elif encrypted:
        password_result = reader.decrypt("")
    pages = []
    text = ""
    if not encrypted or password_result:
        for page in reader.pages:
            try:
                page_text = page.extract_text() or ""
            except Exception:  # noqa: BLE001
                page_text = ""
            text += page_text
            pages.append(
                {
                    "width": round(float(page.mediabox.width), 2),
                    "height": round(float(page.mediabox.height), 2),
                    "textLength": len(page_text),
                }
            )
    fields = reader.get_fields() or {} if not encrypted or password_result else {}
    encryption = None
    if encrypted:
        raw = reader.trailer.get("/Encrypt")
        raw = raw.get_object() if raw is not None else {}
        std = (raw.get("/CF") or {}).get("/StdCF") or {}
        encryption = {
            "filter": str(raw.get("/Filter")),
            "v": int(raw.get("/V", 0)),
            "r": int(raw.get("/R", 0)),
            "keyBits": int(raw.get("/Length", 0)),
            "cfm": str(std.get("/CFM")),
            "permissions": int(raw.get("/P", 0)),
        }
    signature_count = 0
    try:
        fields_raw = reader.get_fields() or {}
        signature_count = sum(
            1 for value in fields_raw.values() if str(value.get("/FT")) == "/Sig"
        )
    except Exception:  # noqa: BLE001
        pass
    print(
        json.dumps(
            {
                "size": path.stat().st_size,
                "encrypted": encrypted,
                "passwordResult": password_result,
                "encryption": encryption,
                "pageCount": len(pages),
                "pages": pages,
                "fieldCount": len(fields),
                "signatureFieldCount": signature_count,
                "text": text[:4000],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
