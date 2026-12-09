"""Build a comprehensive PDF exercising every PDF->Word feature, then verify."""

import sys
from pathlib import Path

sys.stdout.reconfigure(line_buffering=True)

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfgen import canvas as pdf_canvas

TMP = Path(r"C:\Users\devas\AppData\Roaming\ai.awmate.desktop\runtime\tmp\awmate")
OUT = TMP / "compare-out"
OUT.mkdir(exist_ok=True)

# 1. Create a small embedded image (distinct color so it is findable)
from PIL import Image

img_path = TMP / "probe-img.png"
Image.new("RGB", (120, 60), (200, 30, 30)).save(img_path)

pdf_path = OUT / "feature-test.pdf"
pdf = pdf_canvas.Canvas(str(pdf_path), pagesize=A4)
width, height = A4
y = height - 40

# Plain text
pdf.setFont("Helvetica", 12)
pdf.drawString(40, y, "Feature Test Document")
y -= 25

# Bold text
pdf.setFont("Helvetica-Bold", 12)
pdf.drawString(40, y, "This line is bold text")
y -= 25

# Colored text (red, blue)
pdf.setFillColor(colors.HexColor("#CC0000"))
pdf.setFont("Helvetica", 12)
pdf.drawString(40, y, "This text is red colored")
y -= 20
pdf.setFillColor(colors.HexColor("#0000CC"))
pdf.drawString(40, y, "This text is blue colored")
y -= 20
pdf.setFillColor(colors.HexColor("#161616"))

# Horizontal rule (section line)
pdf.setLineWidth(1.2)
pdf.setStrokeColor(colors.HexColor("#555555"))
pdf.line(40, y, width - 40, y)
pdf.setStrokeColor(colors.HexColor("#000000"))
y -= 30

# Table (3x3 grid with content)
row_h = 18
col_x = [40, 160, 280]
table_data = [
    ["Name", "Role", "City"],
    ["Alice", "Engineer", "Mumbai"],
    ["Bob", "Analyst", "Delhi"],
]
for r, row in enumerate(table_data):
    for c, cell in enumerate(row):
        if r == 0:
            pdf.setFont("Helvetica-Bold", 10)
        else:
            pdf.setFont("Helvetica", 10)
        pdf.drawString(col_x[c] + 4, y - row_h + 5, cell)
    y -= row_h
# table grid lines
top = y + 3 * row_h
for i in range(4):
    pdf.line(col_x[0], top - i * row_h, col_x[2] + 100, top - i * row_h)
for x in col_x + [col_x[2] + 100]:
    pdf.line(x, top, x, y)

y -= 30

# Image
pdf.drawImage(str(img_path), 40, y - 60, width=120, height=60)
y -= 80

# Hyperlink (URL annotation) + visible URL text
link_text = "Visit APOS documentation here"
pdf.setFillColor(colors.HexColor("#0000EE"))
pdf.drawString(40, y, link_text)
tw = pdf.stringWidth(link_text, "Helvetica", 12)
pdf.linkURL("https://apos.example.com/docs", (40, y - 2, 40 + tw, y + 10), relative=0)
y -= 25
pdf.drawString(40, y, "Bare URL: https://www.python.org")
pdf.linkURL("https://www.python.org", (40 + 60, y - 2, 40 + 260, y + 10), relative=0)

pdf.save()
print(f"created {pdf_path.name} with: text, bold, colors, rule, 3x3 table, image, 2 hyperlinks")

# 2. Convert via the live API
import json

import requests

resp = requests.post(
    "http://127.0.0.1:8000/api/convert/pdf-to-word",
    files={"file": (pdf_path.name, pdf_path.read_bytes())},
    data={"options": json.dumps({})},
    timeout=300,
)
payload = resp.json()
assert resp.status_code == 200 and payload.get("status") == "completed", payload
dl = requests.get(f"http://127.0.0.1:8000{payload['downloadUrl']}", timeout=120)
docx_path = OUT / "feature-test.docx"
docx_path.write_bytes(dl.content)
print(f"converted -> {docx_path.name} ({len(dl.content)} bytes); warnings: {[w['code'] for w in payload.get('warnings', [])]}")

# 3. Verify each element in the DOCX
from docx import Document

document = Document(str(docx_path))
checks = []

def check(name, ok, detail=""):
    checks.append(ok)
    print(f"[{'PASS' if ok else 'FAIL'}] {name} {detail}")

# Text
all_text = "\n".join(p.text for p in document.paragraphs)
check("plain text", "Feature Test Document" in all_text)
check("bold text present", "This line is bold text" in all_text)

# Colors: find runs and inspect run.font.color
red_found = blue_found = False
for p in document.paragraphs:
    for run in p.runs:
        try:
            rgb = run.font.color.rgb
        except Exception:
            continue
        if rgb is not None:
            if str(rgb) == "CC0000":
                red_found = True
            if str(rgb) == "0000CC":
                blue_found = True
check("red text color preserved", red_found)
check("blue text color preserved", blue_found)

# Bold: check the bold line's runs
bold_ok = False
for p in document.paragraphs:
    if "This line is bold text" in p.text:
        bold_ok = any(run.bold for run in p.runs)
check("bold formatting preserved", bold_ok)

# Table
check("table count >= 1", len(document.tables) >= 1, f"(found {len(document.tables)})")
if document.tables:
    t = document.tables[0]
    grid = [[cell.text.strip() for cell in row.cells] for row in t.rows]
    expected = [["Name", "Role", "City"], ["Alice", "Engineer", "Mumbai"], ["Bob", "Analyst", "Delhi"]]
    check("table grid matches", grid == expected, f"(got {grid})")

# Images
from docx.document import Document as DocxDocument
img_count = 0
for rel in document.part.rels.values():
    if "image" in rel.reltype:
        img_count += 1
check("image embedded", img_count >= 1, f"(found {img_count})")

# Hyperlinks
links = []
for rel in document.part.rels.values():
    if "hyperlink" in rel.reltype:
        links.append(rel.target_ref)
check("hyperlink 1 (apos docs)", "https://apos.example.com/docs" in links, f"(rels: {links})")
check("hyperlink 2 (python.org)", "https://www.python.org" in links)

# Rules: rendered as paragraph borders/pictorials? just report
print()
print(f"RESULT: {sum(checks)}/{len(checks)} checks passed")
