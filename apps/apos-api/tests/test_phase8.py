"""Phase 8 PDF Inspector and API Playground endpoint tests."""

from __future__ import annotations

import json
from pathlib import Path


def test_pdf_inspector_reports_structure_without_text(api_client, fixture_dir: Path):
    source = fixture_dir / "phase4-report.pdf"
    response = api_client.post(
        "/api/inspect/pdf",
        files={"file": ("report.pdf", source.read_bytes(), "application/pdf")},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    inspection = payload["inspection"]
    assert payload["mode"] == "local-service"
    assert inspection["pages"] == 3
    assert inspection["encrypted"] is False
    assert len(inspection["fonts"]) >= 1
    assert len(inspection["images"]) >= 1
    assert inspection["xrefEntries"] >= 3
    assert "APOS Quarterly Report" not in response.text
    assert "pageSizes" in inspection
    assert inspection["pageSizes"][0]["width"] > 0


def test_pdf_inspector_reports_forms_and_encryption(api_client, fixture_dir: Path):
    form = fixture_dir / "phase6-form.pdf"
    response = api_client.post(
        "/api/inspect/pdf",
        files={"file": ("form.pdf", form.read_bytes(), "application/pdf")},
    )
    assert response.status_code == 200
    inspection = response.json()["inspection"]
    assert inspection["formFields"] == 2
    assert inspection["annotations"] == 2

    encrypted = fixture_dir / "phase7-encrypted.pdf"
    locked = api_client.post(
        "/api/inspect/pdf",
        files={"file": ("locked.pdf", encrypted.read_bytes(), "application/pdf")},
    )
    assert locked.status_code == 200, locked.text
    locked_payload = locked.json()
    assert locked_payload["inspection"]["encrypted"] is True
    assert locked_payload["inspection"]["encryption"]["version"] == 5
    assert locked_payload["inspection"]["encryption"]["revision"] == 6
    assert locked_payload["inspection"]["pages"] == 0
    assert any(
        warning["code"] == "encrypted-pdf"
        for warning in locked_payload["warnings"]
    )


def test_pdf_inspector_rejects_invalid_and_neutralizes_filename(
    api_client, fixture_dir: Path
):
    bad = api_client.post(
        "/api/inspect/pdf",
        files={"file": ("fake.pdf", b"not a pdf", "application/pdf")},
    )
    assert bad.status_code == 422
    assert bad.json()["detail"]["code"] == "invalid-signature"

    wrong = api_client.post(
        "/api/inspect/pdf",
        files={"file": ("fake.txt", b"not a pdf", "text/plain")},
    )
    assert wrong.status_code == 422
    assert wrong.json()["detail"]["code"] == "unsupported-format"

    traversal = api_client.post(
        "/api/inspect/pdf",
        files={
            "file": (
                "..\\..\\evil-report.pdf",
                (fixture_dir / "phase4-report.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert traversal.status_code == 200, traversal.text
    assert "inspection" in traversal.json()


def test_dev_echo_is_bounded_and_does_not_execute(api_client):
    response = api_client.post(
        "/api/dev/echo",
        json={"hello": "world", "nested": {"value": 3}},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["received"]["json"]["hello"] == "world"
    assert payload["received"]["path"] == "/api/dev/echo"

    invalid = api_client.post(
        "/api/dev/echo",
        content=b"{not json",
        headers={"Content-Type": "application/json"},
    )
    assert invalid.status_code == 400
    assert invalid.json()["detail"]["code"] == "invalid-json"

    oversized = api_client.post(
        "/api/dev/echo",
        content=json.dumps({"data": "x" * 70_000}),
        headers={"Content-Type": "application/json"},
    )
    assert oversized.status_code == 413
    assert oversized.json()["detail"]["code"] == "body-too-large"
