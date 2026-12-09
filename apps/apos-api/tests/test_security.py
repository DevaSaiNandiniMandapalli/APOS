"""Real Phase 6 security, repair, optimization, flattening and signing tests."""

from __future__ import annotations

import json
from pathlib import Path

from pypdf import PdfReader


def _post_pdf(client, endpoint: str, name: str, data: bytes, options: dict | None = None):
    return client.post(
        f"/api/security/{endpoint}",
        files={"file": (name, data, "application/pdf")},
        data={"options": json.dumps(options or {})},
    )


def _download(client, payload: dict) -> bytes:
    response = client.get(payload["downloadUrl"])
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.content


def test_security_capabilities_are_honest(api_client):
    response = api_client.get("/api/security/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "local-service"
    engines = {engine["id"]: engine for engine in payload["engines"]}
    assert engines["protect-pdf"]["engine"].startswith("pypdf")
    assert engines["sign-pdf"]["cryptographic"] is True
    assert engines["optimize-pdf"]["lossyEnabled"] is False
    assert engines["flatten-pdf"]["annotationFlattening"] is False
    assert engines["flatten-pdf"]["rasterization"] is False


def test_protect_and_unlock_roundtrip(api_client, fixture_dir: Path, tmp_path: Path):
    source = fixture_dir / "phase4-report.pdf"
    protected_response = _post_pdf(
        api_client,
        "protect",
        "report.pdf",
        source.read_bytes(),
        {
            "user_password": "user-secret",
            "owner_password": "owner-secret",
            "allow_print": True,
            "allow_copy": False,
            "allow_modify": False,
            "allow_annotations": False,
            "allow_forms": True,
        },
    )
    assert protected_response.status_code == 200, protected_response.text
    assert "user-secret" not in protected_response.text
    assert "owner-secret" not in protected_response.text
    payload = protected_response.json()
    assert payload["summary"]["encryption"] == "AES-256 (AESV3, R6)"
    assert payload["summary"]["keyLength"] == 256
    assert payload["summary"]["permissions"]["copy"] is False

    protected_bytes = _download(api_client, payload)
    assert api_client.get(payload["downloadUrl"]).status_code == 404
    protected_path = tmp_path / "protected.pdf"
    protected_path.write_bytes(protected_bytes)
    reader = PdfReader(str(protected_path))
    assert reader.is_encrypted is True
    assert reader.decrypt("") == 0
    assert reader.decrypt("wrong") == 0
    assert reader.decrypt("user-secret") == 1
    assert len(reader.pages) == 3
    encryption = reader.trailer["/Encrypt"]
    encryption = encryption.get_object()
    assert int(encryption["/V"]) == 5
    assert int(encryption["/R"]) == 6
    assert encryption["/CF"]["/StdCF"]["/CFM"] == "/AESV3"

    wrong = _post_pdf(
        api_client,
        "unlock",
        "protected.pdf",
        protected_bytes,
        {"password": "not-the-password"},
    )
    assert wrong.status_code == 422
    assert wrong.json()["detail"]["code"] == "incorrect-password"

    unlocked_response = _post_pdf(
        api_client,
        "unlock",
        "protected.pdf",
        protected_bytes,
        {"password": "user-secret"},
    )
    assert unlocked_response.status_code == 200, unlocked_response.text
    unlocked_payload = unlocked_response.json()
    assert unlocked_payload["summary"]["encryptionRemoved"] is True
    assert unlocked_payload["summary"]["passwordType"] == "user"
    unlocked_bytes = _download(api_client, unlocked_payload)
    unlocked_path = tmp_path / "unlocked.pdf"
    unlocked_path.write_bytes(unlocked_bytes)
    unlocked = PdfReader(str(unlocked_path))
    assert unlocked.is_encrypted is False
    assert len(unlocked.pages) == 3
    assert "APOS Quarterly Report" in (unlocked.pages[0].extract_text() or "")

    owner_response = _post_pdf(
        api_client,
        "unlock",
        "protected.pdf",
        protected_bytes,
        {"password": "owner-secret"},
    )
    assert owner_response.status_code == 200, owner_response.text
    assert owner_response.json()["summary"]["passwordType"] == "owner"


def test_unlock_rejects_unencrypted_input(api_client, fixture_dir: Path):
    response = _post_pdf(
        api_client,
        "unlock",
        "report.pdf",
        (fixture_dir / "phase4-report.pdf").read_bytes(),
        {"password": "anything"},
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "not-encrypted"


def test_repair_damaged_xref_and_reject_unrecoverable(
    api_client, fixture_dir: Path, tmp_path: Path
):
    damaged = fixture_dir / "phase6-damaged-xref.pdf"
    response = _post_pdf(api_client, "repair", "damaged.pdf", damaged.read_bytes())
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["pagesBefore"] == 3
    assert payload["summary"]["pagesAfter"] == 3
    assert payload["summary"]["structureRebuilt"] is True
    assert "invalid-startxref" in payload["summary"]["errorsDetected"]
    repaired = _download(api_client, payload)
    repaired_path = tmp_path / "repaired.pdf"
    repaired_path.write_bytes(repaired)
    assert len(PdfReader(str(repaired_path)).pages) == 3

    broken = _post_pdf(
        api_client,
        "repair",
        "broken.pdf",
        (fixture_dir / "phase6-unrecoverable.pdf").read_bytes(),
    )
    assert broken.status_code == 422
    assert broken.json()["detail"]["code"] in {
        "invalid-file-signature",
        "invalid-pdf",
        "unrecoverable-pdf",
    }


def test_optimize_reports_real_bytes(api_client, fixture_dir: Path):
    source = fixture_dir / "phase4-report.pdf"
    response = _post_pdf(
        api_client,
        "optimize",
        "report.pdf",
        source.read_bytes(),
        {"profile": "compact"},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    summary = payload["summary"]
    output = _download(api_client, payload)
    assert summary["originalBytes"] == source.stat().st_size
    assert summary["outputBytes"] == len(output)
    assert summary["pages"] == 3
    assert summary["outputLarger"] == (len(output) > source.stat().st_size)
    assert summary["lossy"] is False
    assert isinstance(summary["imagesDetected"], int)
    assert isinstance(summary["uncompressedContentStreams"], int)
    assert summary["objectDeduplication"] is True

    unsupported = _post_pdf(
        api_client,
        "optimize",
        "report.pdf",
        source.read_bytes(),
        {"profile": "balanced"},
    )
    assert unsupported.status_code == 422
    assert unsupported.json()["detail"]["code"] == "invalid-options"


def test_flatten_forms_only(api_client, fixture_dir: Path, tmp_path: Path):
    source = fixture_dir / "phase6-form.pdf"
    response = _post_pdf(api_client, "flatten", "form.pdf", source.read_bytes())
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["fieldsDetected"] == 2
    assert payload["summary"]["fieldsFlattened"] == 2
    assert payload["summary"]["rasterized"] is False
    flattened = _download(api_client, payload)
    flattened_path = tmp_path / "flattened.pdf"
    flattened_path.write_bytes(flattened)
    reader = PdfReader(str(flattened_path))
    assert reader.get_fields() in (None, {})
    assert "Alice Example" in (reader.pages[0].extract_text() or "")

    no_form = _post_pdf(
        api_client,
        "flatten",
        "report.pdf",
        (fixture_dir / "phase4-report.pdf").read_bytes(),
    )
    assert no_form.status_code == 422
    assert no_form.json()["detail"]["code"] == "no-form-fields"


def test_flatten_preserves_non_widget_annotations(
    api_client, fixture_dir: Path, tmp_path: Path
):
    from pypdf import PdfWriter
    from pypdf.annotations import Link

    reader = PdfReader(str(fixture_dir / "phase6-form.pdf"))
    writer = PdfWriter(clone_from=reader)
    writer.add_annotation(
        0, Link(rect=(40, 40, 200, 80), url="https://example.com/apos")
    )
    annotated_path = tmp_path / "form-with-link.pdf"
    with annotated_path.open("wb") as handle:
        writer.write(handle)

    response = _post_pdf(
        api_client, "flatten", "form-with-link.pdf", annotated_path.read_bytes()
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["annotationsRemaining"] == 1
    assert payload["summary"]["annotationTypes"]["/Link"] == 1
    warnings = {warning["code"] for warning in payload["warnings"]}
    assert "annotations-preserved" in warnings
    output = _download(api_client, payload)
    output_path = tmp_path / "flattened-with-link.pdf"
    output_path.write_bytes(output)
    types = [
        str(annot.get_object()["/Subtype"])
        for annot in PdfReader(str(output_path)).pages[0].get("/Annots", [])
    ]
    assert types == ["/Link"]


def test_certificate_inspection_and_signing(api_client, fixture_dir: Path, tmp_path: Path):
    cert = fixture_dir / "phase6-test.pfx"

    wrong_password = api_client.post(
        "/api/security/certificate-info",
        files={"certificate": ("test.pfx", cert.read_bytes(), "application/x-pkcs12")},
        data={"options": json.dumps({"certificate_password": "wrong"})},
    )
    assert wrong_password.status_code == 422
    assert wrong_password.json()["detail"]["code"] == "invalid-certificate-password"

    inspected = api_client.post(
        "/api/security/certificate-info",
        files={"certificate": ("test.pfx", cert.read_bytes(), "application/x-pkcs12")},
        data={"options": json.dumps({"certificate_password": "testpass"})},
    )
    assert inspected.status_code == 200, inspected.text
    certificate = inspected.json()["certificate"]
    assert "APOS Test Signer" in certificate["subject"]
    assert certificate["selfSigned"] is True
    assert certificate["hasPrivateKey"] is True

    source = fixture_dir / "phase4-report.pdf"
    signed_response = api_client.post(
        "/api/security/sign",
        files={
            "file": ("report.pdf", source.read_bytes(), "application/pdf"),
            "certificate": ("test.pfx", cert.read_bytes(), "application/x-pkcs12"),
        },
        data={
            "options": json.dumps(
                {
                    "certificate_password": "testpass",
                    "page": 0,
                    "box": {"x": 40, "y": 40, "width": 220, "height": 80},
                    "signer_name": "APOS QA",
                    "reason": "Automated verification",
                    "location": "Local APOS",
                    "field_name": "Signature1",
                }
            )
        },
    )
    assert signed_response.status_code == 200, signed_response.text
    assert "testpass" not in signed_response.text
    payload = signed_response.json()
    assert payload["summary"]["signed"] is True
    assert payload["summary"]["intact"] is True
    assert payload["summary"]["valid"] is True
    assert payload["summary"]["trusted"] is False
    assert payload["summary"]["certificate"]["selfSigned"] is True
    signed_bytes = _download(api_client, payload)
    assert api_client.get(payload["downloadUrl"]).status_code == 404
    signed_path = tmp_path / "signed.pdf"
    signed_path.write_bytes(signed_bytes)

    verification = api_client.post(
        "/api/security/verify-signature",
        files={"file": ("signed.pdf", signed_bytes, "application/pdf")},
    )
    assert verification.status_code == 200, verification.text
    report = verification.json()
    assert report["signatureCount"] == 1
    assert report["valid"] is True
    assert report["trusted"] is False
    assert report["signatures"][0]["intact"] is True
    assert report["signatures"][0]["certificate"]["selfSigned"] is True

    tampered = bytearray(signed_bytes)
    marker = tampered.find(b"APOS", 10_000)
    assert marker > 0
    tampered[marker + 3] = ord("T")
    tamper_response = api_client.post(
        "/api/security/verify-signature",
        files={"file": ("tampered.pdf", bytes(tampered), "application/pdf")},
    )
    assert tamper_response.status_code == 200, tamper_response.text
    tamper_report = tamper_response.json()
    assert tamper_report["valid"] is False
    assert tamper_report["signatures"][0]["intact"] is False

    # Flattening a signed PDF is refused: /Sig fields are not flattened and
    # must not be deleted silently.
    flatten_signed = _post_pdf(
        api_client, "flatten", "signed.pdf", signed_bytes
    )
    assert flatten_signed.status_code == 422
    assert flatten_signed.json()["detail"]["code"] == "unsupported-form-fields"


def test_sign_with_expired_certificate_is_honest(
    api_client, fixture_dir: Path
):
    cert = fixture_dir / "phase6-expired.pfx"
    response = api_client.post(
        "/api/security/sign",
        files={
            "file": (
                "report.pdf",
                (fixture_dir / "phase4-report.pdf").read_bytes(),
                "application/pdf",
            ),
            "certificate": ("expired.pfx", cert.read_bytes(), "application/x-pkcs12"),
        },
        data={
            "options": json.dumps(
                {
                    "certificate_password": "testpass",
                    "page": 0,
                    "box": {"x": 40, "y": 40, "width": 200, "height": 70},
                    "signer_name": "Expired QA",
                }
            )
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["summary"]["intact"] is True
    assert payload["summary"]["trusted"] is False
    assert payload["summary"]["certificate"]["expired"] is True
    warnings = {warning["code"] for warning in payload["warnings"]}
    assert "expired-certificate" in warnings
    assert "self-signed" in warnings


def test_sign_rejects_wrong_certificate_password(api_client, fixture_dir: Path):
    cert = fixture_dir / "phase6-test.pfx"
    response = api_client.post(
        "/api/security/sign",
        files={
            "file": (
                "report.pdf",
                (fixture_dir / "phase4-report.pdf").read_bytes(),
                "application/pdf",
            ),
            "certificate": ("test.pfx", cert.read_bytes(), "application/x-pkcs12"),
        },
        data={
            "options": json.dumps(
                {
                    "certificate_password": "wrong",
                    "page": 0,
                    "box": {"x": 40, "y": 40, "width": 200, "height": 70},
                }
            )
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "invalid-certificate-password"


def test_protect_rejects_existing_encryption(
    api_client, fixture_dir: Path, tmp_path: Path
):
    source = fixture_dir / "phase4-report.pdf"
    protected = _post_pdf(
        api_client,
        "protect",
        "report.pdf",
        source.read_bytes(),
        {"user_password": "first-pass"},
    )
    assert protected.status_code == 200
    protected_bytes = _download(api_client, protected.json())
    again = _post_pdf(
        api_client,
        "protect",
        "protected.pdf",
        protected_bytes,
        {"user_password": "second-pass"},
    )
    assert again.status_code == 422
    assert again.json()["detail"]["code"] in {"encrypted-pdf", "already-encrypted"}


def test_password_material_is_not_logged(
    api_client, fixture_dir: Path, caplog
):
    import logging

    caplog.set_level(logging.DEBUG)
    response = _post_pdf(
        api_client,
        "protect",
        "report.pdf",
        (fixture_dir / "phase4-report.pdf").read_bytes(),
        {
            "user_password": "never-log-this-user-secret",
            "owner_password": "never-log-this-owner-secret",
        },
    )
    assert response.status_code == 200
    assert "never-log-this-user-secret" not in caplog.text
    assert "never-log-this-owner-secret" not in caplog.text
