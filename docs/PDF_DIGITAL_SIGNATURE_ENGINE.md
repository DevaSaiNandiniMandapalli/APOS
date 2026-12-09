# APOS PDF Digital Signature Engine

**Signing engine:** pyHanko 0.38.2 (MIT)
**PKCS#12/crypto:** cryptography 50.0.2 (Apache-2.0 OR BSD-3-Clause)
**Mode:** Local APOS service (`/api/security/sign`, `/api/security/verify-signature`)
**UI:** `apps/apos-web/src/features/pdf-security/SignPdfTool.tsx`

---

## 1. Cryptographic signing, not a visual stamp

APOS Sign PDF creates a real PKCS#7/CMS signature embedded in the PDF. A drawn
image, typed name or visual stamp is **not** treated as a digital signature.
The UI says this explicitly and no code path reports an image as a signature.

The tested output uses `sha256_rsa` with SHA-256 and covers the entire file
revision (`SignatureCoverageLevel.ENTIRE_FILE`).

---

## 2. Source map

```text
apps/apos-api/app/security/signing.py       inspect_pkcs12(), sign_pdf(),
                                            verify_signatures(), _certificate_summary()
apps/apos-api/app/security/router.py        /certificate-info, /sign,
                                            /verify-signature
apps/apos-web/src/core/security/security-client.ts
apps/apos-web/src/features/pdf-security/SignPdfTool.tsx
apps/apos-api/requirements.txt              pyhanko==0.38.2, cryptography==50.0.2
```

Signing call:

```python
signer = signers.SimpleSigner.load_pkcs12(
    pfx_file=str(pfx_path),
    passphrase=password.encode("utf-8"),
)
metadata = PdfSignatureMetadata(
    field_name=field_name, name=signer_name or None,
    reason=reason or None, location=location or None,
)
field_spec = SigFieldSpec(field_name, on_page=page_index, box=box,
                          readable_field_name="APOS Digital Signature")
signers.sign_pdf(writer, signature_meta=metadata, signer=signer,
                 new_field_spec=field_spec)
```

`IncrementalPdfFileWriter` preserves the original revision and appends the
signature revision.

---

## 3. Certificate handling

- Accepts `.pfx`, `.p12` and `.pkcs12` files up to 10 MB.
- The file signature must begin with a DER SEQUENCE byte (`0x30`).
- `pkcs12.load_key_and_certificates` checks the password and requires both a
  certificate and a private key.
- The UI shows subject, issuer, serial number, validity start/end, expired and
  not-yet-valid status, self-signed status, and signature algorithm.
- Additional certificates in the PFX are counted.
- Wrong certificate password returns `invalid-certificate-password`.
- A PFX without a private key is rejected.
- The private key and password are held only in the request/temporary
  workspace and are cleared after signing; APOS does not persist them.
- The certificate password field is cleared after signing or cancellation.

---

## 4. Signature placement

The UI supports:

- Page selection with PDF preview.
- Preset positions: bottom-right, bottom-left, top-right, top-left.
- Custom X/Y from the page's top-left and width/height in PDF points.
- Signature field name, signer name, reason and location.
- A visible signature field appearance.

The server maps top-left display coordinates to the PDF crop box and accounts
for page rotation. The preview overlay is approximate for rotated pages; the
output must be checked in a PDF viewer. The tested 3-page fixture is unrotated.

---

## 5. Validation behavior

After signing, the server reopens the output, validates the embedded signature
with pyHanko, and discards the output if no signature is found or validation
cannot run.

Product-facing results separate:

- **Intact** - the signed byte range was not changed.
- **Valid** - an intact signature that pyHanko accepts. The server deliberately
  combines `status.intact and status.valid` because pyHanko can report a
  low-level `valid` flag for a non-intact input.
- **Trusted** - the certificate chain validates against the local trust store.
  Self-signed certificates are normally **untrusted** even when cryptographically
  intact.

Warnings are shown for self-signed, expired, not-yet-valid and untrusted
certificates. A standalone signed-PDF verifier is included in the Sign
workspace.

Tamper testing changed one byte inside the signed XMP region. The verifier
reported `intact=false`, `valid=false` and no longer claimed an intact
signature.

---

## 6. Verified results

- `browser-signed.pdf`: one embedded signature, `intact=true`, `valid=true`,
  `trusted=false`, self-signed certificate, SHA-256/RSA, entire-file coverage.
- `phase6-expired.pfx` (test fixture): signing succeeds, certificate is reported
  expired, `trusted=false`, and an `expired-certificate` warning is returned.
- Wrong certificate password: `422 invalid-certificate-password`.
- Tampered signed PDF: `valid=false`, `intact=false`.
- API response and logs do not contain `testpass`.
- A single-use download token is consumed after the first download.
- No external network request.

Performance (`phase6-performance.json`): 431 ms end-to-end for a 3-page PDF,
producing a 17,164-byte signed output.

---

## 7. Limitations and unresolved infrastructure

- No timestamp authority (TSA) is configured.
- No OCSP/CRL online revocation checking; trust uses the local certificate
  store via pyHanko's default validation context.
- No PAdES B-LT/LTA profile or long-term validation archive.
- No certificate issuance, enterprise PKI, smart-card or HSM integration.
- Trust results reflect the machine running APOS, not a central authority.
- Multiple existing signatures are validated by the verify endpoint, but the
  visible signing workflow creates one signature field per run.
- The tested fixture is self-signed. A publicly trusted certificate must be
  supplied by the user to obtain `trusted=true`.
- Visible appearance uses pyHanko's field appearance; a custom handwritten
  image appearance is not part of the cryptographic signature.
