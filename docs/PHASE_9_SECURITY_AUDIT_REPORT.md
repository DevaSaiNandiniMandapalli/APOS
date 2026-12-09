# APOS Phase 9 — Security Audit Report

**Date:** 22–23 November 2026  
**Scope:** APOS web application, local FastAPI service, file-processing engines, API Playground, AI/automation surfaces, certificate/password handling and deployment boundary.  
**Result:** 0 Critical, 0 High, 2 Medium confirmed issues fixed, lower-risk items documented with mitigations or deferred to Phase 10.

---

## 1. Threat model and trust boundary

APOS is a local-first workspace:

- The browser processes most PDF, image, text, Markdown and AI operations
  locally.
- Office/PDF conversion and security operations are sent to the APOS service on
  loopback (`127.0.0.1:8000`).
- No application database, user account or cloud document storage exists.
- The API is intended for a single local user and must not be exposed publicly
  without a reverse proxy and additional controls.

Primary risks considered:

1. Malicious document input (parser exploitation, zip bombs, oversized images).
2. Path traversal and arbitrary filesystem access.
3. DNS rebinding / Host-header attacks against a loopback service.
4. Cross-origin request abuse and CSRF-like side effects.
5. Sensitive data leakage through logs, URLs, error messages or temporary files.
6. Password/private-key exposure during protect/sign operations.
7. Command injection or unsafe subprocess use.
8. Server-side request forgery or arbitrary proxying through the API Playground.
9. Hidden external AI/OCR/analytics traffic.
10. Resource exhaustion and denial of service.

---

## 2. Findings by severity

| Severity | Count | Status |
| --- | ---: | --- |
| Critical | 0 | — |
| High | 0 | — |
| Medium | 2 | Fixed |
| Low | 3 | Mitigated / deployment action |
| Informational | 5 | Reviewed, no action required for local use |

### Medium findings

#### SEC-01 — Loopback API accepted a spoofed Host header

- **Impact:** A DNS-rebinding page could resolve an attacker-controlled hostname
  to `127.0.0.1` and send requests with an attacker-controlled `Host` header.
  The API still requires local file input, but this weakens the loopback trust
  boundary and can be used for resource abuse.
- **Evidence:** Before remediation, `curl -H "Host: evil.example"
  http://127.0.0.1:8000/api/health` returned HTTP 200.
- **Fix:** Added Starlette `TrustedHostMiddleware` with a loopback allowlist
  (`127.0.0.1`, `localhost`, `::1`, `testserver`) and optional
  `APOS_ALLOWED_HOSTS` for a future reverse proxy.
- **Verification:** The same request now returns HTTP 400; normal loopback and
  `localhost` requests return 200. Regression test:
  `test_spoofed_host_header_is_rejected`.
- **Residual risk:** A deployment behind a public proxy must set
  `APOS_ALLOWED_HOSTS` correctly and must not expose the API directly.

#### SEC-02 — Abandoned output directories survived API restarts

- **Impact:** Temporary output directories created before a process restart were
  no longer tracked by the in-memory job registry. They could remain in the OS
  temp directory indefinitely, leaving generated documents on disk and
  accumulating storage.
- **Evidence:** 28 `apos-conv-out-*` / `apos-sec-out-*` directories were present
  from earlier runs, including directories older than one hour.
- **Fix:** Added `JobStore.cleanup_orphan_directories()`; it removes only
  abandoned `apos-conv-out-*` / `apos-sec-out-*` directories older than one
  hour, preserves active jobs, is called at startup and every 60 seconds.
- **Verification:** Restart removed 12 directories older than the cutoff and
  preserved 16 newer directories. Regression test:
  `test_orphan_output_directories_are_reaped`.
- **Residual risk:** Deletion is normal filesystem deletion, not forensic
  erasure. See the privacy report.

### Low findings and mitigations

#### SEC-03 — Development status/log endpoints are exposed on loopback

- `/api/dev/status` returns PIDs, ports, log paths and acquired-project state.
- `/api/dev/logs/{process_id}` returns bounded local log tails.
- They are loopback-only, validate process IDs against the launcher registry,
  and prevent traversal. They are intended for the development dashboard.
- **Mitigation for production:** disable `/api/dev/*` and the OpenAPI/docs
  routes in the deployed build, or protect them behind an operator-only
  mechanism. This is a Phase 10 deployment action, not a local-development
  defect.

#### SEC-04 — Download tokens appear in request URLs and may appear in access logs

- Download links contain a job UUID and a single-use token.
- Tokens are unguessable, single-use and expire after 10 minutes.
- Uvicorn access logs can record the URL path, including the token.
- **Mitigation:** Keep access logs local and short-lived; do not enable access-log
  shipping to third parties. A future deployment can move the token to a
  same-site cookie or a short-lived one-time form POST if log exposure is
  unacceptable.

#### SEC-05 — Browser security headers are not applied by the Vite dev server

- The Vite development origin returned no CSP, X-Content-Type-Options,
  Referrer-Policy or frame restriction.
- The APOS static server used for Parchment does set CSP and related headers,
  but that is not the APOS application server.
- **Mitigation:** Production hosting must set CSP, X-Content-Type-Options,
  Referrer-Policy, frame-ancestors/X-Frame-Options and Permissions-Policy.
  The CSP must allow the local `/theme-init.js` script (or use a hash/nonce).
- This is a Phase 10 deployment gap, not proof of an application vulnerability
  in the local dev environment.

### Informational observations

- No `eval`, `new Function`, `dangerouslySetInnerHTML` or unsafe dynamic script
  execution was found in APOS source.
- No hardcoded API keys, cloud credentials or private keys were found in the
  APOS source or environment files.
