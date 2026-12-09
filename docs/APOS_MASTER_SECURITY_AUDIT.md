# APOS Master Security and Privacy Audit

**Date:** 25 November 2026  
**Scope:** Current local APOS build, Docker deployment, browser-local tools, local processing API, temporary-file lifecycle and public-launch residual risk  
**Build:** `apos-web:p3.2a-local` / `apos-api:p3.2a-local`  
**Target:** `http://127.0.0.1:8080`  
**Classification:** **NO CRITICAL/HIGH ACTIVE LOCAL VULNERABILITY IDENTIFIED - PUBLIC LAUNCH REMAINS BLOCKED BY RESIDUAL RISK AND GOVERNANCE**

> **Release-stabilization revalidation (25 November 2026):** current security probes are **17/17**, Phase 4 security **13/13**, and Phase 10 production **27/27**. See `docs/APOS_RELEASE_STABILIZATION_SECURITY_REPORT.md`.

---

## 1. Executive summary

The current local build has a strong privacy and isolation baseline:

- Browser-local tools process documents in the browser and make no document upload.
- The current network audit observed **zero external requests** across 51 routes and 8 representative operations.
- The API is loopback/internal-only in the Docker deployment, validates file signatures, enforces size/page limits, sanitizes filenames, bounds archive expansion, rate-limits and serializes work, uses in-memory jobs, single-use download tokens, and deletes temporary inputs/outputs.
- Production nginx sends CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP and CORP.
- Containers are non-root, read-only, capability-dropped, `no-new-privileges`, and resource-limited.
- npm and Python dependency audits found no known vulnerabilities at audit time.

No Active Critical or High code vulnerability was found in the **local-only** configuration. The main security risks are operational and launch-related: anonymous public processing without edge abuse controls, temporary-volume encryption/forensic erasure, CSP trade-offs, dependency/assurance drift and the absence of production monitoring.

---

## 2. Severity summary

| Severity | Count | Active local vulnerability? |
| --- | ---: | --- |
| Critical | 0 | No |
| High | 0 active local | No |
| High residual (launch-gating) | 1 | Only if publicly exposed without edge controls |
| Medium | 5 | Mostly operational/assurance |
| Low | 5 | Cosmetic/environment |
| Informational | 4 | Design/context |

### Findings

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| SEC-H1 | **High residual / launch-gating** | Anonymous public file-processing service without edge WAF/DDoS/abuse monitoring. Per-IP limits exist but are in-memory and can be distributed around. | Open — public deployment not authorized |
| SEC-M1 | Medium | Temporary output volume is not encrypted at rest; deletion is logical deletion, not guaranteed forensic erasure. | Open — deployment/risk decision |
| SEC-M2 | Medium | CSP allows `'wasm-unsafe-eval'` and inline styles for OCR/pdfmake. No dangerous HTML sinks were found, but the policy is weaker than a strict CSP. | Accepted trade-off; review before launch |
| SEC-M3 | Medium | Security/assurance test harnesses contain stale ports/counts, producing false failures and reducing confidence. | Open — test maintenance |
| SEC-M4 | Medium | No continuous dependency/SBOM/vulnerability monitoring; audits are point-in-time. | Open — release engineering |
| SEC-M5 | Medium | No external uptime/alerting; local status script only. Incident detection is insufficient for public service. | Open — operations |
| SEC-L1 | Low | Local ports 8000/8001 are occupied by unrelated services, so dev commands can target the wrong service. | Environment note |
| SEC-L2 | Low | Overview copy grammar (“4 tool remains Planned”). | Cosmetic |
| SEC-L3 | Low | Historical architecture/count documents remain. | Documentation |
| SEC-L4 | Low | Test certificate/private-key fixtures exist under gitignored `.apos/`; must never be shipped or reused. | Operational control |
| SEC-L5 | Low | Real Cloudflare tunnel token variable exists in a gitignored env file; value was not inspected or exposed. | Operational control; rotate/confirm outside repo |
| SEC-I1 | Info | No authentication by design; local-only. Public anonymous use requires abuse/usage policy. | Design constraint |
| SEC-I2 | Info | Development API docs/endpoints are enabled in development and correctly disabled in production. | Verified |
| SEC-I3 | Info | PDF parsers remain an attack surface; container isolation and limits reduce but do not eliminate risk. | Residual |
| SEC-I4 | Info | No APOS telemetry/analytics; only UI preferences in LocalStorage. | Verified |

---

## 3. Trust boundaries and assets

