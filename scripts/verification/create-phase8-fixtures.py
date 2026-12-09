#!/usr/bin/env python
"""Create Phase 8 comparison, summary and boundary fixtures."""

from __future__ import annotations

from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / ".apos" / "fixtures"
FIXTURES.mkdir(parents=True, exist_ok=True)


def build_pdf(path: Path, variant: str) -> None:
    pdf = canvas.Canvas(str(path), pagesize=A4)
    pdf.setTitle(f"APOS comparison {variant}")
    for page_number, heading in ((1, "APOS Comparison Fixture"), (2, "Shared Page Two")):
        pdf.setFillColor(colors.HexColor("#161616"))
        pdf.setFont("Helvetica-Bold", 20)
        pdf.drawString(60, A4[1] - 80, heading)
        pdf.setFont("Helvetica", 11)
        pdf.drawString(
            60,
            A4[1] - 120,
            "This paragraph is identical on page one and shared for page two.",
        )
        pdf.drawString(
            60,
            A4[1] - 140,
            "APOS visual comparison should highlight only real pixel differences.",
        )
        pdf.setStrokeColor(colors.HexColor("#999999"))
        pdf.rect(60, A4[1] - 260, 470, 90, stroke=1, fill=0)
        pdf.setFont("Helvetica", 10)
        pdf.drawString(72, A4[1] - 200, f"Reference block · page {page_number}")
        if page_number == 2:
            pdf.setFont("Helvetica-Bold", 14)
            pdf.drawString(
                60,
                A4[1] - 310,
                f"Version {variant} page two",
            )
            if variant == "B":
                pdf.setFillColor(colors.HexColor("#cc0000"))
                pdf.rect(60, A4[1] - 380, 260, 42, stroke=0, fill=1)
                pdf.setFillColor(colors.white)
                pdf.setFont("Helvetica-Bold", 12)
                pdf.drawString(72, A4[1] - 358, "Changed content in version B")
        pdf.showPage()
    pdf.save()


build_pdf(FIXTURES / "phase8-compare-a.pdf", "A")
build_pdf(FIXTURES / "phase8-compare-b.pdf", "B")

(FIXTURES / "phase8-summary.txt").write_text(
    "APOS is a privacy-first document productivity suite. "
    "The local summarizer selects source sentences using term frequency and position. "
    "It never uploads a document to an external AI provider. "
    "Extractive summaries preserve the original wording of selected sentences. "
    "Scanned PDFs require OCR before their text can be summarized. "
    "The summary length is measured in sentences, not tokens. "
    "Generated output is labelled as extractive rather than generative. "
    "Users should verify important claims against the source document.\n",
    encoding="utf-8",
)

(FIXTURES / "phase8-oversize.txt").write_text(
    ("APOS boundary fixture sentence. " * 20_000), encoding="utf-8"
)
(FIXTURES / "phase8-bad.docx").write_bytes(b"PK\x03\x04not-a-valid-office-zip")

print("Phase 8 fixtures written to", FIXTURES)
