"""HTTP tests for the optional local Document Passport verification API."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path


def _upload(path: Path, name: str | None = None):
    return {
        "file": (
            name or path.name,
            path.read_bytes(),
            "application/octet-stream",
        )
    }


def _passport(data: bytes, name: str = "document.bin") -> dict:
    return {
        "passportVersion": "1.0",
        "kind": "APOS Document Passport",
        "createdAt": "2026-11-25T00:00:00.000Z",
        "document": {
            "name": name,
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "format": "TXT",
            "mimeType": "text/plain",
        },
        "processing": {
            "mode": "browser-local",
            "tool": "document-passport",
            "engine": "Web Crypto SHA-256 · pdf-lib",
            "sourceFileUnmodified": True,
        },
        "verification": {
            "identity": "sha256",
            "authenticity": "not-evaluated",
            "signature": "not-present",
            "note": "A matching SHA-256 fingerprint proves byte identity only.",
        },
    }


def test_passport_capabilities(api_client):
    response = api_client.get("/api/passport/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["verification"]["identity"] == "sha256"
    assert payload["verification"]["authenticity"] == "not-evaluated"
    assert payload["verification"]["signature"] == "not-present"


def test_passport_match_and_mismatch(api_client, tmp_path: Path):
    source = tmp_path / "document.txt"
    data = b"APOS passport integration document"
    source.write_bytes(data)
    passport = _passport(data)

    match = api_client.post(
        "/api/passport/verify",
        files=_upload(source),
        data={"passport": json.dumps(passport)},
    )
    assert match.status_code == 200, match.text
    result = match.json()["result"]
    assert result["status"] == "match"
    assert result["hashMatch"] is True
    assert result["sizeMatch"] is True
    assert result["authenticity"] == "not-evaluated"
    assert result["actualSha256"] == passport["document"]["sha256"]

    source.write_bytes(data + b" modified")
    mismatch = api_client.post(
        "/api/passport/verify",
        files=_upload(source),
        data={"passport": json.dumps(passport)},
    )
    assert mismatch.status_code == 200, mismatch.text
    assert mismatch.json()["result"]["status"] == "mismatch"
    assert mismatch.json()["result"]["hashMatch"] is False


def test_passport_rejects_malformed_and_tampered_schema(api_client, tmp_path: Path):
    source = tmp_path / "document.txt"
    data = b"APOS passport schema test"
    source.write_bytes(data)
    malformed = api_client.post(
        "/api/passport/verify",
        files=_upload(source),
        data={"passport": "{not-json"},
    )
    assert malformed.status_code == 422
    assert malformed.json()["detail"]["code"] == "invalid-options"

    passport = _passport(data)
    passport["verification"]["authenticity"] = "verified"
    tampered = api_client.post(
        "/api/passport/verify",
        files=_upload(source),
        data={"passport": json.dumps(passport)},
    )
    assert tampered.status_code == 422
    assert tampered.json()["detail"]["code"] == "invalid-options"

    passport = _passport(data)
    passport["document"]["sha256"] = "not-a-valid-hash"
    invalid_hash = api_client.post(
        "/api/passport/verify",
        files=_upload(source),
        data={"passport": json.dumps(passport)},
    )
    assert invalid_hash.status_code == 422
    assert invalid_hash.json()["detail"]["code"] == "invalid-options"
