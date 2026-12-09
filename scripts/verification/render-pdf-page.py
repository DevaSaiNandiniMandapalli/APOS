#!/usr/bin/env python
"""Render the first page of a PDF to PNG for visual verification (test-only)."""

from __future__ import annotations

import sys
from pathlib import Path

import pypdfium2 as pdfium


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: render-pdf-page.py <pdf> <png>")
    pdf = pdfium.PdfDocument(Path(sys.argv[1]))
    page = pdf[0]
    bitmap = page.render(scale=1.5)
    bitmap.to_pil().save(sys.argv[2])
    print(sys.argv[2])


if __name__ == "__main__":
    main()
