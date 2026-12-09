#!/usr/bin/env python
"""Inspect Phase 8 PDF outputs with page boxes, text and fields."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from pypdf import PdfReader


def box(value) -> dict:
    return {
        "x": round(float(value.left), 2),
        "y": round(float(value.bottom), 2),
        "width": round(float(value.width), 2),
        "height": round(float(value.height), 2),
    }


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: phase8-inspect.py <pdf>")
    path = Path(sys.argv[1])
    reader = PdfReader(str(path))
    pages = []
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:  # noqa: BLE001
            text = ""
        pages.append(
            {
                "mediaBox": box(page.mediabox),
                "cropBox": box(page.cropbox),
                "rotation": int(page.rotation or 0),
                "text": text,
            }
        )
    fields = reader.get_fields() or {}
    print(
        json.dumps(
            {
                "pageCount": len(pages),
                "text": "\n".join(page["text"] for page in pages),
                "fields": len(fields),
                "pages": pages,
            }
        )
    )


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