```text
User browser
  ├─ Browser-local tools: document bytes remain in tab memory; no upload
  ├─ Local-service tools: multipart upload to same-origin nginx → API
  └─ Preferences: LocalStorage only (theme, sidebar, dev mode)

nginx web container (127.0.0.1:8080, unprivileged, read-only)
  └─ /api proxy → internal Docker network → FastAPI (non-root, read-only)

FastAPI
  ├─ In-memory JobStore (no database/Redis)
  ├─ Temporary input/output directories on private volume
  ├─ pypdf/pdfplumber/reportlab/python-docx/openpyxl/python-pptx/pyhanko
  └─ No external AI/conversion/cloud calls

Host / operator
  ├─ Docker socket, env secrets, volume, backups
  └─ Existing live APOS is a separate deployment
```

Protected assets:

- User document contents and metadata.
- Passwords, certificate private keys and signing material.
- Download tokens and job identifiers.
- API availability/CPU/memory/disk.
- Host and container isolation.
- Live APOS independence and DNS/TLS/hosting state.
- Future AI provider credentials (none exist).

---

## 4. Controls verified

### 4.1 Upload validation

| Control | Implementation | Evidence |
| --- | --- | --- |
| PDF signature | `%PDF-\d\.\d` within first 1,024 bytes; filename extension alone not trusted | API tests; security probes HTTP 422 |
| Office/OOXML signature | ZIP container + `[Content_Types].xml` + format-specific `word/`, `xl/`, `ppt/` or `content.xml` | API tests; fake DOCX 422 |
| Legacy Office | OLE2 header | API tests |
| Extension allowlist | Per-endpoint allowed extensions | API tests |
| Empty file | Rejected | API tests |
| Size limit | 50 MB file; 60 MB nginx body; streaming byte budget | API tests; capabilities |
| Page limit | 300 pages | API tests; inspector/page limits |
| Filename | Basename, control/path characters removed, Windows reserved names handled | Traversal probes 404; API tests |
| Options | Pydantic models with `extra="forbid"` | API tests |

### 4.2 Path traversal and SSRF

- Uploaded filenames are reduced to safe basenames; output paths are generated by the server.
- Download routes resolve a job ID/token, never a client filesystem path.
- Traversal probes for `/api/dev/logs/..%2F..%2Fpackage.json` and `/api/convert/download/../../package.json` returned **404**.
- No tool accepts a user-supplied URL for server-side fetching.
- Markdown-to-PDF does not fetch remote images (security suite).
- CSP `connect-src 'self' blob: data:` blocks external connections from the app origin.
- AI runtime is disabled; provider URLs cannot be supplied by the client.

### 4.3 XSS, Markdown and HTML injection

- React renders text with escaping; no `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` or `document.write` was found in `apps/apos-web/src`.
- Markdown preview is rendered through the existing safe preview; raw HTML is not executed.
- Links are restricted to safe schemes; `javascript:` and `data:` are absent.
- P3.2A injection fixture produced **0 scripts, 0 unsafe links, 0 images** in the preview.
- CSP provides defense in depth, with the trade-offs noted in SEC-M2.

### 4.4 PDF parser and archive attack surface

- PDF parsing uses pypdf/pdfplumber/pdfium and browser PDF.js; no shell execution of uploaded files.
- Office containers are bounded by:
  - maximum 50,000 ZIP entries;
  - maximum 500 MB uncompressed;
  - maximum 200:1 compression ratio, with a 16 MB floor.
- Conversion runs in a dedicated thread pool with a 120-second timeout and a two-job semaphore.
- Inspector has page/font/image limits; OCR has a 25-page limit; P3.2A has item/character/output caps.
- Containers run non-root with read-only roots, dropped capabilities, PID/memory/CPU limits and no-new-privileges.

Residual: parser vulnerabilities cannot be eliminated; keep dependencies patched and retain container isolation.

### 4.5 Resource exhaustion and abuse

| Control | Value |
| --- | ---: |
| Max file | 50 MB |
| Max request body (nginx) | 60 MB |
| Max pages | 300 |
| Concurrent jobs | 2 |
| Jobs per minute per IP | 20 |
| Conversion timeout | 120 s |
| Job TTL | 600 s |
| API memory limit | 2 GiB |
| Web memory limit | 256 MiB |
| API PID limit | 256 |
| Web PID limit | 128 |

Rate limiting is in-memory and process-local. It is suitable for the current single-instance local deployment but is not a substitute for edge rate limiting in public production.

### 4.6 Temporary storage and deletion

| Stage | Behavior |
| --- | --- |
| Input | Per-request temporary directory; removed after the operation |
| Output | Isolated job directory; deleted after successful download |
| Undownloaded output | Expires after 600 s; cleanup loop every 60 s |
| Orphan outputs | Removed after one hour at startup and every 60 s |
| Job metadata/token | In-memory only; lost on restart |
| Database | None |
| Logs | No document contents; API access log disabled; nginx download paths redacted |

