"""PKCS#12 certificate inspection, cryptographic signing and validation.

Signing uses pyHanko's in-process PDF signer. Passwords and private keys are
never logged, placed in URLs, persisted or sent to an external service.
"""

from __future__ import annotations

import io
from datetime import datetime, timezone
from pathlib import Path

from cryptography.hazmat.primitives.serialization import pkcs12
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign import signers
from pyhanko.sign.fields import SigFieldSpec
from pyhanko.sign.signers import PdfSignatureMetadata
from pyhanko.sign.validation import validate_pdf_signature
from pypdf import PdfReader

from app.conversion.errors import ConversionError, ConversionResult, ConversionWarning


def _certificate_summary(cert) -> dict:
    now = datetime.now(timezone.utc)
    if hasattr(cert, "not_valid_before_utc"):
        not_before = cert.not_valid_before_utc
        not_after = cert.not_valid_after_utc
        subject = cert.subject.rfc4514_string()
        issuer = cert.issuer.rfc4514_string()
        serial = format(cert.serial_number, "X")
        self_signed = cert.subject == cert.issuer
        signature_algorithm = cert.signature_algorithm_oid._name
    else:
        # pyHanko returns an asn1crypto certificate in validation statuses.
        not_before = cert.not_valid_before
        not_after = cert.not_valid_after
        if not_before.tzinfo is None:
            not_before = not_before.replace(tzinfo=timezone.utc)
        if not_after.tzinfo is None:
            not_after = not_after.replace(tzinfo=timezone.utc)
        subject = cert.subject.human_friendly
        issuer = cert.issuer.human_friendly
        serial = format(int(cert.serial_number), "X")
        self_signed = subject == issuer
        signature_algorithm = str(
            cert["signature_algorithm"]["algorithm"].native
        )
    return {
        "subject": subject,
        "issuer": issuer,
        "serialNumber": serial,
        "notBefore": not_before.isoformat(),
        "notAfter": not_after.isoformat(),
        "expired": now > not_after,
        "notYetValid": now < not_before,
        "selfSigned": self_signed,
        "signatureAlgorithm": signature_algorithm,
    }


def inspect_pkcs12(path: Path, password: str) -> dict:
    try:
        data = path.read_bytes()
        key, cert, additional = pkcs12.load_key_and_certificates(
            data,
            password.encode("utf-8") if password else None,
        )
    except Exception as error:  # noqa: BLE001 - never echo password material
        raise ConversionError(
            "invalid-certificate-password",
            "The certificate password is incorrect, or the file is not a valid PKCS#12 certificate.",
        ) from error
    if key is None or cert is None:
        raise ConversionError(
            "missing-private-key",
            "This PKCS#12 file does not contain both a certificate and a private key.",
        )
    summary = _certificate_summary(cert)
    summary["additionalCertificates"] = len(additional or [])
    summary["hasPrivateKey"] = True
    return summary


def _display_box_to_pdf(page, box: dict) -> tuple[float, float, float, float]:
    crop = page.cropbox
    rotation = int(page.rotation or 0) % 360
    crop_width = float(crop.width)
    crop_height = float(crop.height)
    left = float(crop.left)
    bottom = float(crop.bottom)
    x = float(box.get("x", 40))
    y = float(box.get("y", 40))
    width = max(20.0, float(box.get("width", 200)))
    height = max(20.0, float(box.get("height", 70)))

    def point(px: float, py: float) -> tuple[float, float]:
        if rotation == 90:
            return left + py, bottom + px
        if rotation == 180:
            return left + crop_width - px, bottom + crop_height - py
        if rotation == 270:
            return left + crop_height - py, bottom + crop_width - px
        return left + px, bottom + crop_height - py

    corners = [point(x, y), point(x + width, y + height)]
    x0 = min(corners[0][0], corners[1][0])
    y0 = min(corners[0][1], corners[1][1])
    x1 = max(corners[0][0], corners[1][0])
    y1 = max(corners[0][1], corners[1][1])
    # Keep the signature field inside the page box.
    x0 = max(left + 2, min(x0, left + crop_width - 20))
    y0 = max(bottom + 2, min(y0, bottom + crop_height - 20))
    x1 = max(x0 + 20, min(x1, left + crop_width - 2))
    y1 = max(y0 + 20, min(y1, bottom + crop_height - 2))
    return x0, y0, x1, y1


