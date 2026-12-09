#!/usr/bin/env python
"""Create deterministic Phase 7 office, image and CSV fixtures."""

from __future__ import annotations

from datetime import date, datetime
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from PIL import Image, ImageDraw
from pptx import Presentation
from pptx.util import Inches as PptInches, Pt as PptPt
from pypdf import PdfReader, PdfWriter

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / ".apos" / "fixtures"
FIXTURES.mkdir(parents=True, exist_ok=True)


def make_image(size=(320, 180), color=(220, 40, 45), mode="RGB", path=None):
    image = Image.new(mode, size, (255, 255, 255, 0) if mode == "RGBA" else "white")
    draw = ImageDraw.Draw(image)
    if mode == "RGBA":
        draw.rectangle((20, 20, size[0] - 20, size[1] - 20), fill=(*color, 160))
    else:
        draw.rectangle((20, 20, size[0] - 20, size[1] - 20), fill=color)
        draw.ellipse((50, 40, 150, 140), fill=(20, 20, 20))
    if path:
        image.save(path)
    return image


def create_docx() -> None:
    document = Document()
    document.core_properties.title = "APOS Phase 7 Document"
    document.add_heading("APOS Phase 7 Report", level=1)
    paragraph = document.add_paragraph()
    run = paragraph.add_run("Bold introduction ")
    run.bold = True
    run = paragraph.add_run("with italic detail.")
    run.italic = True
    document.add_heading("Findings", level=2)
    document.add_paragraph("First bullet item", style="List Bullet")
    document.add_paragraph("Second bullet item", style="List Bullet")
    document.add_paragraph("First numbered item", style="List Number")
    document.add_paragraph("Second numbered item", style="List Number")
    table = document.add_table(rows=3, cols=3)
    table.style = "Table Grid"
    for index, value in enumerate(["Region", "Units", "Revenue"]):
        table.rows[0].cells[index].text = value
    for row, values in enumerate(
        [["North", "120", "1240.5"], ["South", "80", "990.0"]], start=1
    ):
        for column, value in enumerate(values):
            table.rows[row].cells[column].text = value
    paragraph = document.add_paragraph()
    paragraph.add_run("Aligned right sentence.").bold = True
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    image_path = FIXTURES / "phase7-doc-image.png"
    make_image(path=image_path)
    document.add_picture(str(image_path), width=Inches(2.2))
    document.add_page_break()
    document.add_heading("Appendix", level=2)
    document.add_paragraph("Content after the page break.")
    document.save(FIXTURES / "phase7-sample.docx")


def create_xlsx() -> None:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Sales"
    sheet["A1"] = "Region"
    sheet["B1"] = "Units"
    sheet["C1"] = "Revenue"
    sheet["D1"] = "Active"
    sheet["E1"] = "Date"
    for cell in ["A1", "B1", "C1", "D1", "E1"]:
        sheet[cell].font = Font(bold=True)
        sheet[cell].fill = PatternFill("solid", fgColor="EEEEEE")
    sheet["A2"], sheet["B2"], sheet["C2"] = "North", 120, 1240.5
    sheet["D2"], sheet["E2"] = True, date(2026, 11, 22)
    sheet["A3"], sheet["B3"], sheet["C3"] = "South", 80, 990
    sheet["D3"], sheet["E3"] = False, datetime(2026, 11, 21, 14, 30)
    sheet["A4"] = "Total"
    sheet["B4"] = "=SUM(B2:B3)"
    sheet["C4"] = "=SUM(C2:C3)"
    sheet.merge_cells("A6:C6")
    sheet["A6"] = "Merged summary heading"
    sheet.column_dimensions["A"].width = 22
    sheet.column_dimensions["B"].width = 12
    sheet.column_dimensions["C"].width = 16
    sheet.column_dimensions["D"].width = 12
    sheet.column_dimensions["E"].width = 22

    second = workbook.create_sheet("Notes")
    second["A1"] = "Note"
    second["B1"] = "Owner"
    second["A2"] = "Quarterly review"
    second["B2"] = "APOS QA"
    second["A4"] = "Formula text must not be executed"
    workbook.save(FIXTURES / "phase7-sample.xlsx")


