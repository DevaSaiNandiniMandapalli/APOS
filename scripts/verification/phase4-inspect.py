#!/usr/bin/env python
"""Inspect a generated Phase 4 conversion output and print JSON.

Used by the Playwright verification suite so DOCX, XLSX, PPTX and PDF outputs
are reopened with independent parsers rather than trusted from the UI.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from docx import Document
from openpyxl import load_workbook
from PIL import Image
from pptx import Presentation
from pypdf import PdfReader


def inspect_docx(path: Path) -> dict:
    document = Document(path)
    text = [paragraph.text for paragraph in document.paragraphs if paragraph.text]
    tables = []
    for table in document.tables:
        rows = []
        for row in table.rows:
            rows.append([cell.text for cell in row.cells])
        tables.append(rows)
    return {
        "kind": "docx",
        "size": path.stat().st_size,
        "paragraphs": len(document.paragraphs),
        "nonEmptyParagraphs": len(text),
        "tables": len(tables),
        "images": len(document.inline_shapes),
        "text": "\n".join(text)[:3000],
        "tableCells": [
            cell for table in tables for row in table for cell in row
        ][:80],
        "sections": len(document.sections),
    }


def inspect_xlsx(path: Path) -> dict:
    workbook = load_workbook(path, read_only=False, data_only=False)
    sheets = {}
    for name in workbook.sheetnames:
        sheet = workbook[name]
        sheets[name] = {
            "rows": sheet.max_row,
            "columns": sheet.max_column,
            "sample": [
                [sheet.cell(row=row, column=column).value for column in range(1, min(sheet.max_column, 8) + 1)]
                for row in range(1, min(sheet.max_row, 10) + 1)
            ],
            "numberFormats": [
                sheet.cell(row=2, column=column).number_format
                for column in range(1, min(sheet.max_column, 8) + 1)
            ]
            if sheet.max_row >= 2
            else [],
        }
    return {
        "kind": "xlsx",
        "size": path.stat().st_size,
        "sheets": workbook.sheetnames,
        "sheetCount": len(workbook.sheetnames),
        "data": sheets,
    }


def inspect_pptx(path: Path) -> dict:
    presentation = Presentation(path)
    slides = []
    pictures = 0
    textShapes = 0
    allText = []
    for slide in presentation.slides:
        slide_text = []
        slide_pictures = 0
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                value = shape.text_frame.text.strip()
                if value:
                    textShapes += 1
                    slide_text.append(value)
                    allText.append(value)
            if shape.shape_type == 13:
                pictures += 1
                slide_pictures += 1
        slides.append(
            {
                "textShapes": len(slide_text),
                "pictures": slide_pictures,
                "text": "\n".join(slide_text)[:500],
            }
        )
    return {
        "kind": "pptx",
        "size": path.stat().st_size,
        "slides": len(presentation.slides),
        "slideWidth": presentation.slide_width,
        "slideHeight": presentation.slide_height,
        "textShapes": textShapes,
        "pictures": pictures,
        "text": "\n".join(allText)[:3000],
        "slideDetails": slides,
    }


def inspect_pdf(path: Path) -> dict:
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
        box = page.mediabox
        pages.append(
            {
                "text": text[:1000],
                "images": images,
                "width": round(float(box.width), 2),
                "height": round(float(box.height), 2),
                "rotation": page.rotation,
            }
        )
    return {
        "kind": "pdf",
        "size": path.stat().st_size,
        "pages": len(pages),
        "text": "\n".join(page["text"] for page in pages)[:5000],
        "pageDetails": pages,
    }


def inspect_image(path: Path) -> dict:
    with Image.open(path) as image:
        return {
            "kind": "image",
            "size": path.stat().st_size,
            "format": image.format,
            "width": image.width,
            "height": image.height,
            "mode": image.mode,
        }


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: phase4-inspect.py <docx|xlsx|pptx|pdf|image> <path>")
    kind, raw_path = sys.argv[1], sys.argv[2]
    path = Path(raw_path).resolve()
    if not path.is_file():
        raise SystemExit(f"not found: {path}")
    inspectors = {
        "docx": inspect_docx,
        "xlsx": inspect_xlsx,
        "pptx": inspect_pptx,
        "pdf": inspect_pdf,
        "image": inspect_image,
    }
    if kind not in inspectors:
        raise SystemExit(f"unknown kind: {kind}")
    payload = inspectors[kind](path)
    payload["pathName"] = path.name
    print(json.dumps(payload, ensure_ascii=False))


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
