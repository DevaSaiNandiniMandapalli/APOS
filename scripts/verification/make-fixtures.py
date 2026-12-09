#!/usr/bin/env python
"""Generate small, safe PDF/image fixtures for local verification.

Writes into .apos/fixtures/. Never touches user documents.
"""

from __future__ import annotations

from pathlib import Path

import pymupdf
import pikepdf
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".apos" / "fixtures"
TEST_PASSWORD = "apos-test-123"


def make_pdf(path: Path, pages: int, label: str) -> None:
    doc = pymupdf.open()
    for index in range(pages):
        page = doc.new_page(width=595, height=842)  # A4 points
        page.insert_text(
            (72, 120),
            f"{label} - page {index + 1} of {pages}",
            fontsize=22,
            fontname="helv",
        )
        page.insert_text(
            (72, 160),
            "APOS verification fixture. Safe to delete.",
            fontsize=11,
            fontname="helv",
        )
        page.draw_rect(pymupdf.Rect(72, 190, 523, 260), color=(0.85, 0.12, 0.16), width=1.5)
    doc.save(str(path), garbage=4, deflate=True)
    doc.close()


def make_image(path: Path) -> None:
    image = Image.new("RGB", (800, 600), (255, 255, 255))
    draw = ImageDraw.Draw(image)
    draw.rectangle([40, 40, 760, 560], outline=(216, 31, 42), width=6)
    draw.text((80, 280), "APOS fixture image", fill=(10, 10, 11))
    image.save(path, format="PNG")


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    make_pdf(OUT / "sample-3page.pdf", 3, "APOS sample")
    make_pdf(OUT / "sample-2page.pdf", 2, "APOS second sample")
    make_image(OUT / "sample.png")

    # Password-protected copy for unlock/unprotect verification.
    with pikepdf.open(str(OUT / "sample-3page.pdf")) as pdf:
        pdf.save(
            str(OUT / "sample-protected.pdf"),
            encryption=pikepdf.Encryption(user=TEST_PASSWORD, owner=TEST_PASSWORD, R=6),
        )

    for item in sorted(OUT.iterdir()):
        print(f"{item.name}: {item.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
