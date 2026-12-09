#!/usr/bin/env python
"""Create deterministic P1.4 secure-redaction fixtures.

Markers are intentionally unique so independent verification can search the
output for recoverable source content.
"""

from __future__ import annotations

import io
from pathlib import Path

from PIL import Image, ImageDraw
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, NumberObject
from pypdf.annotations import Text
from reportlab.lib.colors import Color
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / ".apos" / "fixtures"
FIXTURES.mkdir(parents=True, exist_ok=True)

PAGE = (595, 842)


def image_fixture() -> Image.Image:
    image = Image.new("RGB", (500, 340), (245, 246, 248))
    draw = ImageDraw.Draw(image)
    for x in range(image.width):
        draw.line(
            [(x, 0), (x, image.height)],
            fill=(30 + x // 6, 90 + x // 8, 150),
        )
    draw.rectangle((20, 100, 460, 170), fill=(255, 255, 255))
    draw.text((36, 126), "IMAGE-SECRET-4410", fill=(0, 0, 0))
    draw.rectangle((20, 210, 180, 260), fill=(220, 40, 40))
    draw.text((30, 224), "PUBLIC IMAGE BLOCK", fill=(255, 255, 255))
    return image


def create_text_fixture(output: Path) -> None:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE)
    for page_number, marker in (
        (1, "APOS-SECRET-ALPHA-9137"),
        (2, "APOS-SECRET-BETA-2284"),
    ):
        pdf.setFont("Helvetica-Bold", 20)
        pdf.drawString(50, 770, marker)
        pdf.setFont("Helvetica", 13)
        pdf.drawString(50, 650, f"PUBLIC HEADING PAGE {page_number}")
        pdf.drawString(
            50,
            620,
            "Unrelated visible text that must remain readable in the rendered page.",
        )
        pdf.setFillColor(Color(0.18, 0.45, 0.78))
        pdf.rect(50, 480, 220, 80, fill=1, stroke=0)
        pdf.setFillColor(Color(0, 0, 0))
        pdf.drawString(65, 545, f"PUBLIC BLOCK {page_number}")
        pdf.setFont("Helvetica", 10)
        pdf.drawString(50, 80, f"Source metadata marker page {page_number}")
        pdf.showPage()
    pdf.save()
    buffer.seek(0)
    writer = PdfWriter(clone_from=PdfReader(buffer))
    writer.add_metadata(
        {
            "/Title": "APOS-SECRET-TITLE-9137",
            "/Author": "APOS-SECRET-AUTHOR-2284",
            "/Subject": "APOS-SECRET-SUBJECT-5521",
            "/Keywords": "APOS-SECRET-KEYWORD-7712",
        }
    )
    writer.write(str(output))


def create_image_fixture(output: Path) -> None:
    image = image_fixture()
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE)
    pdf.drawImage(
        ImageReader(image),
        47,
        430,
        width=500,
        height=340,
        preserveAspectRatio=False,
    )
    pdf.setFillColor(Color(0.15, 0.65, 0.28))
    pdf.rect(50, 260, 220, 70, fill=1, stroke=0)
    pdf.setFillColor(Color(0, 0, 0))
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(65, 288, "UNRELATED VECTOR BLOCK")
    pdf.setFont("Helvetica", 11)
    pdf.drawString(50, 220, "Public text below the image must remain visible.")
    pdf.showPage()
    pdf.save()
    buffer.seek(0)
    writer = PdfWriter(clone_from=PdfReader(buffer))
    writer.add_metadata(
        {
            "/Title": "APOS-SECRET-IMAGE-TITLE-4410",
            "/Author": "APOS-SECRET-IMAGE-AUTHOR-3344",
        }
    )
    writer.write(str(output))