def create_pptx() -> None:
    presentation = Presentation()
    presentation.slide_width = PptInches(13.333)
    presentation.slide_height = PptInches(7.5)
    slide = presentation.slides.add_slide(presentation.slide_layouts[5])
    slide.shapes.title.text = "APOS Phase 7 Deck"
    textbox = slide.shapes.add_textbox(
        PptInches(0.8), PptInches(1.5), PptInches(8), PptInches(1.2)
    )
    frame = textbox.text_frame
    frame.text = "Presentation renderer verification"
    paragraph = frame.add_paragraph()
    paragraph.text = "Second line in the same box"
    paragraph.font.size = PptPt(20)
    paragraph.font.bold = True

    slide2 = presentation.slides.add_slide(presentation.slide_layouts[5])
    slide2.shapes.title.text = "Slide Two"
    table_shape = slide2.shapes.add_table(
        3, 3, PptInches(0.8), PptInches(1.6), PptInches(6.2), PptInches(1.8)
    )
    table = table_shape.table
    values = [["Region", "Units", "Revenue"], ["North", "120", "1240.5"], ["South", "80", "990"]]
    for row_index, row in enumerate(values):
        for column_index, value in enumerate(row):
            table.cell(row_index, column_index).text = value
    image_path = FIXTURES / "phase7-slide-image.png"
    make_image(size=(360, 200), color=(30, 90, 200), path=image_path)
    slide2.shapes.add_picture(
        str(image_path), PptInches(7.8), PptInches(1.8), width=PptInches(4.4)
    )
    notes = slide2.notes_slide.notes_text_frame
    notes.text = "Speaker note that is not rendered in the PDF."
    presentation.save(FIXTURES / "phase7-sample.pptx")


def create_csv() -> None:
    (FIXTURES / "phase7-sample.csv").write_text(
        'Name,City,Note,Amount\n'
        'Alice,"Paris, France","Quoted, comma",10.50\n'
        'Bob,London,"Line one\nLine two",20\n'
        '=SUM(A1:A2),Formula-looking text,"-10",30\n',
        encoding="utf-8",
    )
    (FIXTURES / "phase7-sample.tsv").write_text(
        "Name\tCity\tAmount\nAlice\tParis\t10.50\nBob\tLondon\t20\n",
        encoding="utf-8",
    )


def create_images() -> None:
    make_image(size=(420, 240), color=(220, 40, 45), mode="RGBA", path=FIXTURES / "phase7-alpha.png")

    photo = Image.effect_noise((900, 600), 42).convert("RGB")
    photo.save(FIXTURES / "phase7-photo.png")
    photo.save(FIXTURES / "phase7-photo.jpg", quality=94)

    exif_image = Image.new("RGB", (200, 100), "white")
    draw = ImageDraw.Draw(exif_image)
    draw.rectangle((0, 0, 60, 100), fill="red")
    draw.rectangle((140, 0, 200, 100), fill="blue")
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90 CW on display
    exif_image.save(FIXTURES / "phase7-exif.jpg", quality=95, exif=exif)

    oversized = Image.new("RGB", (7000, 20), "white")
    oversized.save(FIXTURES / "phase7-oversize.png")

    make_image(size=(200, 120), path=FIXTURES / "phase7-sample.png")
    make_image(size=(180, 120), mode="RGB", path=FIXTURES / "phase7-sample.gif")
    make_image(size=(180, 120), mode="RGB", path=FIXTURES / "phase7-sample.bmp")
    (FIXTURES / "phase7-long.csv").write_text(
        "Row,Name,City,Units,Revenue,Active\n"
        + "\n".join(
            f"{index},Name {index},City {index % 12},{index * 3},{index * 12.5},"
            f"{'true' if index % 2 == 0 else 'false'}"
            for index in range(1, 181)
        )
        + "\n",
        encoding="utf-8",
    )


def create_encrypted_pdf() -> None:
    source = FIXTURES / "phase4-report.pdf"
    if not source.is_file():
        return
    reader = PdfReader(str(source))
    writer = PdfWriter(clone_from=reader)
    writer.encrypt("phase7-pass", algorithm="AES-256")
    with (FIXTURES / "phase7-encrypted.pdf").open("wb") as handle:
        writer.write(handle)


create_docx()
create_xlsx()
create_pptx()
create_csv()
create_images()
create_encrypted_pdf()
print("Phase 7 fixtures written to", FIXTURES)
