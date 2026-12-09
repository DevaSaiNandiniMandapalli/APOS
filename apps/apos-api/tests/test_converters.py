"""Direct conversion-engine tests using real files and reopened outputs."""

from __future__ import annotations

import tempfile
from pathlib import Path

import pytest
from docx import Document
from docx.oxml.ns import qn
from openpyxl import load_workbook
from pptx import Presentation
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (
    ArrayObject,
    DecodedStreamObject,
    DictionaryObject,
    FloatObject,
    NameObject,
    TextStringObject,
)
from reportlab.pdfgen import canvas

from app.conversion.errors import ConversionError
from app.conversion.office_to_pdf import (
    convert_office_to_pdf,
    libreoffice_capability,
)
from app.conversion.pdf_to_excel import convert_pdf_to_excel
from app.conversion.pdf_to_powerpoint import convert_pdf_to_powerpoint
from app.conversion.pdf_to_word import convert_pdf_to_word


def _convert_word(fixture_dir: Path, name: str, mode: str = "flow"):
    output = Path(tempfile.mkdtemp()) / "out.docx"
    result = convert_pdf_to_word(fixture_dir / name, output, {"mode": mode}, name)
    return output, result


def _number(value: float) -> FloatObject:
    return FloatObject(value)


def _make_strip_form_pdf(path: Path) -> None:
    """Create a synthetic PDF with duplicated clipped strip forms.

    This reproduces the LibreOffice-style export where a page contains many
    horizontal Form XObjects, each drawing the same full-page text layer. Text
    extractors see all copies; APOS must reconstruct the base text once.
    """

    source = path.with_suffix(".source.pdf")
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFont("Helvetica", 12)
    pdf.drawString(72, 700, "ALPHA BETA GAMMA")
    pdf.drawString(72, 680, "DELTA EPSILON")
    pdf.save()

    reader = PdfReader(str(source))
    page = reader.pages[0]
    writer = PdfWriter()
    writer.clone_document_from_reader(reader)
    target = writer.pages[0]

    full = DecodedStreamObject()
    full.set_data(page.get_contents().get_data())
    full[NameObject("/Type")] = NameObject("/XObject")
    full[NameObject("/Subtype")] = NameObject("/Form")
    full[NameObject("/BBox")] = ArrayObject(
        [_number(0), _number(0), _number(595), _number(842)]
    )
    full[NameObject("/Resources")] = page["/Resources"]
    full_ref = writer._add_object(full)

    strips = []
    for index in range(6):
        y0 = index * 842 / 6
        y1 = (index + 1) * 842 / 6
        strip = DecodedStreamObject()
        strip.set_data(b"/fullpage Do")
        strip[NameObject("/Type")] = NameObject("/XObject")
        strip[NameObject("/Subtype")] = NameObject("/Form")
        strip[NameObject("/BBox")] = ArrayObject(
            [_number(0), _number(y0), _number(595), _number(y1)]
        )
        strip[NameObject("/Matrix")] = ArrayObject(
            [
                _number(1),
                _number(0),
                _number(0),
                _number(1),
                _number(0),
                _number(0),
            ]
        )
        resources = DictionaryObject()
        xobjects = DictionaryObject()
        xobjects[NameObject("/fullpage")] = full_ref
        resources[NameObject("/XObject")] = xobjects
        strip[NameObject("/Resources")] = resources
        strips.append(writer._add_object(strip))

    page_resources = DictionaryObject()
    xobjects = DictionaryObject()
    content = []
    for index, ref in enumerate(strips):
        xobjects[NameObject(f"/s{index}")] = ref
        content.append(f"q /s{index} Do Q")
    page_resources[NameObject("/XObject")] = xobjects
    target[NameObject("/Resources")] = page_resources
    stream = DecodedStreamObject()
    stream.set_data(" ".join(content).encode("ascii"))
    target[NameObject("/Contents")] = writer._add_object(stream)
    with path.open("wb") as handle:
        writer.write(handle)
    source.unlink(missing_ok=True)


