"""HTTP tests for the local page-operation endpoints."""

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


def _pages(data: bytes) -> PdfReader:
    return PdfReader(io.BytesIO(data))


def _download(api_client, payload):
    response = api_client.get(payload["downloadUrl"])
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("application/pdf")
    return response.content


def test_page_capabilities(api_client):
    response = api_client.get("/api/pages/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["limits"]["maxOutputPages"] == 500
    engines = {engine["id"] for engine in payload["engines"]}
    assert engines == {
        "delete-pages",
        "duplicate-pages",
        "add-blank-pages",
        "compress-pdf",
    }


def test_delete_pages_and_download_lifecycle(api_client, fixture_dir: Path):
    source = fixture_dir / "sample-3page.pdf"
    response = api_client.post(
        "/api/pages/delete",
        files=_upload(source),
        data={"pages": json.dumps([2])},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "local-service"
    assert payload["summary"]["pageCountBefore"] == 3
    assert payload["summary"]["pageCountAfter"] == 2
    assert payload["output"]["name"].endswith("-pages-deleted.pdf")

    output = _download(api_client, payload)
    reader = _pages(output)
    assert len(reader.pages) == 2

    # Download tokens are single-use.
    assert api_client.get(payload["downloadUrl"]).status_code == 404


def test_delete_every_page_is_rejected(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/pages/delete",
        files=_upload(fixture_dir / "sample-3page.pdf"),
        data={"pages": json.dumps([1, 2, 3])},
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "no-pages"


def test_duplicate_pages_after_each(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/pages/duplicate",
        files=_upload(fixture_dir / "sample-3page.pdf"),
        data={
            "pages": json.dumps([1]),
            "copies": "1",
            "placement": json.dumps({"mode": "after-each"}),
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["pageCountBefore"] == 3
    assert payload["summary"]["pageCountAfter"] == 4
    output = _download(api_client, payload)
    assert len(_pages(output).pages) == 4


def test_duplicate_multiple_pages_at_end(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/pages/duplicate",
        files=_upload(fixture_dir / "sample-3page.pdf"),
        data={
            "pages": json.dumps([1, 3]),
            "copies": "2",
            "placement": json.dumps({"mode": "at-end"}),
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["pageCountAfter"] == 7
    assert len(_pages(_download(api_client, payload)).pages) == 7


def test_duplicate_before_and_after_reference_page(api_client, fixture_dir: Path):
    for mode in ("before", "after"):
        response = api_client.post(
            "/api/pages/duplicate",
            files=_upload(fixture_dir / "sample-3page.pdf"),
            data={
                "pages": json.dumps([2]),
                "copies": "1",
                "placement": json.dumps({"mode": mode, "pageIndex": 1}),
            },
        )
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["summary"]["pageCountAfter"] == 4
        assert len(_pages(_download(api_client, payload)).pages) == 4


def test_add_blank_pages_at_beginning(api_client, fixture_dir: Path):
    response = api_client.post(
        "/api/pages/add-blank",
        files=_upload(fixture_dir / "sample-3page.pdf"),
        data={
            "count": "2",
            "position": json.dumps({"mode": "start"}),
            "size": "A4",
            "orientation": "landscape",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["pageCountAfter"] == 5
    reader = _pages(_download(api_client, payload))
    assert len(reader.pages) == 5
    assert round(float(reader.pages[0].mediabox.width)) == 842
    assert round(float(reader.pages[0].mediabox.height)) == 595
    assert (reader.pages[0].extract_text() or "").strip() == ""


def test_add_blank_pages_middle_and_end(api_client, fixture_dir: Path):
    for position in (
        {"mode": "before", "pageIndex": 1},
        {"mode": "after", "pageIndex": 1},
        {"mode": "end"},
    ):
        response = api_client.post(
            "/api/pages/add-blank",
            files=_upload(fixture_dir / "sample-3page.pdf"),
            data={
                "count": "1",
                "position": json.dumps(position),
                "size": "LEGAL",
                "orientation": "portrait",
            },
        )
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["summary"]["pageCountAfter"] == 4
        reader = _pages(_download(api_client, payload))
        assert len(reader.pages) == 4
        blank_index = {
            "before": 1,
            "after": 2,
            "end": 3,
        }[position["mode"]] if "pageIndex" in position else 3
        assert (reader.pages[blank_index].extract_text() or "").strip() == ""


def test_compress_pdf_reports_real_measurements(api_client, fixture_dir: Path):
    source = fixture_dir / "sample-3page.pdf"
    response = api_client.post(
        "/api/pages/compress",
        files=_upload(source),
        data={"mode": "balanced"},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    summary = payload["summary"]
    assert summary["operation"] == "compress-pdf"
    assert summary["mode"] == "balanced"
    assert summary["imageOptimization"] is False
    assert summary["pageCount"] == 3
    assert summary["originalBytes"] == source.stat().st_size
    assert summary["outputBytes"] == payload["output"]["size"]
    assert summary["bytesSaved"] == summary["originalBytes"] - summary["outputBytes"]
    assert summary["outputLarger"] is (summary["outputBytes"] > summary["originalBytes"])
    assert summary["noReduction"] is (summary["outputBytes"] >= summary["originalBytes"])

    output = _download(api_client, payload)
    assert len(output) == summary["outputBytes"]
    reader = _pages(output)
    assert len(reader.pages) == 3
    assert "page 1 of 3" in (reader.pages[0].extract_text() or "")


def test_compress_pdf_image_heavy_and_text_only_integrity(api_client, fixture_dir: Path):
    for name in ("phase4-report.pdf", "phase4-mixed.pdf"):
        source = fixture_dir / name
        response = api_client.post(
            "/api/pages/compress",
            files=_upload(source),
            data={"mode": "high"},
        )
        assert response.status_code == 200, (name, response.text)
        payload = response.json()
        output = _download(api_client, payload)
        reader = _pages(output)
        source_reader = _pages(source.read_bytes())
        assert len(reader.pages) == len(source_reader.pages)
        assert [
            (round(float(page.mediabox.width)), round(float(page.mediabox.height)))
            for page in reader.pages
        ] == [
            (round(float(page.mediabox.width)), round(float(page.mediabox.height)))
            for page in source_reader.pages
        ]
        assert (reader.pages[0].extract_text() or "").strip() != ""


def test_compress_pdf_rejects_invalid_mode_and_encrypted_file(
    api_client, fixture_dir: Path
):
    invalid = api_client.post(
        "/api/pages/compress",
        files=_upload(fixture_dir / "sample-3page.pdf"),
        data={"mode": "extreme"},
    )
    assert invalid.status_code == 422
    assert invalid.json()["detail"]["code"] == "invalid-options"

    encrypted = api_client.post(
        "/api/pages/compress",
        files=_upload(fixture_dir / "phase7-encrypted.pdf"),
        data={"mode": "balanced"},
    )
    assert encrypted.status_code == 422
    assert encrypted.json()["detail"]["code"] in {"encrypted-pdf", "invalid-pdf"}


def test_invalid_page_indexes_and_counts(api_client, fixture_dir: Path):
    cases = [
        ("/api/pages/delete", {"pages": json.dumps([0])}, "invalid-page-range"),
        ("/api/pages/delete", {"pages": json.dumps([4])}, "invalid-page-range"),
        ("/api/pages/delete", {"pages": json.dumps([])}, "no-pages"),
        (
            "/api/pages/duplicate",
            {
                "pages": json.dumps([1]),
                "copies": "0",
                "placement": json.dumps({"mode": "after-each"}),
            },
            "invalid-options",
        ),
        (
            "/api/pages/duplicate",
            {
                "pages": json.dumps([1]),
                "copies": "1",
                "placement": json.dumps({"mode": "before", "pageIndex": 9}),
            },
            "invalid-page-range",
        ),
        (
            "/api/pages/add-blank",
            {
                "count": "0",
                "position": json.dumps({"mode": "end"}),
                "size": "A4",
                "orientation": "portrait",
            },
            "invalid-options",
        ),
        (
            "/api/pages/add-blank",
            {
                "count": "1",
                "position": json.dumps({"mode": "before", "pageIndex": 9}),
                "size": "A4",
                "orientation": "portrait",
            },
            "invalid-page-range",
        ),
        (
            "/api/pages/add-blank",
            {
                "count": "1",
                "position": json.dumps({"mode": "end"}),
                "size": "TABLOID",
                "orientation": "portrait",
            },
            "invalid-options",
        ),
    ]
    for endpoint, data, code in cases:
        response = api_client.post(
            endpoint,
            files=_upload(fixture_dir / "sample-3page.pdf"),
            data=data,
        )
        assert response.status_code == 422, (endpoint, response.text)
        assert response.json()["detail"]["code"] == code, (endpoint, response.text)


def test_invalid_file_and_empty_upload(api_client, fixture_dir: Path):
    malformed = api_client.post(
        "/api/pages/delete",
        files=_upload(fixture_dir / "phase4-malformed.pdf"),
        data={"pages": json.dumps([1])},
    )
    assert malformed.status_code == 422
    assert malformed.json()["detail"]["code"] in {"invalid-pdf", "invalid-signature"}

    empty = api_client.post(
        "/api/pages/delete",
        files={"file": ("empty.pdf", b"", "application/pdf")},
        data={"pages": json.dumps([1])},
    )
    assert empty.status_code == 422
    assert empty.json()["detail"]["code"] == "empty-file"