def create_mixed_fixture(output: Path) -> None:
    image = image_fixture()
    image_bytes = io.BytesIO()
    image.save(image_bytes, format="PNG")
    image_bytes.seek(0)
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE)
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(50, 770, "APOS-SECRET-ALPHA-9137")
    pdf.setFont("Helvetica", 12)
    pdf.drawString(50, 735, "Public top heading and unrelated copy.")
    pdf.drawImage(
        ImageReader(image),
        47,
        360,
        width=500,
        height=340,
        preserveAspectRatio=False,
    )
    pdf.setFillColor(Color(0.8, 0.2, 0.2))
    pdf.rect(50, 300, 180, 45, fill=1, stroke=0)
    pdf.setFillColor(Color(0, 0, 0))
    pdf.drawString(62, 318, "PUBLIC RED BLOCK")
    pdf.acroForm.textfield(
        name="secretField",
        tooltip="Sensitive field",
        x=50,
        y=240,
        width=240,
        height=24,
        borderStyle="inset",
        forceBorder=True,
        value="FORM-SECRET-8899",
    )
    pdf.setFont("Helvetica", 11)
    pdf.drawString(50, 205, "Public footnote page one.")
    pdf.showPage()

    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(50, 770, "APOS-SECRET-BETA-2284")
    pdf.setFont("Helvetica", 12)
    pdf.drawString(50, 730, "Rotated page public content.")
    pdf.setFillColor(Color(0.15, 0.4, 0.75))
    pdf.rect(50, 500, 180, 60, fill=1, stroke=0)
    pdf.setFillColor(Color(0, 0, 0))
    pdf.drawString(62, 522, "ROTATED PUBLIC BLOCK")
    pdf.showPage()

    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(50, 770, "APOS-SECRET-GAMMA-5521")
    pdf.setFont("Helvetica", 12)
    pdf.drawString(50, 735, "Public final page text.")
    pdf.setFillColor(Color(0.2, 0.65, 0.3))
    pdf.rect(50, 620, 180, 60, fill=1, stroke=0)
    pdf.setFillColor(Color(0, 0, 0))
    pdf.drawString(62, 642, "FINAL PUBLIC BLOCK")
    pdf.showPage()
    pdf.save()
    buffer.seek(0)

    writer = PdfWriter(clone_from=PdfReader(buffer))
    writer.add_annotation(
        0,
        Text(
            rect=(390, 680, 420, 710),
            text="APOS-SECRET-NOTE-7712",
            open=True,
        ),
    )
    writer.add_attachment(
        "secret-attachment.txt",
        b"APOS-SECRET-ATTACHMENT-3344",
    )
    writer.pages[1][NameObject("/Rotate")] = NumberObject(90)
    writer.add_metadata(
        {
            "/Title": "APOS-SECRET-TITLE-9137",
            "/Author": "APOS-SECRET-AUTHOR-2284",
            "/Subject": "APOS-SECRET-SUBJECT-5521",
            "/Keywords": "APOS-SECRET-KEYWORD-7712",
            "/Creator": "APOS-SECRET-CREATOR-8899",
        }
    )
    writer.write(str(output))


def create_rotated_fixture(output: Path) -> None:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE)
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(50, 770, "APOS-SECRET-ROTATED-3301")
    pdf.setFont("Helvetica", 12)
    pdf.drawString(50, 730, "Public rotated content must remain visible.")
    pdf.setFillColor(Color(0.2, 0.5, 0.8))
    pdf.rect(50, 500, 200, 70, fill=1, stroke=0)
    pdf.setFillColor(Color(0, 0, 0))
    pdf.drawString(65, 528, "PUBLIC ROTATED BLOCK")
    pdf.showPage()
    pdf.save()
    buffer.seek(0)
    writer = PdfWriter(clone_from=PdfReader(buffer))
    writer.pages[0][NameObject("/Rotate")] = NumberObject(90)
    writer.add_metadata(
        {
            "/Title": "APOS-SECRET-ROTATED-TITLE-3301",
            "/Author": "APOS-SECRET-ROTATED-AUTHOR-4410",
        }
    )
    writer.write(str(output))


create_text_fixture(FIXTURES / "p1_4-text.pdf")
create_image_fixture(FIXTURES / "p1_4-image.pdf")
create_mixed_fixture(FIXTURES / "p1_4-mixed.pdf")
create_rotated_fixture(FIXTURES / "p1_4-rotated.pdf")
print("P1.4 redaction fixtures written to", FIXTURES)
