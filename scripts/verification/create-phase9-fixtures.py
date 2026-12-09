#!/usr/bin/env python
"""Create Phase 9 stress and edge-case fixtures."""

from __future__ import annotations

from pathlib import Path

from docx import Document
from openpyxl import Workbook
from pypdf import PdfReader, PdfWriter
from pptx import Presentation
from pptx.util import Inches, Pt
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / ".apos" / "fixtures"
FIXTURES.mkdir(parents=True, exist_ok=True)


def compare_pdf(path: Path, changed: bool) -> None:
    pdf = canvas.Canvas(str(path), pagesize=A4)
    for page in range(1, 101):
        pdf.setFont("Helvetica-Bold", 16)
        pdf.drawString(50, A4[1] - 60, f"APOS 100-page comparison · page {page}")
        pdf.setFont("Helvetica", 10)
        pdf.drawString(50, A4[1] - 90, "Shared content for the Phase 9 stress fixture.")
        pdf.drawString(50, A4[1] - 110, "Only the final page differs between A and B.")
        if changed and page == 100:
            pdf.setFillColorRGB(0.8, 0.1, 0.1)
            pdf.rect(50, 200, 300, 40, stroke=0, fill=1)
            pdf.setFillColorRGB(0, 0, 0)
            pdf.drawString(60, 215, "Changed on the final page")
        pdf.showPage()
    pdf.save()


def json_pdf(path: Path) -> None:
    pdf = canvas.Canvas(str(path), pagesize=A4)
    for page in range(1, 301):
        pdf.setFont("Helvetica", 10)
        pdf.drawString(40, A4[1] - 50, f"APOS JSON stress page {page}")
        pdf.drawString(40, A4[1] - 70, "Small selectable text for structure export.")
        pdf.showPage()
    pdf.save()


def ocr_pdf(path: Path) -> None:
    source = PdfReader(str(FIXTURES / "phase6-scan.pdf"))
    writer = PdfWriter()
    for _ in range(25):
        writer.add_page(source.pages[0])
    with path.open("wb") as handle:
        writer.write(handle)


def large_docx(path: Path) -> None:
    document = Document()
    document.add_heading("APOS Phase 9 Large Document", level=1)
    for index in range(1, 41):
        document.add_heading(f"Section {index}", level=2)
        document.add_paragraph(
            f"Section {index} contains representative content for a larger DOCX stress fixture. "
            "It checks that the content renderer remains bounded and preserves source text."
        )
        if index % 5 == 0:
            table = document.add_table(rows=3, cols=3)
            for row in range(3):
                for column in range(3):
                    table.cell(row, column).text = f"R{row + 1}C{column + 1}"
    document.save(path)


def large_xlsx(path: Path) -> None:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Stress"
    headers = ["Index", "Name", "Value", "Date", "Active", "Note", "Category", "Score"]
    for column, value in enumerate(headers, start=1):
        sheet.cell(1, column, value)
    for row in range(2, 1002):
        sheet.cell(row, 1, row - 1)
        sheet.cell(row, 2, f"Name {row - 1}")
        sheet.cell(row, 3, row * 2.5)
        sheet.cell(row, 4, f"2026-11-{(row % 28) + 1:02d}")
        sheet.cell(row, 5, "TRUE" if row % 2 == 0 else "FALSE")
        sheet.cell(row, 6, "Representative stress value")
        sheet.cell(row, 7, f"Category {row % 10}")
        sheet.cell(row, 8, row % 100)
    workbook.save(path)


def large_pptx(path: Path) -> None:
    presentation = Presentation()
    presentation.slide_width = Inches(13.333)
    presentation.slide_height = Inches(7.5)
    for index in range(1, 21):
        slide = presentation.slides.add_slide(presentation.slide_layouts[5])
        slide.shapes.title.text = f"APOS Stress Slide {index}"
        box = slide.shapes.add_textbox(
            Inches(0.8), Inches(1.7), Inches(10), Inches(1.2)
        )
        frame = box.text_frame
        frame.text = f"Representative content for slide {index}"
        paragraph = frame.add_paragraph()
        paragraph.text = "This deck checks bounded slide rendering."
        paragraph.font.size = Pt(20)
    presentation.save(path)


compare_pdf(FIXTURES / "phase9-compare-100-a.pdf", False)
compare_pdf(FIXTURES / "phase9-compare-100-b.pdf", True)
json_pdf(FIXTURES / "phase9-json-300.pdf")
ocr_pdf(FIXTURES / "phase9-ocr-25.pdf")
large_docx(FIXTURES / "phase9-large.docx")
large_xlsx(FIXTURES / "phase9-large.xlsx")
large_pptx(FIXTURES / "phase9-large.pptx")
print("Phase 9 stress fixtures written to", FIXTURES)
