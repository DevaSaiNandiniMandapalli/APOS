"""HTTP contract, cleanup and security tests for conversion endpoints."""

from __future__ import annotations

import io
import json
from pathlib import Path

from docx import Document
from pptx import Presentation

from tests.conftest import word_options


def test_health_and_capabilities(api_client):
    health = api_client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["service"] == "apos-api"

    capabilities = api_client.get("/api/convert/capabilities")
    assert capabilities.status_code == 200
    payload = capabilities.json()
    assert payload["mode"] == "local-service"
    engines = {engine["id"]: engine for engine in payload["engines"]}
    assert engines["pdf-to-word"]["available"] is True
    assert engines["pdf-to-excel"]["available"] is True
    assert engines["pdf-to-powerpoint"]["available"] is True
    assert engines["office-to-pdf"]["status"] == "conditional"


def test_word_conversion_download_lifecycle(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/convert/pdf-to-word",
        files={
            "file": (
                "phase4-report.pdf",
                (fixture_dir / "phase4-report.pdf").read_bytes(),
                "application/pdf",
            )
        },
        data=word_options("flow"),
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["output"]["name"].endswith(".docx")
    assert payload["output"]["size"] > 1000
    assert payload["downloadUrl"].startswith("/api/convert/download/")
    assert payload["summary"]["pagesProcessed"] == 3
    assert isinstance(payload["warnings"], list)

    download = api_client.get(payload["downloadUrl"])
    assert download.status_code == 200
    assert download.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    document = Document(io.BytesIO(download.content))
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    assert "APOS Quarterly Report" in text
    assert len(document.tables) >= 1

    # A download token is single-use.
    assert api_client.get(payload["downloadUrl"]).status_code == 404


def test_excel_conversion_endpoint(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/convert/pdf-to-excel",
        files={
            "file": (
                "phase4-table.pdf",
                (fixture_dir / "phase4-table.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["output"]["name"].endswith(".xlsx")
    assert payload["summary"]["tablesDetected"] == 2
    download = api_client.get(payload["downloadUrl"])
    assert download.status_code == 200
    assert len(download.content) > 1000


def test_powerpoint_conversion_endpoint(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/convert/pdf-to-powerpoint",
        files={
            "file": (
                "phase4-report.pdf",
                (fixture_dir / "phase4-report.pdf").read_bytes(),
                "application/pdf",
            )
        },
        data={"options": json.dumps({"mode": "editable"})},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    download = api_client.get(payload["downloadUrl"])
    assert download.status_code == 200
    presentation = Presentation(io.BytesIO(download.content))
    assert len(presentation.slides) == 3


def test_no_tables_is_reported_not_faked(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/convert/pdf-to-excel",
        files={
            "file": (
                "sample-3page.pdf",
                (fixture_dir / "sample-3page.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "no-tables"
    assert "No extractable tables" in detail["message"]


def test_malformed_pdf_and_invalid_options(api_client, fixture_dir: Path):
    malformed = api_client.post(
        "/api/convert/pdf-to-word",
        files={
            "file": (
                "phase4-malformed.pdf",
                (fixture_dir / "phase4-malformed.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert malformed.status_code == 422
    assert malformed.json()["detail"]["code"] == "invalid-pdf"

    invalid = api_client.post(
        "/api/convert/pdf-to-word",
        files={
            "file": (
                "report.pdf",
                (fixture_dir / "phase4-report.pdf").read_bytes(),
                "application/pdf",
            )
        },
        data={"options": "{not json"},
    )
    assert invalid.status_code == 422
    assert invalid.json()["detail"]["code"] == "invalid-options"


def test_wrong_extension_is_rejected(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/convert/pdf-to-word",
        files={
            "file": (
                "sample.png",
                (fixture_dir / "sample.png").read_bytes(),
                "image/png",
            )
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "unsupported-format"


def test_office_to_pdf_returns_conditional_not_fake(api_client, office_samples):
    response = api_client.post(
        "/api/convert/office-to-pdf",
        files={
            "file": (
                "sample.docx",
                office_samples["docx"].read_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert response.status_code == 503
    detail = response.json()["detail"]
    assert detail["code"] == "engine-unavailable"
    assert "LibreOffice" in detail["message"]


def test_filename_traversal_is_sanitized(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/convert/pdf-to-word",
        files={
            "file": (
                "../../CON.pdf",
                (fixture_dir / "sample-3page.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert response.status_code == 200, response.text
    name = response.json()["output"]["name"]
    assert ".." not in name
    assert "/" not in name
    assert "\\" not in name
    assert name.endswith(".docx")
    api_client.get(response.json()["downloadUrl"])


def test_cors_allows_only_local_origin(api_client):
    allowed = api_client.options(
        "/api/convert/pdf-to-word",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"

    rejected = api_client.options(
        "/api/convert/pdf-to-word",
        headers={
            "Origin": "https://example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in rejected.headers