- No APOS analytics, telemetry, external OCR or external AI request was found.
- The API Playground uses a fixed endpoint allowlist and cannot supply arbitrary
  URLs, headers or credentials.
- The API has no user authentication by design. It must remain loopback-only or
  be placed behind an authenticated deployment boundary.

---

## 3. Probe results

Evidence: `docs/verification/phase9-security-probes.json`

| Probe | Result |
| --- | --- |
| Loopback API health | Pass |
| Spoofed Host header (`evil.example`) | Pass after fix (HTTP 400) |
| Allowed CORS origin | Pass; only `http://127.0.0.1:5173` echoed |
| Disallowed CORS origin | Pass; HTTP 400, no wildcard origin |
| Invalid JSON echo | Pass; HTTP 400 `invalid-json` |
| Oversized echo payload | Pass; HTTP 413 `body-too-large` |
| Log path traversal | Pass; HTTP 404 |
| Download path traversal | Pass; HTTP 404 |
| Fake PDF signature | Pass; rejected with `invalid-signature` |
| Fake DOCX container | Pass; rejected with `invalid-signature` |
| Bounded local conversion | Pass; HTTP 200, measured duration |
| Download MIME and headers | Pass; `application/pdf`, `nosniff`, `no-store` |
| Single-use download token | Pass; second request HTTP 404 |
| Tampered download token | Pass; HTTP 404 |
| OpenAPI docs exposure | Observed; production action required |
| APOS-origin security headers | Gap; production action required |

Result: **16 passed, 0 failed, 1 documented production gap** out of 17 checks.

---

## 4. Input-validation and file-processing review

Verified controls:

- PDF header signature is checked, not only the extension.
- Office files must be ZIP/OOXML or OLE2 containers.
- Uploaded filenames are reduced to safe basenames; Windows reserved names and
  path separators are handled.
- Request `Content-Length` is rejected before multipart parsing when it exceeds
  the limit; upload readers also enforce the byte budget while streaming.
- Office ZIP entry count, uncompressed size and compression ratio are bounded.
- PDF page count, tables, table rows/cells, images per page/total and PowerPoint
  text lines are bounded.
- OCR page count, file size and rendered image dimensions are bounded.
- The PDF Inspector now enforces page, font, image and metadata-value caps.
- Malformed PDFs, wrong extensions, empty files and encrypted inputs are
  rejected with specific error codes rather than crashing.
- Failed outputs are removed; successful outputs are not placed in a shared
  directory.

No command injection path was found. The only subprocess use is the explicit
LibreOffice adapter, which is disabled unless enabled and uses argument arrays,
a temporary profile directory and a timeout.

---

## 5. Cryptography and signing review

- Protect PDF uses pypdf AES-256 (`V=5`, `R=6`, `/AESV3`), verified by reopening
  the output and rejecting blank/wrong passwords.
- Passwords are passed in-process as function arguments; they are not written to
  URLs, LocalStorage, IndexedDB, logs or API responses. Tests explicitly check
  that password values are absent from storage and request URLs.
- Sign PDF uses pyHanko with a PKCS#12/PFX certificate. The output signature is
  validated after creation; a failed validation discards the output.
- Self-signed and expired certificates are reported honestly. APOS does not
  claim that a self-signed certificate is trusted.
- Certificate files and private keys are written only to temporary directories
  and are cleaned up in `finally` blocks.
- The PDF permission flags are documented as advisory, not enforced by every
  viewer.

Residual cryptographic risks:

- Signing/validation trust ultimately depends on the viewer's trust store.
- The active pyHanko version emits a deprecation warning about relying on the
  operating-system trust list. This is not a vulnerability, but the trust-root
  configuration should be reviewed before a production signing deployment.

---

## 6. AI, automation and API Playground review

- Summarize Document is extractive and browser-local. It does not call an
  external model or provider.
- Translate Document is Planned and has no implementation behind its page.
- Workflow Builder executes a fixed allowlist of PDF operations. It does not
  execute shell commands, arbitrary scripts or user-supplied URLs.
- Batch Convert uses the same bounded conversion modules and does not proxy
  files externally.
- API Playground exposes only fixed local endpoints. It cannot set an arbitrary
  host, custom headers, credentials or an uploaded file. Echo input is limited
  to 64 KB and invalid JSON is rejected before transmission.
- No prompt-injection path to a consequential action exists because there is no
  external LLM or agent execution surface in the current product.

---

## 7. Residual risks and Phase 10 actions

| Risk | Severity | Action |
| --- | --- | --- |
| Public deployment without authentication | High if exposed | Keep API loopback-only; authenticate at the reverse proxy or do not expose it. |
| Missing browser security headers | Medium | Set CSP, X-CTO, Referrer-Policy, frame restrictions and Permissions-Policy at the production host. |
| Dev endpoints/docs in production | Medium | Disable `/api/dev/*` and `/docs`/`/openapi.json` in the deployed build. |
| Download tokens in access logs | Low | Keep logs local, short-lived and access-controlled; consider cookie/one-time POST downloads. |
| Temp deletion not forensic erasure | Low | Document retention accurately; use encrypted storage if the threat model requires it. |
| OS trust-store deprecation in pyHanko | Low | Pin explicit trust roots before production signing. |
| LibreOffice subprocess surface | Conditional | Enable only after licensing, isolation, timeout and conversion-quality approval. |

---

## 8. Conclusion

No Critical or High security finding remained after remediation. The two
confirmed Medium issues were fixed and covered by regression tests. Remaining
items are deployment controls or accepted local-only residual risks. APOS must
not be exposed publicly in its current development configuration.
