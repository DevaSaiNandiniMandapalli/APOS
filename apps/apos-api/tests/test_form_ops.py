"""HTTP tests for the local form-inspection and form-fill endpoints."""

from __future__ import annotations

import io
import json
from pathlib import Path

from pypdf import PdfReader


def _upload(path: Path, name: str | None = None):
    return {
        "file": (
            name or path.name,
            path.read_bytes(),
            "application/pdf",
        )
    }


def _fields(data: bytes) -> dict:
    reader = PdfReader(io.BytesIO(data))
    return reader.get_fields() or {}


def _download(api_client, payload):
    response = api_client.get(payload["downloadUrl"])
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("application/pdf")
    return response.content


def test_form_capabilities(api_client):
    response = api_client.get("/api/forms/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["limits"]["maxFields"] == 500
    engines = {engine["id"] for engine in payload["engines"]}
    assert engines == {"inspect-forms", "fill-forms"}
    browser_only = {item["id"] for item in payload["browserOnly"]}
    assert browser_only == {"create-pdf-form", "edit-pdf-form"}


def test_inspect_form_all_field_types(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/forms/inspect",
        files=_upload(fixture_dir / "p1_3-form-all.pdf"),
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["pageCount"] == 2
    assert payload["hasForm"] is True
    assert payload["hasXFA"] is False
    assert payload["supportedCount"] == 6
    assert payload["unsupportedCount"] == 0

    fields = {field["name"]: field for field in payload["fields"]}
    assert fields["fullName"]["kind"] == "text"
    assert fields["fullName"]["value"] == "Alice Example"
    assert fields["fullName"]["required"] is True
    assert fields["fullName"]["pageNumbers"] == [1]
    assert fields["email"]["maxLength"] == 120
    assert fields["agree"]["kind"] == "checkbox"
    assert fields["agree"]["value"] is False
    assert fields["agree"]["required"] is True
    assert fields["plan"]["kind"] == "radio"
    assert fields["plan"]["value"] == "Basic"
    assert fields["plan"]["options"] == ["Basic", "Pro", "Enterprise"]
    assert fields["country"]["kind"] == "dropdown"
    assert fields["country"]["value"] == "India"
    assert fields["country"]["options"] == [
        "United States",
        "India",
        "United Kingdom",
        "Germany",
    ]
    assert fields["comments"]["multiline"] is True
    assert fields["comments"]["pageNumbers"] == [2]


def test_inspect_preserves_unsupported_fields_and_xfa(api_client, fixture_dir: Path):
    unsupported = api_client.post(
        "/api/forms/inspect",
        files=_upload(fixture_dir / "p1_3-unsupported.pdf"),
    )
    assert unsupported.status_code == 200, unsupported.text
    payload = unsupported.json()
    assert payload["supportedCount"] == 1
    assert payload["unsupportedCount"] == 2
    fields = {field["name"]: field for field in payload["fields"]}
    assert fields["interests"]["kind"] == "option-list"
    assert fields["interests"]["supported"] is False
    assert fields["resetButton"]["kind"] == "button"
    assert fields["resetButton"]["supported"] is False

    xfa = api_client.post(
        "/api/forms/inspect",
        files=_upload(fixture_dir / "p1_3-xfa.pdf"),
    )
    assert xfa.status_code == 200, xfa.text
    assert xfa.json()["hasXFA"] is True
    assert xfa.json()["fields"] == []

    no_form = api_client.post(
        "/api/forms/inspect",
        files=_upload(fixture_dir / "p1_3-no-form.pdf"),
    )
    assert no_form.status_code == 200, no_form.text
    assert no_form.json()["hasForm"] is False


def test_inspect_rejects_encrypted_and_malformed(api_client, fixture_dir: Path):
    encrypted = api_client.post(
        "/api/forms/inspect",
        files=_upload(fixture_dir / "phase7-encrypted.pdf"),
    )
    assert encrypted.status_code == 422
    assert encrypted.json()["detail"]["code"] == "encrypted-pdf"

    malformed = api_client.post(
        "/api/forms/inspect",
        files=_upload(fixture_dir / "phase4-malformed.pdf"),
    )
    assert malformed.status_code == 422
    assert malformed.json()["detail"]["code"] == "invalid-pdf"


def test_fill_form_and_download_lifecycle(api_client, fixture_dir: Path):
    source = fixture_dir / "p1_3-form-all.pdf"
    before = source.read_bytes()
    response = api_client.post(
        "/api/forms/fill",
        files=_upload(source),
        data={
            "values": json.dumps(
                {
                    "fullName": "Bob Example",
                    "email": "bob@example.com",
                    "agree": True,
                    "plan": "Pro",
                    "country": "Germany",
                    "comments": "Line one\nLine two",
                }
            )
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["summary"]["operation"] == "fill-forms"
    assert payload["summary"]["filledCount"] == 6
    assert payload["summary"]["flattened"] is False
    assert payload["summary"]["pageCount"] == 2
    assert payload["output"]["name"].endswith("-filled.pdf")

    output = _download(api_client, payload)
    reader = PdfReader(io.BytesIO(output))
    assert len(reader.pages) == 2
    fields = _fields(output)
    assert fields["fullName"].value == "Bob Example"
    assert fields["email"].value == "bob@example.com"
    assert str(fields["agree"].value) == "/Yes"
    assert str(fields["plan"].value) == "Pro"
    assert fields["country"].value == "Germany"
    assert fields["comments"].value == "Line one\nLine two"

    # Download tokens are single-use and the source is untouched.
    assert api_client.get(payload["downloadUrl"]).status_code == 404
    assert source.read_bytes() == before


def test_fill_validates_required_unknown_and_unsupported_values(
    api_client, fixture_dir: Path
):
    source = fixture_dir / "p1_3-form-all.pdf"
    missing_required = api_client.post(
        "/api/forms/fill",
        files=_upload(source),
        data={
            "values": json.dumps(
                {
                    "fullName": "",
                    "agree": False,
                    "plan": "Basic",
                    "country": "India",
                }
            )
        },
    )
    assert missing_required.status_code == 422
    assert "Required field" in missing_required.json()["detail"]["message"]

    invalid_option = api_client.post(
        "/api/forms/fill",
        files=_upload(source),
        data={
            "values": json.dumps(
                {
                    "fullName": "Bob",
                    "agree": True,
                    "plan": "Unknown",
                    "country": "India",
                }
            )
        },
    )
    assert invalid_option.status_code == 422
    assert "does not contain the option" in invalid_option.json()["detail"]["message"]

    unknown = api_client.post(
        "/api/forms/fill",
        files=_upload(source),
        data={"values": json.dumps({"missingField": "x"})},
    )
    assert unknown.status_code == 422
    assert unknown.json()["detail"]["code"] == "invalid-options"

    unsupported = api_client.post(
        "/api/forms/fill",
        files=_upload(fixture_dir / "p1_3-unsupported.pdf"),
        data={"values": json.dumps({"interests": "Design"})},
    )
    assert unsupported.status_code == 422
    assert unsupported.json()["detail"]["code"] == "unsupported-form-field"


def test_fill_rejects_xfa_no_form_and_invalid_json(api_client, fixture_dir: Path):
    xfa = api_client.post(
        "/api/forms/fill",
        files=_upload(fixture_dir / "p1_3-xfa.pdf"),
        data={"values": "{}"},
    )
    assert xfa.status_code == 422
    assert xfa.json()["detail"]["code"] == "unsupported-xfa"

    no_form = api_client.post(
        "/api/forms/fill",
        files=_upload(fixture_dir / "p1_3-no-form.pdf"),
        data={"values": "{}"},
    )
    assert no_form.status_code == 422
    assert no_form.json()["detail"]["code"] == "no-form-fields"

    invalid_json = api_client.post(
        "/api/forms/fill",
        files=_upload(fixture_dir / "p1_3-form-all.pdf"),
        data={"values": "not-json"},
    )
    assert invalid_json.status_code == 422
    assert invalid_json.json()["detail"]["code"] == "invalid-options"

    invalid_type = api_client.post(
        "/api/forms/fill",
        files=_upload(fixture_dir / "p1_3-form-all.pdf"),
        data={"values": "[]"},
    )
    assert invalid_type.status_code == 422
    assert invalid_type.json()["detail"]["code"] == "invalid-options"