def sign_pdf(
    input_path: Path,
    output_path: Path,
    pfx_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    password = str(options.get("certificate_password") or "")
    if not password:
        raise ConversionError(
            "invalid-options",
            "Enter the PKCS#12 certificate password.",
        )
    try:
        signer = signers.SimpleSigner.load_pkcs12(
            pfx_file=str(pfx_path),
            passphrase=password.encode("utf-8"),
        )
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-certificate-password",
            "The certificate password is incorrect, or the private key could not be loaded.",
        ) from error
    if signer is None:
        raise ConversionError(
            "invalid-certificate-password",
            "The certificate password is incorrect, or the private key could not be loaded.",
        )

    reader = PdfReader(str(input_path), strict=False)
    if reader.is_encrypted:
        raise ConversionError(
            "encrypted-pdf",
            "This PDF is encrypted. Unlock it before signing.",
        )
    page_count = len(reader.pages)
    if page_count == 0:
        raise ConversionError("no-pages", "This PDF has no pages.")
    page_index = int(options.get("page", 0))
    if page_index < 0 or page_index >= page_count:
        raise ConversionError(
            "invalid-page-range",
            f"Signature page {page_index + 1} is outside this PDF.",
        )
    source_page = reader.pages[page_index]
    box = _display_box_to_pdf(source_page, options.get("box") or {})
    field_name = str(options.get("field_name") or "Signature1")[:80] or "Signature1"
    reason = str(options.get("reason") or "")[:500]
    location = str(options.get("location") or "")[:200]
    signer_name = str(options.get("signer_name") or "")[:200]

    metadata = PdfSignatureMetadata(
        field_name=field_name,
        name=signer_name or None,
        reason=reason or None,
        location=location or None,
    )
    field_spec = SigFieldSpec(
        field_name,
        on_page=page_index,
        box=box,
        readable_field_name="APOS Digital Signature",
    )
    try:
        with input_path.open("rb") as input_stream:
            writer = IncrementalPdfFileWriter(input_stream)
            result = signers.sign_pdf(
                writer,
                signature_meta=metadata,
                signer=signer,
                new_field_spec=field_spec,
            )
            output_path.write_bytes(result.getvalue())
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "signing-failed",
            "The PDF could not be cryptographically signed.",
        ) from error

    try:
        with output_path.open("rb") as signed_stream:
            signed = PdfFileReader(signed_stream)
            signatures = signed.embedded_signatures
            if len(signatures) == 0:
                raise ValueError("no embedded signature")
            status = validate_pdf_signature(signatures[0])
            certificate = status.signing_cert
            cert_summary = _certificate_summary(certificate)
            valid = bool(status.intact and status.valid)
            trusted = bool(status.trusted)
    except Exception as error:  # noqa: BLE001
        output_path.unlink(missing_ok=True)
        raise ConversionError(
            "signature-validation-failed",
            "The signed PDF was created but its cryptographic signature could not be validated, so it was discarded.",
            status_code=500,
        ) from error

    warnings = [
        ConversionWarning(
            "cryptographic-signature",
            "This is a real cryptographic PDF signature. It is not an image or a visual stamp.",
        )
    ]
    if cert_summary["selfSigned"]:
        warnings.append(
            ConversionWarning(
                "self-signed",
                "The signing certificate is self-signed; viewers will report it as untrusted unless its certificate is explicitly trusted.",
            )
        )
    if cert_summary["expired"]:
        warnings.append(
            ConversionWarning(
                "expired-certificate",
                "The signing certificate is expired. The signature may still be cryptographically intact, but trust validation will warn.",
            )
        )
    if not trusted:
        warnings.append(
            ConversionWarning(
                "untrusted-certificate",
                "The certificate chain is not trusted by the default local trust store.",
            )
        )

    return ConversionResult(
        summary={
            "signed": True,
            "signatureField": field_name,
            "page": page_index + 1,
            "intact": bool(status.intact),
            "valid": valid,
            "trusted": trusted,
            "signatureSummary": status.summary(),
            "signatureMechanism": status.pkcs7_signature_mechanism,
            "digestAlgorithm": status.md_algorithm,
            "certificate": cert_summary,
            "pages": page_count,
            "outputBytes": output_path.stat().st_size,
        },
        warnings=warnings,
    )


def _status_payload(status) -> dict:
    cert = status.signing_cert
    cert_info = _certificate_summary(cert)
    trust_problems = []
    indicators = getattr(status, "trust_problem_indic", None)
    if indicators:
        try:
            trust_problems = [str(item) for item in indicators]
        except TypeError:
            trust_problems = [str(indicators)]
    return {
        "intact": bool(status.intact),
        # ``status.valid`` can still be true for some cryptographically broken
        # inputs, so the product-facing validity result requires both.
        "valid": bool(status.intact and status.valid),
        "trusted": bool(status.trusted),
        "summary": status.summary(),
        "modificationLevel": str(status.modification_level),
        "docmdpOk": status.docmdp_ok,
        "coverage": str(status.coverage),
        "signatureMechanism": status.pkcs7_signature_mechanism,
        "digestAlgorithm": status.md_algorithm,
        "certificate": cert_info,
        "trustProblems": trust_problems,
    }


def verify_signatures(path: Path) -> dict:
    try:
        with path.open("rb") as stream:
            reader = PdfFileReader(stream)
            signatures = reader.embedded_signatures
            if len(signatures) == 0:
                raise ConversionError(
                    "no-signatures",
                    "No embedded PDF signatures were found.",
                )
            results = []
            for signature in signatures:
                try:
                    results.append(
                        _status_payload(validate_pdf_signature(signature))
                    )
                except Exception as error:  # noqa: BLE001
                    results.append(
                        {
                            "intact": False,
                            "valid": False,
                            "trusted": False,
                            "summary": f"Signature validation failed: {type(error).__name__}",
                            "certificate": None,
                        }
                    )
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "invalid-pdf",
            "This file could not be read as a PDF.",
        ) from error
    warnings = []
    if any(not item.get("intact") for item in results):
        warnings.append(
            ConversionWarning(
                "signature-tampered",
                "At least one signature is not intact; the signed content may have been modified.",
            )
        )
    if any(not item.get("trusted") for item in results):
        warnings.append(
            ConversionWarning(
                "untrusted-certificate",
                "At least one signing certificate is not trusted by the default local trust store.",
            )
        )
    return {
        "signatureCount": len(results),
        "valid": all(item["intact"] and item["valid"] for item in results),
        "trusted": all(item["trusted"] for item in results),
        "signatures": results,
        "warnings": [
            {"code": warning.code, "message": warning.message}
            for warning in warnings
        ],
    }