def _make_link_pdf(path: Path) -> None:
    source = path.with_suffix(".source.pdf")
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFillColorRGB(0.12156863, 0.22745098, 0.5764706)
    pdf.setFont("Helvetica", 14)
    pdf.drawString(72, 700, "PORTFOLIO")
    pdf.save()

    reader = PdfReader(str(source))
    writer = PdfWriter()
    writer.clone_document_from_reader(reader)
    page = writer.pages[0]
    annotation = DictionaryObject()
    annotation[NameObject("/Type")] = NameObject("/Annot")
    annotation[NameObject("/Subtype")] = NameObject("/Link")
    annotation[NameObject("/Rect")] = ArrayObject(
        [_number(72), _number(695), _number(130), _number(720)]
    )
    action = DictionaryObject()
    action[NameObject("/S")] = NameObject("/URI")
    action[NameObject("/URI")] = TextStringObject(
        "https://example.test/portfolio"
    )
    annotation[NameObject("/A")] = action
    page[NameObject("/Annots")] = ArrayObject([writer._add_object(annotation)])
    with path.open("wb") as handle:
        writer.write(handle)
    source.unlink(missing_ok=True)


def test_pdf_to_word_preserves_link_label_color_and_hyperlink(tmp_path: Path):
    source = tmp_path / "link.pdf"
    _make_link_pdf(source)
    output = tmp_path / "link.docx"

    convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)
    document = Document(output)
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    assert "PORTFOLIO" in text
    hyperlinks = document.element.body.findall(".//" + qn("w:hyperlink"))
    assert len(hyperlinks) == 1
    colors = document.element.body.findall(".//" + qn("w:color"))
    assert any(color.get(qn("w:val")) == "1F3A93" for color in colors)


def test_pdf_to_word_reconstructs_clipped_strip_forms_once(tmp_path: Path):
    source = tmp_path / "strip-forms.pdf"
    _make_strip_form_pdf(source)
    output = tmp_path / "strip-forms.docx"

    result = convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)
    document = Document(output)
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)

    assert text.count("ALPHA") == 1
    assert text.count("BETA") == 1
    assert text.count("GAMMA") == 1
    assert text.count("DELTA") == 1
    assert text.count("EPSILON") == 1
    assert "ALPHA BETA GAMMA" in text
    assert "DELTA EPSILON" in text
    assert result.summary["pagesProcessed"] == 1
    assert any(
        warning.code == "strip-form-reconstruction" for warning in result.warnings
    )


def test_pdf_to_word_reconstructs_text_tables_and_images(fixture_dir: Path):
    output, result = _convert_word(fixture_dir, "phase4-report.pdf")
    document = Document(output)
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    assert "APOS Quarterly Report" in text
    assert "Summary" in text
    assert len(document.tables) >= 1
    assert len(document.inline_shapes) >= 1
    assert result.summary["pagesProcessed"] == 3
    assert result.summary["editable"] is True
    assert result.summary["validatedTables"] >= 1
    assert result.summary["validatedImages"] >= 1


def test_pdf_to_word_table_cells_and_unicode(fixture_dir: Path):
    output, _ = _convert_word(fixture_dir, "phase4-table.pdf")
    document = Document(output)
    cells = [
        cell.text
        for table in document.tables
        for row in table.rows
        for cell in row.cells
    ]
    assert "North" in cells
    assert "120" in cells
    assert "$1,240.50" in cells

    unicode_output, _ = _convert_word(fixture_dir, "phase4-unicode.pdf")
    unicode_document = Document(unicode_output)
    unicode_text = "\n".join(paragraph.text for paragraph in unicode_document.paragraphs)
    assert "Café" in unicode_text
    assert "€25.00" in unicode_text
    assert "Кириллица" in unicode_text
    assert "Ελληνικά" in unicode_text


def test_pdf_to_word_page_preserving_mode(fixture_dir: Path):
    output, result = _convert_word(fixture_dir, "phase4-report.pdf", mode="pages")
    document = Document(output)
    assert result.summary["mode"] == "pages"
    assert len(document.sections) >= 2


def _make_dense_one_page_pdf(path: Path) -> None:
    """A resume-like page: ~70 tightly packed text lines on a single page."""
    pdf = canvas.Canvas(str(path), pagesize=(595, 842))
    pdf.setFont("Helvetica", 8)
    y = 800
    index = 0
    while y > 40:
        index += 1
        pdf.drawString(
            60,
            y,
            f"Experience bullet {index}: delivered measurable improvements "
            "across delivery, quality and operations with detailed metrics.",
        )
        y -= 10.5
    pdf.save()