**Honest retention statement:** APOS deletes temporary files through normal filesystem deletion. This is **not** guaranteed forensic erasure, and the Docker named volume is not encrypted by APOS. A host/volume compromise or filesystem recovery could expose residual data. Do not claim “secure erasure” or “zero recovery”.

### 4.7 Download tokens

- 32-byte URL-safe random token via `secrets.token_urlsafe`.
- Constant-time comparison with `hmac.compare_digest`.
- Single use: successful download consumes the job and deletes the directory.
- 10-minute TTL.
- Tampered/expired/reused tokens return 404.
- API access logs disabled because tokens appear in URL paths.
- nginx access-log redaction covers conversion/security/pages/forms/redact download paths.

### 4.8 Authentication, authorization and production exposure

- No accounts/login by design. The current service is local/loopback-only.
- Development endpoints (`/api/dev/*`) return 404 in production.
- `/api/docs` and `/api/openapi.json` are disabled in production.
- API port is not published to the host; only nginx `127.0.0.1:8080` is exposed.
- Spoofed Host headers are rejected (400).
- CORS allows only configured local origins; wildcard origins are not used.
- Public deployment would make the service anonymous and internet-facing; that requires an explicit abuse/threat decision (SEC-H1).

### 4.9 Security headers

Current production response includes:

- Content-Security-Policy.
- `X-Content-Type-Options: nosniff`.
- `X-Frame-Options: DENY`.
- Referrer-Policy.
- Permissions-Policy.
- Cross-Origin-Opener-Policy.
- Cross-Origin-Resource-Policy.

HSTS is intentionally absent on the HTTP origin and belongs on the TLS edge. The optional direct-TLS nginx profile adds HSTS. No DNS/TLS change was made.

### 4.10 Docker and network isolation

| Control | Web | API |
| --- | --- | --- |
| User | UID 101 (nginx unprivileged) | `apos` UID 10001 |
| Root filesystem | read-only | read-only |
| Capabilities | dropped ALL | dropped ALL |
| no-new-privileges | yes | yes |
| Memory | 256 MiB | 2 GiB |
| CPU | 1.0 | 2.0 |
| PID limit | 128 | 256 |
| Port exposure | `127.0.0.1:8080` | internal only |
| Health check | `/healthz` | `/api/health/ready` |

The API has no access to the web static root; nginx has no access to the API temp volume. The optional Cloudflare Tunnel profile is inactive.

### 4.11 Dependencies

| Ecosystem | Command | Current result |
| --- | --- | --- |
| npm production | `npm audit --omit=dev` | **0 vulnerabilities** |
| Python local environment | `pip-audit --local` | **No known vulnerabilities** |

Caveats:

- Point-in-time only; no continuous scanning.
- Does not prove license compliance or absence of malicious packages.
- Python audit covers the local venv, not a future production image rebuild.
- `office-to-pdf` LibreOffice is absent and not bundled.

### 4.12 Browser storage and telemetry

- LocalStorage: theme, sidebar state, dev-mode preference.
- No IndexedDB/OPFS document store.
- No APOS analytics, telemetry, error-reporting SDK or third-party script.
- The acquired Parchment project contains a GoatCounter beacon upstream; APOS does not embed that project, and its CSP blocks external analytics.
- Browser memory/object URLs are released on reset/tab close; this is not a durable store.

---

## 5. Threat model

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Silent document egress | Privacy breach | Browser-local default; CSP; network audit 0 external | **Verified** |
| Malicious PDF parser exploit | Code execution/DoS | Container isolation, non-root, cap-drop, limits, patching | Residual |
| ZIP/Office bomb | Disk/memory exhaustion | Entry/size/ratio limits | **Verified** |
| Path traversal | File read/write | Safe basenames; token-based downloads; probes 404 | **Verified** |
| SSRF via URL input | Internal network access | No user URL fetch; AI disabled; CSP | **Verified** |
| XSS via document text | Session compromise | React escaping; safe preview; CSP | **Verified with CSP trade-off** |
| Download token theft/replay | Unauthorized download | Unguessable token, single use, TTL, no logs | **Verified** |
| Temp file recovery | Data exposure | TTL/cleanup; no encryption/forensic erase | **Residual (SEC-M1)** |
| Resource exhaustion/abuse | Outage/cost | Limits, concurrency, rate limit; no edge WAF | **Residual (SEC-H1)** |
| Secret leakage | Credential compromise | No AI keys; env gitignored; logs redacted | **Verified locally** |
| Dependency compromise | Supply-chain | Pinned deps, audits; no continuous SCA | **Residual (SEC-M4)** |
| Public anonymous abuse | Service degradation/legal | Not deployed; requires owner policy/edge controls | **Blocked** |
| Dev endpoint exposure | Info leak | Disabled in production | **Verified** |
| Analytics/telemetry leakage | Privacy breach | None in APOS source | **Verified** |
| Test fixture key leakage | Signing key misuse | Gitignored `.apos`; test-only; not in image | Operational control |

