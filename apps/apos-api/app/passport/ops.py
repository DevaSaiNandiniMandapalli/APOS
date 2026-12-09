"""Browser-local Document Passport schema and verification helpers."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from app.conversion.errors import ConversionError

PASSPORT_VERSION = "1.0"
PASSPORT_KIND = "APOS Document Passport"
MAX_PASSPORT_JSON_BYTES = 512 * 1024


def _string(value: object, max_length: int) -> bool:
    return isinstance(value, str) and 0 < len(value) <= max_length


def validate_passport(raw: object) -> tuple[dict[str, Any] | None, list[str]]:
    errors: list[str] = []
    if not isinstance(raw, dict):
        return None, ["The passport must be a JSON object."]
    if raw.get("passportVersion") != PASSPORT_VERSION:
        errors.append(f"Unsupported passport version. Expected {PASSPORT_VERSION}.")
    if raw.get("kind") != PASSPORT_KIND:
        errors.append("The JSON is not an APOS Document Passport.")
    if not _string(raw.get("createdAt"), 64):
        errors.append("The passport creation timestamp is missing.")
    document = raw.get("document")
    if not isinstance(document, dict):
        errors.append("The passport document section is missing.")
    else:
        if not _string(document.get("name"), 1024):
            errors.append("The document name is invalid.")
        size = document.get("size")
        if isinstance(size, bool) or not isinstance(size, int) or size < 0:
            errors.append("The document size is invalid.")
        digest = document.get("sha256")
        if not isinstance(digest, str) or len(digest) != 64 or any(
            character not in "0123456789abcdefABCDEF" for character in digest
        ):
            errors.append("The SHA-256 fingerprint is invalid.")
        if not _string(document.get("format"), 32):
            errors.append("The document format is invalid.")
        if not _string(document.get("mimeType"), 128):
            errors.append("The document MIME type is invalid.")
    verification = raw.get("verification")
    if not isinstance(verification, dict):
        errors.append("The verification section is missing.")
    else:
        if verification.get("identity") != "sha256":
            errors.append("Only SHA-256 identity passports are accepted.")
        if verification.get("authenticity") != "not-evaluated":
            errors.append("This passport makes an unsupported authenticity claim.")
        if verification.get("signature") != "not-present":
            errors.append("This passport claims an unsupported signature state.")
    if errors:
        return None, errors
    return raw, []


def verify_document(path: Path, passport_json: str) -> dict[str, Any]:
    raw_text = passport_json or ""
    if len(raw_text.encode("utf-8")) > MAX_PASSPORT_JSON_BYTES:
        raise ConversionError(
            "invalid-options",
            f"Passport JSON must be at most {MAX_PASSPORT_JSON_BYTES // 1024} KB.",
        )
    try:
        raw = json.loads(raw_text)
    except json.JSONDecodeError as error:
        raise ConversionError(
            "invalid-options",
            "The passport file is not valid JSON.",
        ) from error
    passport, errors = validate_passport(raw)
    if passport is None:
        raise ConversionError(
            "invalid-options",
            f"The passport is invalid: {' '.join(errors[:3])}",
        )
    try:
        data = path.read_bytes()
    except OSError as error:
        raise ConversionError(
            "invalid-pdf",
            "The document could not be read for verification.",
        ) from error
    actual_hash = hashlib.sha256(data).hexdigest()
    expected = passport["document"]["sha256"].lower()
    hash_match = actual_hash == expected
    size_match = len(data) == passport["document"]["size"]
    return {
        "status": "match" if hash_match else "mismatch",
        "hashMatch": hash_match,
        "sizeMatch": size_match,
        "expectedSha256": expected,
        "actualSha256": actual_hash,
        "expectedSize": passport["document"]["size"],
        "actualSize": len(data),
        "expectedName": passport["document"]["name"],
        "actualName": path.name,
        "message": (
            "The document bytes match the passport fingerprint."
            if hash_match
            else "The document does not match the passport fingerprint. It was modified or is a different file."
        ),
        "authenticity": "not-evaluated",
        "identity": "sha256",
    }