def test_pdf_to_word_density_fit_tightens_dense_single_page(tmp_path: Path):
    source = tmp_path / "dense.pdf"
    _make_dense_one_page_pdf(source)
    output = tmp_path / "dense.docx"

    result = convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    # A dense one-page source must not be rendered with the airy normal style;
    # the fitter has to tighten spacing so the output stays on one page.
    assert result.summary["styleLevel"] in {"compact", "tight", "ultra"}
    document = Document(output)
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    assert "Experience bullet 1" in text
    assert "Experience bullet 70" in text


def test_pdf_to_word_density_fit_keeps_sparse_page_normal(tmp_path: Path):
    source = tmp_path / "sparse.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFont("Helvetica", 12)
    pdf.drawString(72, 700, "Sparse heading")
    pdf.drawString(72, 670, "A short paragraph with plenty of room left on the page.")
    pdf.save()
    output = tmp_path / "sparse.docx"

    result = convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    assert result.summary["styleLevel"] == "normal"
    document = Document(output)
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    assert "Sparse heading" in text


def test_pdf_to_word_density_estimator_is_monotonic(tmp_path: Path):
    from app.conversion.pdf_common import PageParagraph, PageStructure
    from app.conversion.pdf_to_word import (
        _estimate_page_height_in,
        _layout_fits,
    )

    structure = PageStructure(
        page_number=0,
        width=595.0,
        height=842.0,
        paragraphs=[
            PageParagraph(text="x" * 4000, top=40.0, size=10.0),
            PageParagraph(text="Heading", top=20.0, size=14.0, heading_level=1),
        ],
    )

    normal_height = _estimate_page_height_in(structure, "normal")
    compact_height = _estimate_page_height_in(structure, "compact")
    tight_height = _estimate_page_height_in(structure, "tight")

    assert tight_height < compact_height < normal_height
    assert not _layout_fits([structure], "normal", "flow")
    assert _layout_fits([structure], "tight", "flow")


def test_norm_color_variants():
    from app.conversion.pdf_common import _norm_color

    assert _norm_color(None) is None
    assert _norm_color((0, 0, 0)) is None
    assert _norm_color(0.0) is None
    assert _norm_color((1, 0, 0)) == (1.0, 0.0, 0.0)
    assert _norm_color((255, 0, 0)) == (1.0, 0.0, 0.0)
    assert _norm_color(0.5) == (0.5, 0.5, 0.5)
    # CMYK pure cyan -> (0, 1, 1)
    assert _norm_color((1.0, 0.0, 0.0, 0.0)) == (0.0, 1.0, 1.0)


def _make_colored_table_pdf(path: Path) -> None:
    from reportlab.lib import colors as rl_colors
    from reportlab.platypus import Table as RLTable
    from reportlab.platypus import TableStyle

    pdf = canvas.Canvas(str(path), pagesize=(595, 842))
    pdf.setFont("Helvetica", 11)
    pdf.setFillColor(rl_colors.black)
    pdf.drawString(60, 760, "Invoice total: ")
    pdf.setFillColor(rl_colors.red)
    pdf.drawString(150, 760, "$500 overdue")
    pdf.setFillColor(rl_colors.black)

    data = [["Field", "Value"], ["Color", "Blue text"], ["Wide", "Wide column"]]
    table = RLTable(data, colWidths=[80, 300])
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, rl_colors.black),
                ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.blue),
            ]
        )
    )
    table.wrapOn(pdf, 500, 240)
    table.drawOn(pdf, 60, 600)
    pdf.save()


def test_pdf_to_word_preserves_text_colors(tmp_path: Path):
    source = tmp_path / "colored.pdf"
    _make_colored_table_pdf(source)
    output = tmp_path / "colored.docx"

    result = convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    document = Document(output)
    colored = [
        (run.text, str(run.font.color.rgb))
        for paragraph in document.paragraphs
        for run in paragraph.runs
        if run.font.color and run.font.color.rgb is not None
    ]
    red = [item for item in colored if item[1] == "FF0000"]
    assert red, f"no red run found in {colored}"
    assert any("$500" in text for text, _ in red)
    assert result.summary["coloredRunsWritten"] >= 1


