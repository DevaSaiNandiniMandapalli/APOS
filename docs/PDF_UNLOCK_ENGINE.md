# APOS PDF Unlock Engine

**Engine:** pypdf 7.1.1
**License:** BSD-3-Clause
**Mode:** Local APOS service (`/api/security/unlock`)
**UI:** `apps/apos-web/src/features/pdf-security/UnlockPdfTool.tsx`

---

## 1. Purpose and boundary

Unlock PDF removes encryption from a document only when the supplied password
is accepted by the PDF's own encryption dictionary. It is authorized
decryption.

It does **not** crack, guess, brute-force, dictionary-attack or bypass PDF
passwords. There is no external unlock service and no hidden upload.

---

## 2. Source map

```text
apps/apos-api/app/security/pdf_ops.py       unlock_pdf()
apps/apos-api/app/security/router.py        POST /api/security/unlock
apps/apos-web/src/features/pdf-security/UnlockPdfTool.tsx
apps/apos-web/src/lib/tools.ts              unlock-pdf status: available
```

Flow:

```python
reader = PdfReader(str(input_path), strict=False)
if not reader.is_encrypted:
    raise ConversionError("not-encrypted", ...)
password_type = reader.decrypt(password)
if password_type == 0:
    raise ConversionError("incorrect-password", ...)
writer = PdfWriter(clone_from=reader)
writer.write(output_path)
```

pypdf returns `1` for user-password access and `2` for owner-password access.
The result is reported as `passwordType: "user"` or `"owner"`.

---

## 3. Validation

Input handling:

- `.pdf` extension and PDF signature validation.
- 50 MB and 300-page service limits.
- Unencrypted input returns `not-encrypted`; it is not copied and called
  "unlocked".
- Wrong password returns `incorrect-password`.

Output verification:

1. Reopen the output.
2. Confirm `is_encrypted` is false.
3. Confirm the page count is unchanged.
4. Delete the output and return `output-invalid` if either check fails.

The encrypted fixture was created by APOS Protect with AES-256, then unlocked
with the user password. The test also opens the result and extracts the
`APOS Quarterly Report` heading. A separate owner-password unlock asserts
`passwordType: "owner"`.

---

## 4. What is preserved

pypdf clones the decrypted document graph, preserving pages, page boxes,
rotations and extractable text for the tested fixtures. Phase 6 does not claim
pixel-identical preservation for every possible PDF feature, embedded font
program, JavaScript action or damaged object.

---

## 5. Error behavior

| Condition | Code | User-visible result |
| --- | --- | --- |
| No password entered | `invalid-options` | Enter the password |
| Input not encrypted | `not-encrypted` | Nothing to unlock |
| Wrong password | `incorrect-password` | Clear error; no output |
| Output still encrypted | `output-invalid` | Output discarded |
| Page count changed | `output-invalid` | Output discarded |

---

## 6. Verified result

- `browser-unlocked.pdf`: `encrypted=false`, 3 pages.
- Text extraction contains `APOS Quarterly Report`.
- Source protected file remains unchanged.
- No external request.
- Password field is cleared after processing.
- API test confirms a second download of the same token returns 404.

Performance (`phase6-performance.json`): 81 ms end-to-end for the 12,095-byte
protected fixture, producing an 11,319-byte decrypted PDF.

---

## 7. Limitations

- Only the PDF Standard Security Handler is supported by the exposed path.
- A password that the engine cannot validate is rejected; the service does not
  attempt recovery.
- Removing protection may conflict with the document owner's terms; the UI
  tells users to unlock only their own files.
- Decryption does not repair unrelated structural damage. Use Repair PDF.
