"""Phase 7 DOCX/XLSX/PPTX renderer endpoint tests."""

from __future__ import annotations

import io
import json
from pathlib import Path

from pypdf import PdfReader


def _post(client, endpoint: str, filename: str, data: bytes):
    return client.post(
        f"/api/convert/{endpoint}",
        files={
            "file": (
                filename,
                data,
                "application/octet-stream",
            )
        },
        data={"options": json.dumps({})},
    )


def _download(client, payload: dict) -> bytes:
    response = client.get(payload["downloadUrl"])
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.content


def test_phase7_capabilities(api_client):
    response = api_client.get("/api/convert/capabilities")
    assert response.status_code == 200
    engines = {item["id"]: item for item in response.json()["engines"]}
    assert engines["word-to-pdf"]["available"] is True
    assert engines["excel-to-pdf"]["available"] is True
    assert engines["powerpoint-to-pdf"]["available"] is True
    assert engines["office-to-pdf"]["status"] == "conditional"


def test_word_to_pdf_renders_content(api_client, fixture_dir: Path):
    source = fixture_dir / "phase7-sample.docx"
    response = _post(api_client, "word-to-pdf", "sample.docx", source.read_bytes())
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["pages"] >= 2
    assert payload["summary"]["tables"] == 1
    assert payload["summary"]["images"] == 1
    output = _download(api_client, payload)
    assert api_client.get(payload["downloadUrl"]).status_code == 404
    reader = PdfReader(io.BytesIO(output))
    text = "\n".join((page.extract_text() or "") for page in reader.pages)
    assert "APOS Phase 7 Report" in text
    assert "Bold introduction" in text
    assert "Table 1" in text
    assert "North" in text
    assert "Appendix" in text
    assert any(
        warning["code"] == "content-renderer" for warning in payload["warnings"]
    )


def test_excel_to_pdf_preserves_sheets_and_formula_text(
    api_client, fixture_dir: Path
):
    source = fixture_dir / "phase7-sample.xlsx"
    response = _post(api_client, "excel-to-pdf", "sample.xlsx", source.read_bytes())
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["sheets"] == 2
    assert payload["summary"]["formulas"] == 2
    assert payload["summary"]["cachedFormulaValues"] == 0
    output = _download(api_client, payload)
    reader = PdfReader(io.BytesIO(output))
    text = "\n".join((page.extract_text() or "") for page in reader.pages)
    assert "Sales" in text
    assert "Notes" in text
    assert "=SUM(B2:B3)" in text
    assert "Merged summary heading" in text
    assert "TRUE" in text
    assert "2026-11-22" in text
    assert any(
        warning["code"] == "formulas-not-calculated"
        for warning in payload["warnings"]
    )


def test_powerpoint_to_pdf_preserves_slide_order(api_client, fixture_dir: Path):
    source = fixture_dir / "phase7-sample.pptx"
    response = _post(
        api_client, "powerpoint-to-pdf", "sample.pptx", source.read_bytes()
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["slides"] == 2
    assert payload["summary"]["pages"] == 2
    assert payload["summary"]["tables"] == 1
    assert payload["summary"]["images"] == 1
    output = _download(api_client, payload)
    reader = PdfReader(io.BytesIO(output))
    assert len(reader.pages) == 2
    text = "\n".join((page.extract_text() or "") for page in reader.pages)
    assert "APOS Phase 7 Deck" in text
    assert "Presentation renderer verification" in text
    assert "Slide Two" in text
    assert "Region" in text
    assert "North" in text
    assert any(
        warning["code"] == "notes-not-rendered"
        for warning in payload["warnings"]
    )


def test_office_endpoints_reject_wrong_extensions_and_malformed_containers(
    api_client, fixture_dir: Path
):
    docx = (fixture_dir / "phase7-sample.docx").read_bytes()
    xlsx = (fixture_dir / "phase7-sample.xlsx").read_bytes()
    pptx = (fixture_dir / "phase7-sample.pptx").read_bytes()

    wrong = _post(api_client, "excel-to-pdf", "sample.docx", docx)
    assert wrong.status_code == 422
    assert wrong.json()["detail"]["code"] == "unsupported-format"

    malformed = _post(api_client, "word-to-pdf", "fake.docx", b"not a zip")
    assert malformed.status_code == 422
    assert malformed.json()["detail"]["code"] == "invalid-signature"

    wrong_container = _post(
        api_client, "powerpoint-to-pdf", "fake.pptx", xlsx
    )
    assert wrong_container.status_code == 422
    assert wrong_container.json()["detail"]["code"] == "invalid-signature"

    valid_but_wrong = _post(api_client, "word-to-pdf", "fake.docx", pptx)
    assert valid_but_wrong.status_code == 422
    assert valid_but_wrong.json()["detail"]["code"] == "invalid-signature"


def test_office_endpoints_reject_legacy_macro_and_orphan_formats(
    api_client, fixture_dir: Path
):
    docx = (fixture_dir / "phase7-sample.docx").read_bytes()
    for endpoint, filename in [
        ("word-to-pdf", "sample.doc"),
        ("word-to-pdf", "sample.docm"),
        ("excel-to-pdf", "sample.xls"),
        ("excel-to-pdf", "sample.csv"),
        ("powerpoint-to-pdf", "sample.ppt"),
        ("powerpoint-to-pdf", "sample.odp"),
    ]:
        response = _post(api_client, endpoint, filename, docx)
        assert response.status_code == 422, (endpoint, filename, response.text)
        assert response.json()["detail"]["code"] == "unsupported-format"


def test_office_filename_path_traversal_is_neutralized(
    api_client, fixture_dir: Path
):
    docx = (fixture_dir / "phase7-sample.docx").read_bytes()
    response = _post(
        api_client, "word-to-pdf", "..\\..\\evil-name.docx", docx
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert "evil-name" in payload["output"]["name"]
    assert ".." not in payload["output"]["name"]
    assert "/" not in payload["output"]["name"]
    assert "\\" not in payload["output"]["name"]