def test_pdf_to_word_preserves_table_columns_and_cell_colors(tmp_path: Path):
    source = tmp_path / "colored.pdf"
    _make_colored_table_pdf(source)
    output = tmp_path / "colored.docx"

    result = convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    document = Document(output)
    assert len(document.tables) >= 1
    table = document.tables[0]
    assert result.summary["fixedWidthTables"] == 1
    # PDF columns were 80pt vs 300pt -> the Word columns must keep that ratio.
    first = table.columns[0].width
    second = table.columns[1].width
    assert first is not None and second is not None
    ratio = int(first) / int(second)
    assert abs(ratio - 80 / 300) < 0.05
    # Header row text was blue in the PDF.
    header_colors = [
        str(run.font.color.rgb)
        for run in table.rows[0].cells[0].paragraphs[0].runs
        if run.font.color and run.font.color.rgb is not None
    ]
    assert "0000FF" in header_colors


def test_pdf_to_word_right_aligned_dates_use_tab_stops(tmp_path: Path):
    source = tmp_path / "dates.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFont("Helvetica", 10)
    pdf.drawString(60, 700, "B.Tech, Computer Science | MITS | CGPA 8.5")
    pdf.drawString(470, 700, "2023 - 2027")
    pdf.drawString(60, 670, "Software Engineer | Acme Corp")
    pdf.drawString(430, 670, "Jun 2025 - Oct 2025 (Onsite)")
    pdf.save()
    output = tmp_path / "dates.docx"

    result = convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    document = Document(output)
    date_paragraphs = [
        p for p in document.paragraphs if "\t" in p.text and "2027" in p.text
    ]
    assert date_paragraphs, "no paragraph carries a right-tabbed date"
    paragraph = date_paragraphs[0]
    assert "CGPA 8.5" in paragraph.text
    assert "2023 - 2027" in paragraph.text
    tabs = paragraph.paragraph_format.tab_stops
    assert len(tabs) >= 1
    assert result.summary["rightAlignedDates"] >= 2


def test_pdf_to_word_section_rules_get_bottom_borders(tmp_path: Path):
    source = tmp_path / "rules.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(60, 760, "EXPERIENCE")
    pdf.setLineWidth(1)
    pdf.line(60, 742, 540, 742)
    pdf.setFont("Helvetica", 10)
    pdf.drawString(60, 720, "Worked on real projects and shipped results.")
    pdf.save()
    output = tmp_path / "rules.docx"

    convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    document = Document(output)
    heading = next(
        (p for p in document.paragraphs if p.text.strip() == "EXPERIENCE"),
        None,
    )
    assert heading is not None
    p_pr = heading._p.pPr
    assert p_pr is not None
    borders = p_pr.findall(qn("w:pBdr"))
    assert borders, "heading paragraph has no bottom rule border"
    bottoms = borders[0].findall(qn("w:bottom"))
    assert bottoms and bottoms[0].get(qn("w:val")) == "single"


def test_word_in_cell_text_semantics():
    from app.conversion.pdf_common import _word_in_cell_text

    word = {"text": "North", "x0": 10, "x1": 40, "top": 5, "bottom": 15}
    # Captured by the cell -> may be excluded from the paragraph flow.
    assert _word_in_cell_text(word, [((0, 0, 100, 30), "north120")])
    # Cell extraction failed for this word -> must NOT be excluded.
    assert not _word_in_cell_text(word, [((0, 0, 100, 30), "")])
    # Inside no cell at all -> must NOT be excluded.
    assert not _word_in_cell_text(word, [((200, 200, 300, 230), "north")])


def test_pdf_to_word_keeps_all_lines_around_tables(tmp_path: Path):
    """Text near or inside detected table regions must never vanish."""
    from reportlab.lib import colors as rl_colors
    from reportlab.platypus import Table as RLTable
    from reportlab.platypus import TableStyle

    source = tmp_path / "lines.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFont("Helvetica", 11)

    # A bordered text box (a likely table false positive).
    pdf.drawString(60, 780, "Boxed summary line one")
    pdf.drawString(60, 765, "Boxed summary line two")
    pdf.rect(50, 750, 400, 45)

    # Regular lines above and below a real table.
    pdf.drawString(60, 720, "Regular line above the table")
    data = [["Region", "Units"], ["North", "120"], ["South", "98"]]
    table = RLTable(data, colWidths=[120, 80])
    table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, rl_colors.black)]))
    table.wrapOn(pdf, 220, 100)
    table.drawOn(pdf, 60, 620)
    pdf.drawString(60, 590, "Regular line below the table")
    pdf.save()

    output = tmp_path / "lines.docx"
    convert_pdf_to_word(source, output, {"mode": "flow"}, source.name)

    document = Document(output)
    body = "\n".join(paragraph.text for paragraph in document.paragraphs)
    cells = "\n".join(
        cell.text
        for table in document.tables
        for row in table.rows
        for cell in row.cells
    )
    combined = f"{body}\n{cells}"
    for expected in [
        "Boxed summary line one",
        "Boxed summary line two",
        "Regular line above the table",
        "Regular line below the table",
        "North",
        "120",
        "South",
        "98",
    ]:
        assert expected in combined, f"missing line: {expected!r}"


