#!/usr/bin/env python
"""Inspect Phase 5 editor PDF outputs, including page boxes and rotation."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from pypdf import PdfReader


def rectangle(box) -> dict:
    return {
        "x": round(float(box.left), 2),
        "y": round(float(box.bottom), 2),
        "width": round(float(box.width), 2),
        "height": round(float(box.height), 2),
    }


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: phase5-inspect.py <pdf>")
    path = Path(sys.argv[1]).resolve()
    reader = PdfReader(path)
    pages = []
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:  # noqa: BLE001
            text = ""
        try:
            images = len(page.images)
        except Exception:  # noqa: BLE001
            images = 0
        pages.append(
            {
                "mediaBox": rectangle(page.mediabox),
                "cropBox": rectangle(page.cropbox),
                "rotation": int(page.rotation or 0),
                "text": text[:3000],
                "images": images,
            }
        )
    print(
        json.dumps(
            {
                "size": path.stat().st_size,
                "pageCount": len(pages),
                "text": "\n".join(page["text"] for page in pages)[:6000],
                "pages": pages,
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
