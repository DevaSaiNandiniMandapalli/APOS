# APOS PDF Protection Engine

**Engine:** pypdf 7.1.1
**License:** BSD-3-Clause
**Mode:** Local APOS service (`/api/security/protect`)
**UI:** `apps/apos-web/src/features/pdf-security/ProtectPdfTool.tsx`

---

## 1. What it does

Protect PDF applies real PDF Standard Security Handler encryption with
AES-256 (AESV3, revision 6). It accepts a required user/open password, an
optional owner password, and advisory permission flags.

The engine never implements "fake protection" by only setting permission bits.
A file is returned only after the output is reopened and verified as encrypted.

---

## 2. Source map

```text
apps/apos-api/app/security/pdf_ops.py       protect_pdf(), _permissions()
apps/apos-api/app/security/router.py        POST /api/security/protect
apps/apos-web/src/core/security/security-client.ts
apps/apos-web/src/core/security/security-types.ts
apps/apos-web/src/features/pdf-security/ProtectPdfTool.tsx
apps/apos-web/src/lib/tools.ts              protect-pdf status: available
```

Key implementation:

```python
writer = PdfWriter(clone_from=reader)
writer.encrypt(
    user_password=user_password,
    owner_password=owner_password or user_password,
    algorithm="AES-256",
    permissions_flag=permissions,
)
```

---

## 3. Input validation

- Only `.pdf` files accepted by the endpoint; the uploaded bytes are also
  checked by `validate_pdf_file`.
- File size is limited by `APOS_CONVERSION_MAX_BYTES` (50 MB by default).
- Page count is limited by `APOS_CONVERSION_MAX_PAGES` (300 by default).
- Passwords must be non-empty for the user password and at most 128 characters.
- Already-encrypted input is rejected with `already-encrypted`; unlock it first.
- The original file is never modified.

---

## 4. Permissions

The UI exposes:

- Allow printing.
- Allow copying text/graphics.
- Allow modification/assembly.
- Allow annotations.
- Allow form filling.

The engine sets the corresponding PDF permission bits and keeps the reserved
bits required by the specification. These are advisory PDF flags, not DRM.
Some viewers and extraction tools ignore them. The UI states this explicitly.

---

## 5. Output verification

Before returning the output, `protect_pdf()`:

1. Reopens the output with pypdf.
2. Confirms `is_encrypted` is true.
3. Confirms a blank password is rejected.
4. Confirms accessing a page without the password raises
   `FileNotDecryptedError`.
5. Confirms the user password opens the document and its pages.
6. Confirms the owner password (or user password when no owner was supplied)
   opens the document.
7. Confirms the encryption dictionary uses `/Filter /Standard`, `/V 5`, `/R 6`
   and `/CFM /AESV3`.
8. Deletes the output and returns `output-invalid` if any check fails.

This validation was exercised against the 3-page Phase 4 report fixture.

---

## 6. Password handling

- Passwords are sent only in the multipart request body to the loopback
  service, never in a URL or query string.
- Passwords are not written to browser LocalStorage, sessionStorage, IndexedDB
  or server logs.
- The form clears user, confirmation and owner password fields after the
  operation completes, whether it succeeds or fails.
- The API response contains encryption metadata, not password material.
- pytest checks responses and captured logs for password strings.

---

## 7. Verified result

From `docs/verification/phase6-tools-results.json`:

- Protected output: `encrypted=true`, `V=5`, `R=6`, `CFM=/AESV3`, 256 bits.
- Blank password: decrypt result 0 (rejected).
- User password: decrypt result 1, 3 pages.
- Source SHA-256 unchanged.
- No external network request.
- No console error.

Performance (`phase6-performance.json`): 226 ms end-to-end for a 3-page,
8,981-byte source, producing a 12,095-byte encrypted PDF.

---

## 8. Limitations

- AES-256 is the only encryption algorithm exposed; RC4 and AES-128 are not
  offered.
- The engine does not provide certificate-based encryption.
- Permission flags are not tamper-proof DRM.
- Password strength is the user's responsibility; there is no password manager.
- The service does not claim forensic erasure of temporary files or filesystem
  backups.