---

## 6. Privacy review

| Question | Answer |
| --- | --- |
| Are documents uploaded by browser-local tools? | **No** — verified by network audit and code paths. |
| Do local-service tools send documents externally? | **No** — same-origin nginx/API only; 0 external requests. |
| Is document content logged? | **No** — API access log disabled; nginx download paths redacted; no content logging. |
| Is there a database? | **No.** |
| Is there analytics/telemetry? | **No APOS telemetry.** |
| Are AI providers contacted? | **No** — runtime disabled, no key/model. |
| Is there a privacy notice/terms page? | **Not ready** — legal/governance gate. |
| Is deletion guaranteed forensic erasure? | **No** — normal deletion only; state this honestly. |
| Is the temp volume encrypted? | **No** — deployment/risk decision pending. |

---

## 7. Public-launch residual risks

These do not invalidate the local build; they block a responsible public launch until resolved.

1. **Anonymous internet-facing processing (SEC-H1).** Add edge rate limiting/WAF/DDoS protection, request quotas, abuse monitoring and an acceptable-use policy. Per-IP in-memory limits are insufficient against distributed abuse.
2. **Monitoring and incident response (SEC-M5).** External uptime/readiness checks, alerting, log retention/rotation and an on-call/incident process are required.
3. **Legal/privacy (D1–D5, D8).** Privacy notice, terms, retention statement, ownership/license, third-party notices/SBOM and qualified legal review are absent.
4. **Temporary data at rest (SEC-M1).** Decide whether to encrypt the volume, use ephemeral storage, shorten TTL, or document accepted risk.
5. **Dependency/assurance (SEC-M3/M4).** Fix stale harnesses and establish continuous SCA/SBOM generation before release.
6. **TLS/domain.** The existing live APOS owns `apos.nxtgensec.org`; Option C keeps deployments independent. Any future cutover requires an approved DNS/TLS/rollback plan.
7. **Authentication/abuse policy (SEC-I1).** No login is a product requirement; public anonymous use still needs quotas and abuse handling.

---

## 8. Prioritized recommendations

### Before owner acceptance

1. Keep the current local-only exposure; do not publish port 8000 or the API.
2. Fix or formally waive the stale Phase 4/10 harness expectations so security/regression evidence is unambiguous.
3. Ensure `.apos` test keys/certificates are excluded from any distribution or backup shared outside the owner.
4. Document the deletion/retention statement exactly as implemented.
5. Confirm the real Cloudflare tunnel token is not in source control and is rotated if it was ever exposed.

### Before any public deployment

1. Edge WAF/DDoS/rate limiting and abuse monitoring.
2. External uptime/readiness alerting and incident response.
3. Privacy notice, terms, retention/AI policy and legal review.
4. Encryption/ephemeral-storage decision for temp data.
5. Continuous dependency/SBOM and image scanning.
6. TLS/domain/rollback plan with the live APOS kept independent until cutover approval.
7. Load/abuse test at the intended concurrency and file sizes.

### Before AI enablement

See `docs/APOS_AI_IMPLEMENTATION_READINESS_PACKAGE.md`. No provider, key, model or external request is authorized now.

---

## 9. Verification limitations

- Security probes were run against a current isolated API instance because local port 8000 is occupied by an unrelated service. The production Docker API is internal-only.
- The official Phase 4 security script hardcodes `:5173`; an audit copy against `:8080` passed 13/13.
- The official Phase 9 probe reports one development-header gap because Vite does not send production headers; production headers were verified separately on `:8080`.
- No penetration test, fuzzing campaign, formal threat-model review or third-party security assessment was performed.
- Dependency audits are point-in-time and do not prove absence of vulnerabilities.
- No public infrastructure exists for this build; public-launch risks are assessed prospectively.

---

## 10. Conclusion

**Local-only security classification: PASS WITH DOCUMENTED RESIDUAL RISK.**  
**Public-launch security classification: NOT READY.**

The build demonstrates a credible privacy-first architecture and avoids the most common document-tool failure modes: silent uploads, fake local processing, unbounded uploads, persistent document storage and exposed filesystem paths. It is not yet a hardened public internet service. The owner must resolve the launch-gating operational, legal and governance items before any public deployment.
