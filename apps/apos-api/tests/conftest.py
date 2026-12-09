"""Pytest fixtures for the APOS conversion service."""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import pytest

# Keep API tests from tripping the development rate limit.
os.environ.setdefault("APOS_CONVERSION_RATE_JOBS", "1000")
os.environ.setdefault("APOS_SECURITY_RATE_JOBS", "1000")
os.environ.setdefault("APOS_PAGES_RATE_JOBS", "1000")
os.environ.setdefault("APOS_FORMS_RATE_JOBS", "1000")
os.environ.setdefault("APOS_REDACT_RATE_JOBS", "1000")
os.environ.setdefault("APOS_PASSPORT_RATE_JOBS", "1000")

ROOT = Path(__file__).resolve().parents[3]
FIXTURES = ROOT / ".apos" / "fixtures"
REQUIRED = [
    "phase4-table.pdf",
    "phase4-report.pdf",
    "phase4-unicode.pdf",
    "phase4-scanned.pdf",
    "phase4-mixed.pdf",
    "phase4-malformed.pdf",
    "sample-3page.pdf",
    "sample.png",
]
PHASE6_REQUIRED = [
    "phase6-form.pdf",
    "phase6-damaged-xref.pdf",
    "phase6-unrecoverable.pdf",
    "phase6-scan.pdf",
    "phase6-scan-2page.pdf",
    "phase6-scan.png",
    "phase6-test.pfx",
    "phase6-expired.pfx",
]
PHASE7_REQUIRED = [
    "phase7-sample.docx",
    "phase7-sample.xlsx",
    "phase7-sample.pptx",
    "phase7-sample.csv",
    "phase7-sample.tsv",
    "phase7-encrypted.pdf",
    "phase7-sample.gif",
    "phase7-sample.bmp",
    "phase7-long.csv",
    "phase7-alpha.png",
    "phase7-photo.png",
    "phase7-photo.jpg",
    "phase7-exif.jpg",
    "phase7-oversize.png",
    "phase7-sample.png",
]
P13_REQUIRED = [
    "p1_3-form-all.pdf",
    "p1_3-no-form.pdf",
    "p1_3-unsupported.pdf",
    "p1_3-xfa.pdf",
]
P14_REQUIRED = [
    "p1_4-text.pdf",
    "p1_4-image.pdf",
    "p1_4-mixed.pdf",
    "p1_4-rotated.pdf",
]
PHASE8_REQUIRED = [
    "phase8-compare-a.pdf",
    "phase8-compare-b.pdf",
    "phase8-summary.txt",
    "phase8-oversize.txt",
    "phase8-bad.docx",
]


@pytest.fixture(scope="session", autouse=True)
def ensure_fixtures() -> None:
    import sys

    missing = [name for name in REQUIRED if not (FIXTURES / name).is_file()]
    if missing:
        subprocess.run(
            ["node", str(ROOT / "scripts" / "verification" / "create-phase4-fixtures.mjs")],
            cwd=ROOT,
            check=True,
        )
    phase6_missing = [
        name for name in PHASE6_REQUIRED if not (FIXTURES / name).is_file()
    ]
    if phase6_missing:
        subprocess.run(
            ["node", str(ROOT / "scripts" / "verification" / "create-phase6-fixtures.mjs")],
            cwd=ROOT,
            check=True,
        )
        subprocess.run(
            [
                sys.executable,
                str(ROOT / "scripts" / "verification" / "create-phase6-cert.py"),
            ],
            cwd=ROOT,
            check=True,
        )
    phase7_missing = [
        name for name in PHASE7_REQUIRED if not (FIXTURES / name).is_file()
    ]
    if phase7_missing:
        subprocess.run(
            [
                sys.executable,
                str(ROOT / "scripts" / "verification" / "create-phase7-fixtures.py"),
            ],
            cwd=ROOT,
            check=True,
        )
    p13_missing = [
        name for name in P13_REQUIRED if not (FIXTURES / name).is_file()
    ]
    if p13_missing:
        subprocess.run(
            ["node", str(ROOT / "scripts" / "verification" / "create-p1_3-fixtures.mjs")],
            cwd=ROOT,
            check=True,
        )
    p14_missing = [
        name for name in P14_REQUIRED if not (FIXTURES / name).is_file()
    ]
    if p14_missing:
        subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "verification" / "create-p1_4-fixtures.py")],
            cwd=ROOT,
            check=True,
        )
    phase8_missing = [
        name for name in PHASE8_REQUIRED if not (FIXTURES / name).is_file()
    ]
    if phase8_missing:
        subprocess.run(
            [
                sys.executable,
                str(ROOT / "scripts" / "verification" / "create-phase8-fixtures.py"),
            ],
            cwd=ROOT,
            check=True,
        )


@pytest.fixture(scope="session")
def fixture_dir() -> Path:
    return FIXTURES


@pytest.fixture()
def office_samples(tmp_path: Path) -> dict[str, Path]:
    from docx import Document
    from openpyxl import Workbook
    from pptx import Presentation
    from pptx.util import Inches

    docx_path = tmp_path / "sample.docx"
    document = Document()
    document.add_heading("APOS Office sample", level=1)
    document.add_paragraph("This DOCX exists to test the conditional Office adapter.")
    document.save(docx_path)

    xlsx_path = tmp_path / "sample.xlsx"
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Data"
    sheet["A1"] = "Name"
    sheet["B1"] = "Value"
    sheet["A2"] = "APOS"
    sheet["B2"] = 4
    workbook.save(xlsx_path)

    pptx_path = tmp_path / "sample.pptx"
    presentation = Presentation()
    slide = presentation.slides.add_slide(presentation.slide_layouts[5])
    slide.shapes.title.text = "APOS Office sample"
    box = slide.shapes.add_textbox(Inches(1), Inches(2), Inches(5), Inches(1))
    box.text_frame.text = "Conditional conversion fixture"
    presentation.save(pptx_path)

    return {"docx": docx_path, "xlsx": xlsx_path, "pptx": pptx_path}


@pytest.fixture(scope="session")
def api_client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        yield client


def word_options(mode: str = "flow") -> dict[str, str]:
    return {"options": json.dumps({"mode": mode})}
