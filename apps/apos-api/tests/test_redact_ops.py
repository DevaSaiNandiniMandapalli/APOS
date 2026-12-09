"""HTTP tests for the optional local secure-redaction API."""

from __future__ import annotations

import io
import json
from pathlib import Path

import pypdfium2 as pdfium
from pypdf import PdfReader


def _upload(path: Path, name: str | None = None):
    return {
        "file": (
            name or path.name,
            path.read_bytes(),
            "application/pdf",
        )
    }


def _download(api_client, payload):
    response = api_client.get(payload["downloadUrl"])
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("application/pdf")
    return response.content


def _regions(*items):
    return json.dumps(list(items))


def _region(page=1, x=0.08, y=0.05, width=0.67, height=0.08):
    return {
        "pageNumber": page,
        "x": x,
        "y": y,
        "width": width,
        "height": height,
    }


def _assert_image_only(reader: PdfReader, page_count: int):
    assert len(reader.pages) == page_count
    assert sum(len(page.extract_text() or "") for page in reader.pages) == 0
    assert not (reader.get_fields() or {})
    assert all(not page.get("/Annots") for page in reader.pages)
    assert not list(reader.attachments.keys())
    for page in reader.pages:
        resources = page.get("/Resources")
        assert resources
        xobjects = resources.get_object().get("/XObject")
        assert xobjects
        types = [
            str(value.get_object().get("/Subtype") or "")
            for value in xobjects.get_object().values()
        ]
        assert types.count("/Image") == 1
        assert types.count("/Form") == 0


def _render_black_ratio(data: bytes, page_number: int, region: dict) -> float:
    pdf = pdfium.PdfDocument(data)
    try:
        image = pdf[page_number - 1].render(scale=2).to_pil().convert("RGB")
        width, height = image.size
        x0 = round(region["x"] * width)
        y0 = round(region["y"] * height)
        x1 = round((region["x"] + region["width"]) * width)
        y1 = round((region["y"] + region["height"]) * height)
        data = image.crop((x0, y0, x1, y1)).tobytes()
        total = max(1, len(data) // 3)
        black = sum(
            1
            for index in range(0, len(data), 3)
            if data[index] <= 8
            and data[index + 1] <= 8
            and data[index + 2] <= 8
        )
        return black / total
    finally:
        pdf.close()


def test_redact_capabilities(api_client):
    response = api_client.get("/api/redact/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["limits"]["maxPages"] == 100
    assert payload["limits"]["maxRegions"] == 500
    assert payload["limits"]["renderDpi"] == 200
    assert payload["engines"][0]["id"] == "secure-redact"
    assert payload["browserOnly"][0]["id"] == "redact-pdf-interactive-marking"


def test_redact_text_pdf_is_image_only(api_client, fixture_dir: Path):
    source = fixture_dir / "p1_4-text.pdf"
    response = api_client.post(
        "/api/redact/apply",
        files=_upload(source),
        data={
            "regions": _regions(
                _region(page=1),
                _region(page=2),
            ),
            "sanitizeMetadata": "true",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["operation"] == "secure-redact"
    assert payload["summary"]["pageCount"] == 2
    assert payload["summary"]["pagesRasterized"] == 2
    assert payload["summary"]["regionCount"] == 2
    assert payload["summary"]["outputMode"] == "image-only"
    assert payload["summary"]["sanitizedMetadata"] is True
    output = _download(api_client, payload)
    reader = PdfReader(io.BytesIO(output))
    _assert_image_only(reader, 2)
    assert not reader.metadata
    assert not any(
        marker in output
        for marker in (
            b"APOS-SECRET-ALPHA-9137",
            b"APOS-SECRET-BETA-2284",
            b"APOS-SECRET-TITLE-9137",
        )
    )
    # Download tokens are single-use.
    assert api_client.get(payload["downloadUrl"]).status_code == 404


def test_redact_mixed_forms_annotations_and_rotated_page(api_client, fixture_dir: Path):
    source = fixture_dir / "p1_4-mixed.pdf"
    region = _region(page=1)
    response = api_client.post(
        "/api/redact/apply",
        files=_upload(source),
        data={
            "regions": _regions(region),
            "sanitizeMetadata": "true",
        },
    )
    assert response.status_code == 200, response.text
    output = _download(api_client, response.json())
    reader = PdfReader(io.BytesIO(output))
    _assert_image_only(reader, 3)
    assert not reader.metadata
    # Rotated source page becomes a correctly oriented raster page.
    assert round(float(reader.pages[1].mediabox.width)) == 842
    assert round(float(reader.pages[1].mediabox.height)) == 595
    assert int(reader.pages[1].get("/Rotate") or 0) == 0
    ratio = _render_black_ratio(output, 1, region)
    assert ratio >= 0.99, ratio


def test_redact_optional_metadata_preservation(api_client, fixture_dir: Path):
    source = fixture_dir / "p1_4-text.pdf"
    response = api_client.post(
        "/api/redact/apply",
        files=_upload(source),
        data={
            "regions": _regions(_region(page=1, x=0.05, y=0.04, width=0.75, height=0.1)),
            "sanitizeMetadata": "false",
        },
    )
    assert response.status_code == 200, response.text
    output = _download(api_client, response.json())
    reader = PdfReader(io.BytesIO(output))
    _assert_image_only(reader, 2)
    metadata = reader.metadata or {}
    assert metadata.get("/Title") == "APOS-SECRET-TITLE-9137"
    assert metadata.get("/Author") == "APOS-SECRET-AUTHOR-2284"


def test_redact_rejects_invalid_regions(api_client, fixture_dir: Path):
    source = fixture_dir / "p1_4-text.pdf"
    no_regions = api_client.post(
        "/api/redact/apply",
        files=_upload(source),
        data={"regions": "[]"},
    )
    assert no_regions.status_code == 422
    assert no_regions.json()["detail"]["code"] == "invalid-options"

    bad_page = api_client.post(
        "/api/redact/apply",
        files=_upload(source),
        data={"regions": _regions(_region(page=4))},
    )
    assert bad_page.status_code == 422
    assert bad_page.json()["detail"]["code"] == "invalid-page-range"

    bad_bounds = api_client.post(
        "/api/redact/apply",
        files=_upload(source),
        data={"regions": _regions(_region(x=0.9, width=0.2))},
    )
    assert bad_bounds.status_code == 422
    assert bad_bounds.json()["detail"]["code"] == "invalid-options"


def test_redact_rejects_encrypted_malformed_and_xfa(api_client, fixture_dir: Path):
    encrypted = api_client.post(
        "/api/redact/apply",
        files=_upload(fixture_dir / "phase7-encrypted.pdf"),
        data={"regions": _regions(_region())},
    )
    assert encrypted.status_code == 422
    assert encrypted.json()["detail"]["code"] == "encrypted-pdf"

    malformed = api_client.post(
        "/api/redact/apply",
        files=_upload(fixture_dir / "phase4-malformed.pdf"),
        data={"regions": _regions(_region())},
    )
    assert malformed.status_code == 422

    xfa = api_client.post(
        "/api/redact/apply",
        files=_upload(fixture_dir / "p1_3-xfa.pdf"),
        data={"regions": _regions(_region())},
    )
    assert xfa.status_code == 422
    assert xfa.json()["detail"]["code"] == "unsupported-xfa"
