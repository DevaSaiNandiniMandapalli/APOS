# APOS Phase 6 Security Report

**Date:** 22 November 2026
**Scope:** Protect PDF, Unlock PDF, Sign PDF, Repair PDF, Optimize PDF,
Flatten PDF and OCR PDF.

---

## 1. Security model

APOS is privacy-first and has no application database. Phase 6 keeps this
property:

- No user accounts or login.
- No persistent document storage.
- No cloud file storage.
- No external conversion/OCR API.
- Temporary isolated workspaces for local-service jobs.
- Browser-local OCR.
- In-memory job tracking only.
- Single-use download tokens.

The local-service tools run on the user's machine over loopback. The UI labels
them **Local APOS service** and explains that no internet upload occurs.

---

## 2. Local service controls

Source: `apps/apos-api/app/security/router.py`, `app/main.py`.

| Control | Implementation |
| --- | --- |
| Loopback-only development URLs | Vite proxy to `127.0.0.1:8000`; service binds loopback in the dev launcher |
| CORS | Explicit `127.0.0.1:5173`, `localhost:5173`, preview ports; no wildcard |
| Request size | Middleware limit `MAX_REQUEST_BYTES` for `/api/security/*` POST |
| Streaming upload limit | `_save_upload()` counts bytes and aborts above `MAX_PDF_BYTES` |
| Page limit | `MAX_PDF_PAGES` (300) through conversion validation/readers |
| Concurrency | `asyncio.Semaphore(MAX_CONCURRENT_JOBS)` (2 by default) |
| Timeout | 120-second operation timeout; 10-second semaphore wait |
| Rate limit | 20 security jobs per client per 60 seconds by default; configurable with `APOS_SECURITY_RATE_JOBS` |
| File type | Extension check + PDF signature validation |
| File names | `safe_filename()` strips paths/control characters; output stems sanitized |
| Temporary inputs | `tempfile.TemporaryDirectory` under the configured temp root |
| Temporary outputs | Isolated output directory, removed if job creation fails |
| Download | Job UUID + unguessable token; single use; TTL from the shared job store |
| Output validation | Every engine reopens/validates output before job creation |
| Error responses | Typed codes/messages; no document text or passwords |
| Cache headers | `Cache-Control: no-store` on job and capability responses |
| Shell execution | None |
| Arbitrary paths | None accepted from clients |
| Remote URL input | None accepted |

The existing PDF Toolkit HTTP API and its server binary are not used.

---

## 3. Password and private-key handling

Protect/Unlock:

- Passwords are function arguments inside the local process.
- They are never placed in URLs, query strings, localStorage, sessionStorage or
  IndexedDB.
- The UI clears password fields after success, failure or cancellation.
- Authorization headers and response JSON do not include passwords.
- pytest inspects captured logs for the exact test passwords; none appeared.

Sign:

- PKCS#12 password is used only to load the private key.
- The certificate is written to a dedicated temporary directory and deleted in
  `finally`.
- The private key is not persisted.
- The UI clears the certificate password after signing/cancellation.
- E2E checks browser storage and request URLs for the certificate password.
- Sign responses contain certificate subject/issuer/validity, not key material.

A wrong PKCS#12 password returns `invalid-certificate-password`. The engine
explicitly checks `SimpleSigner.load_pkcs12()` for `None`, because pyHanko logs
and returns `None` for some invalid PKCS#12 inputs instead of raising.

---

## 4. PDF security specifics

Protect:

- Real AES-256 (AESV3, R6), not permission-only flags.
- Output must reject blank and incorrect passwords.
- Output must accept user and owner passwords.
- Encryption dictionary is checked for `/Standard`, `/V 5`, `/R 6`,
  `/CFM /AESV3`.
- Permission limits are disclosed as advisory.

Unlock:

- Authorized decryption only.
- No brute force, guessing or cracking code.
- Wrong password produces `incorrect-password`.
- Output must have `is_encrypted == false`.

Sign:

- Real PKCS#7/CMS signature with SHA-256/RSA, not an image.
- Server reopens and validates the signed output before returning it.
- `valid` requires `intact`, preventing a misleading result for non-intact
  input.
- Trust is reported separately; the self-signed test certificate is untrusted.
- Tampering one signed byte yields `intact=false`, `valid=false`.

Repair/Optimize/Flatten:

- Repair does not invent empty pages; page counts must match.
- Optimize requires page count and page dimensions to match.
- Flatten rejects unsupported field types and preserves non-widget annotations.
- Rasterization is not silently used.

---

## 5. OCR security

- Tesseract.js, core WASM and `eng` data are local application assets.
- `workerPath`, `corePath` and `langPath` are explicit local paths.
- No CDN fallback, analytics or remote language download.
- `cacheMethod: "none"`.
- No `/api/convert` or `/api/security` request during OCR was observed.
- No external origin request was observed.
- Canvas/worker/document objects are released in `finally`.
- Output PDF is reopened with pdf-lib before download.
- OCR input limits: 25 pages, 25 MB, 6,000 px image side, 5,000 px render side.

---

## 6. Verification evidence

| Check | Result |
| --- | --- |
| Protect AES-256 dictionary | Pass (`V=5`, `R=6`, `/AESV3`, 256 bits) |
| Protect blank/wrong password | Pass (decrypt result 0) |
| Protect correct user password | Pass (3 pages) |
| Unlock wrong password | Pass (422 `incorrect-password`) |
| Unlock unencrypted input | Pass (422 `not-encrypted`) |
| Sign wrong certificate password | Pass (422 `invalid-certificate-password`) |
| Sign self-signed result | Pass (intact/valid, untrusted) |
| Sign expired certificate warning | Pass |
| Tampered signed PDF | Pass (not intact) |
| Repair damaged xref | Pass (3 → 3 pages, validated) |
| Unrecoverable input | Pass (rejected, no fabricated output) |
| Optimize actual bytes | Pass (output growth reported) |
| Flatten fields removed | Pass (0 fields remain, text preserved) |
| Flatten non-widget annotations | Pass (Link preserved, warning emitted) |
| OCR searchable text | Pass (pypdf extracted both lines/pages) |
| Passwords absent from logs | Pass (pytest caplog) |
| Password absent from storage/URLs | Pass (Playwright) |
| Download token single-use | Pass (second GET 404) |
| No external requests | Pass for all seven tools |
| No console errors | Pass for all seven tools |

Browser security/E2E evidence:
`docs/verification/phase6-tools-results.json` (121/121).

API evidence: 30/30 pytest, including 12 Phase 6 security tests.

---

## 7. Residual risks and deployment requirements

- The development service uses HTTP on loopback. Production must use HTTPS.
- No production CSP/HSTS is configured in this phase.
- Temporary files are deleted by the application; this is not guaranteed
  forensic erasure from OS caches, backups, swap or storage media.
- The local trust store determines signature trust. Self-signed certificates
  remain untrusted unless the user explicitly trusts them.
- There is no timestamp authority, OCSP/CRL online validation or PAdES-LT.
- PDF permission flags are advisory.
- OCR performs no malware scanning; it processes images in a worker.
- Rate limiting is in-memory and resets when the process restarts.
- A compromised local machine or browser profile is outside the threat model.
- pyHanko may log a certificate validation trace for self-signed certificates.
  This trace contains public certificate identity, not passwords or document
  contents.