def test_pdf_to_word_rejects_scanned_and_malformed(fixture_dir: Path):
    with pytest.raises(ConversionError) as scanned:
        _convert_word(fixture_dir, "phase4-scanned.pdf")
    assert scanned.value.code == "no-extractable-text"

    with pytest.raises(ConversionError) as malformed:
        _convert_word(fixture_dir, "phase4-malformed.pdf")
    assert malformed.value.code == "invalid-pdf"


def test_pdf_to_excel_reconstructs_real_cells(fixture_dir: Path):
    output = Path(tempfile.mkdtemp()) / "out.xlsx"
    result = convert_pdf_to_excel(
        fixture_dir / "phase4-table.pdf", output, {}, "phase4-table.pdf"
    )
    workbook = load_workbook(output)
    assert workbook.sheetnames[0] == "Summary"
    assert len(workbook.sheetnames) == 3
    sheet = workbook["P1 T1"]
    assert sheet["A2"].value == "North"
    assert sheet["B2"].value == 120
    assert sheet["C2"].value == 1240.5
    assert sheet["C2"].number_format == "$#,##0.00"
    assert sheet["D2"].value == pytest.approx(0.185)
    assert sheet["D2"].number_format == "0.00%"
    assert sheet["E2"].value == "00123"
    assert result.summary["worksheetsGenerated"] == 2
    assert result.summary["rowsExtracted"] == 9
    summary = workbook["Summary"]
    assert summary["B4"].value == 2  # pages processed
    assert summary["B5"].value == 2  # tables detected


def test_pdf_to_excel_reports_no_tables(fixture_dir: Path):
    output = Path(tempfile.mkdtemp()) / "out.xlsx"
    with pytest.raises(ConversionError) as error:
        convert_pdf_to_excel(
            fixture_dir / "sample-3page.pdf", output, {}, "sample-3page.pdf"
        )
    assert error.value.code == "no-tables"
    assert not output.exists()


def test_pdf_to_powerpoint_is_editable(fixture_dir: Path):
    output = Path(tempfile.mkdtemp()) / "out.pptx"
    result = convert_pdf_to_powerpoint(
        fixture_dir / "phase4-report.pdf", output, {"mode": "editable"}, "report.pdf"
    )
    presentation = Presentation(output)
    assert len(presentation.slides) == 3
    texts = []
    pictures = 0
    for slide in presentation.slides:
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                texts.append(shape.text_frame.text)
            if shape.shape_type == 13:
                pictures += 1
    joined = "\n".join(texts)
    assert "APOS Quarterly Report" in joined
    assert "Two-column notes" in joined
    assert pictures >= 1
    assert result.summary["slidesGenerated"] == 3
    assert result.summary["editable"] is True


def test_pdf_to_powerpoint_renders_extracted_tables(tmp_path: Path):
    source = tmp_path / "grid.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    # A real 2x2 data grid with borders on every cell.
    x0, top, x1, bottom = 72, 92, 400, 232  # reportlab y is bottom-up
    rows_y = [bottom, (bottom + top) / 2, top]
    cols_x = [x0, (x0 + x1) / 2, x1]
    pdf.setLineWidth(1)
    for y in rows_y:
        pdf.line(x0, y, x1, y)
    for x in cols_x:
        pdf.line(x, bottom, x, top)
    pdf.setFont("Helvetica", 10)
    pdf.drawString(78, 196, "Name")
    pdf.drawString(244, 196, "Role")
    pdf.drawString(78, 116, "Deva")
    pdf.drawString(244, 116, "Engineer")
    pdf.showPage()
    pdf.save()
    output = tmp_path / "grid.pptx"

    result = convert_pdf_to_powerpoint(
        source, output, {"mode": "editable"}, source.name
    )

    presentation = Presentation(output)
    tables = [
        shape
        for slide in presentation.slides
        for shape in slide.shapes
        if getattr(shape, "has_table", False) and shape.has_table
    ]
    assert tables, "extracted table was not placed on the slide"
    table = tables[0].table
    cells = [
        table.cell(r, c).text
        for r in range(len(table.rows))
        for c in range(len(table.columns))
    ]
    assert "Name" in cells
    assert "Engineer" in cells
    assert result.summary["tablesWritten"] >= 1


