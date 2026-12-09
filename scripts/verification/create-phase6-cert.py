#!/usr/bin/env python
"""Create the Phase 6 PKCS#12 certificate and scanned PDF fixtures.

The certificate is self-signed and intended only for APOS verification tests.
Its password is ``testpass``. It must never be used for production signing.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / ".apos" / "fixtures"
FIXTURES.mkdir(parents=True, exist_ok=True)


def write_certificate(
    name: str,
    *,
    expired: bool = False,
    common_name: str = "APOS Test Signer",
) -> None:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name(
        [
            x509.NameAttribute(NameOID.COMMON_NAME, common_name),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "APOS QA"),
            x509.NameAttribute(NameOID.COUNTRY_NAME, "US"),
        ]
    )
    now = datetime.now(timezone.utc)
    if expired:
        not_before = now - timedelta(days=400)
        not_after = now - timedelta(days=35)
    else:
        not_before = now - timedelta(days=1)
        not_after = now + timedelta(days=365)
    certificate = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(not_before)
        .not_valid_after(not_after)
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .sign(key, hashes.SHA256())
    )
    pfx = pkcs12.serialize_key_and_certificates(
        b"APOS Test Signer",
        key,
        certificate,
        None,
        serialization.BestAvailableEncryption(b"testpass"),
    )
    (FIXTURES / name).write_bytes(pfx)
    if not expired:
        (FIXTURES / "phase6-test-cert.pem").write_bytes(
            certificate.public_bytes(serialization.Encoding.PEM)
        )


def create_certificate() -> None:
    write_certificate("phase6-test.pfx")
    write_certificate(
        "phase6-expired.pfx", expired=True, common_name="APOS Expired Test Signer"
    )


def create_scan() -> None:
    image = Image.new("RGB", (1400, 500), "white")
    draw = ImageDraw.Draw(image)
    font_path = Path("C:/Windows/Fonts/arial.ttf")
    font = (
        ImageFont.truetype(str(font_path), 84)
        if font_path.is_file()
        else ImageFont.load_default()
    )
    draw.text((70, 80), "APOS OCR TEST 2026", fill="black", font=font)
    draw.text((70, 220), "Searchable local document", fill="black", font=font)
    draw.text((70, 360), "Reference line three", fill="black", font=font)
    image.save(FIXTURES / "phase6-scan.png", "PNG")
    image.save(FIXTURES / "phase6-scan.pdf", "PDF", resolution=150.0)

    second = Image.new("RGB", (1400, 500), "white")
    draw_second = ImageDraw.Draw(second)
    draw_second.text((70, 190), "APOS OCR PAGE TWO", fill="black", font=font)
    image.save(
        FIXTURES / "phase6-scan-2page.pdf",
        "PDF",
        resolution=150.0,
        save_all=True,
        append_images=[second],
    )


create_certificate()
create_scan()
print("Phase 6 certificate and scanned PDF fixtures written to", FIXTURES)