def test_pdf_to_powerpoint_keeps_text_when_lines_mimic_a_table(tmp_path: Path):
    source = tmp_path / "cutlines.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    # Decorative card frame + dashed cut lines: geometry that table detectors
    # can misread as a one-row table spanning the whole page.
    pdf.setLineWidth(1)
    pdf.rect(40, 100, 515, 640)
    pdf.line(40, 420, 555, 420)
    pdf.setDash(3, 3)
    pdf.line(300, 100, 300, 740)
    pdf.setDash()
    pdf.setFont("Helvetica", 10)
    pdf.drawString(60, 700, "M Deva Sai Nandini")
    pdf.drawString(60, 655, "District: Chittoor")
    pdf.drawString(60, 610, "State: Andhra Pradesh")
    pdf.showPage()
    pdf.save()
    output = tmp_path / "cutlines.pptx"

    result = convert_pdf_to_powerpoint(
        source, output, {"mode": "editable"}, source.name
    )

    presentation = Presentation(output)
    texts = [
        shape.text_frame.text
        for slide in presentation.slides
        for shape in slide.shapes
        if getattr(shape, "has_text_frame", False) and shape.has_text_frame
    ]
    joined = "\n".join(texts)
    assert "M Deva Sai Nandini" in joined
    assert "District: Chittoor" in joined
    assert "State: Andhra Pradesh" in joined
    # The text must survive as editable boxes, not vanish into a pseudo table.
    assert result.summary["textBoxes"] >= 3


def test_pdf_to_powerpoint_places_rotated_text(tmp_path: Path):
    source = tmp_path / "rotated.pdf"
    pdf = canvas.Canvas(str(source), pagesize=(595, 842))
    pdf.setFont("Helvetica", 10)
    pdf.drawString(60, 700, "Normal Line")
    pdf.saveState()
    pdf.translate(520, 600)
    pdf.rotate(90)
    pdf.drawString(0, 0, "VERTICAL DATE 2025")
    pdf.restoreState()
    pdf.showPage()
    pdf.save()
    output = tmp_path / "rotated.pptx"

    result = convert_pdf_to_powerpoint(
        source, output, {"mode": "editable"}, source.name
    )

    presentation = Presentation(output)
    rotated = [
        shape
        for slide in presentation.slides
        for shape in slide.shapes
        if getattr(shape, "has_text_frame", False)
        and shape.has_text_frame
        and "VERTICALDATE2025"
        in shape.text_frame.text.replace(" ", "")
    ]
    assert rotated, "rotated text was not placed on the slide"
    assert rotated[0].rotation in (90, 270)
    texts = [
        shape.text_frame.text
        for slide in presentation.slides
        for shape in slide.shapes
        if getattr(shape, "has_text_frame", False) and shape.has_text_frame
    ]
    assert "Normal Line" in "\n".join(texts)
    assert result.summary["textBoxes"] >= 2


def test_warn_cid_text_flags_broken_unicode_fonts():
    from app.conversion.pdf_common import _warn_cid_text
    from app.conversion.errors import ConversionWarning

    words = [{"text": f"(cid:{i})(cid:{i + 1})"} for i in range(8)]
    words += [{"text": "plain"} for _ in range(4)]
    warnings: list[ConversionWarning] = []
    _warn_cid_text(words, 1, warnings)
    assert any(w.code == "font-unicode-missing" for w in warnings)

    clean = [{"text": "hello world"} for _ in range(10)]
    warnings = []
    _warn_cid_text(clean, 1, warnings)
    assert not warnings


def test_office_to_pdf_is_honestly_conditional(fixture_dir: Path, office_samples):
    capability = libreoffice_capability()
    if capability["available"]:
        pytest.skip("LibreOffice is enabled in this environment; adapter tests run there.")
    assert capability["available"] is False
    assert capability["reason"]
    output = Path(tempfile.mkdtemp()) / "out.pdf"
    with pytest.raises(ConversionError) as error:
        convert_office_to_pdf(
            office_samples["docx"], output, {}, "sample.docx"
        )
    assert error.value.code == "engine-unavailable"
    assert error.value.status_code == 503
    assert not output.exists()
