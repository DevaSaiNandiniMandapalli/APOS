# APOS Release Stabilization — Security and Reliability Report

**Date:** 25 November 2026  
**Mission:** APOS-OWNER-ACCEPTANCE-2026  
**Build:** Local Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Scope:** Local-only release stabilization; no public exposure  
**Classification:** **NO ACTIVE CRITICAL/HIGH LOCAL VULNERABILITY — PUBLIC LAUNCH REMAINS BLOCKED BY RESIDUAL AND GOVERNANCE RISK**

---

## 1. Executive summary

The current local build revalidated cleanly:

- **17/17** current API security probes passed.
- Phase 3 security **3/3**, Phase 4 security **13/13**, Phase 5 security **24/24**.
- Network audit **51/51 routes + 8/8 operations**, with **0 external requests**.
- Production smoke **27/27** after stale-harness repair; security headers present.
- API tests **77/77**, including upload validation, token lifecycle, cleanup, signing, redaction, forms and inspectors.
- Docker containers are non-root, read-only, capability-dropped, `no-new-privileges`, and resource-limited.
- Temporary output directories: **0 before / 0 after** the production performance run.
- npm production audit: **0 known vulnerabilities**; Python local audit: **no known vulnerabilities**.
- Authoritative live backup verification: **PASS — 79 artifacts / 184 checks**.

No active Critical or High vulnerability was found in the **local-only** configuration. The main remaining risks are public-exposure abuse controls, temporary-data-at-rest handling, CSP trade-offs, continuous dependency/monitoring gaps and the absence of production incident operations.

---

## 2. Current evidence

| Control | Current evidence | Result |
| --- | --- | --- |
| API security probes | `phase9-security-probes.json` | **17/17 PASS** |
| Host spoofing | Probe HTTP 400 for `Host: evil.example` | PASS |
| CORS | Allowed origin only; evil origin 400 | PASS |
| Path traversal | Log/download probes 404 | PASS |
| Fake PDF signature | HTTP 422 `invalid-signature` | PASS |
| Fake DOCX container | HTTP 422 `invalid-signature` | PASS |
| Bounded conversion | HTTP 200, valid output | PASS |
| Download headers | `nosniff`, `no-store`, correct MIME | PASS |
| Token single-use | Second download 404 | PASS |
| Tampered token | 404 | PASS |
| Phase 3 browser security | 3/3 | PASS |
| Phase 4 local-service security | 13/13 | PASS |
| Phase 5 editor security | 24/24 | PASS |
| Network egress | 51/51 routes, 8/8 operations | **0 external** |
| Production headers | CSP, nosniff, DENY, Referrer, Permissions | PASS |
| Production smoke | 27/27 | PASS |
| Temp output dirs | 0 before / 0 after | PASS |
| npm audit (prod) | 0 known | PASS |
| pip-audit | No known | PASS |
| Backup verification | 79 artifacts / 184 checks | PASS |

---

## 3. Severity summary

| Severity | Count | Active local vulnerability? |
| --- | ---: | --- |
| Critical | 0 | No |
| High | 0 active local | No |
| High residual (launch-gating) | 1 | Only if publicly exposed |
| Medium | 5 | Operational/assurance |
| Low | 4 | Environment/copy/test hygiene |
| Informational | 4 | Design/context |

---

## 4. Findings

### SEC-R1 — High residual (launch-gating): anonymous public processing abuse

**Evidence:** The API is anonymous by design, with in-memory per-IP rate limiting (20 jobs/min), two concurrent jobs and container resource limits. No edge WAF/DDoS/abuse monitoring exists. Current local exposure is `127.0.0.1:8080` only; API port is internal.

**Exploitability:** Not exploitable while local-only. If publicly exposed, distributed clients could exhaust CPU/memory/disk or abuse conversion capacity despite per-IP limits.

**Impact:** Denial of service, resource cost, service degradation, abusive content processing.

**Remediation:** Edge WAF/DDoS/rate limits, global quotas, abuse monitoring, request-size/time limits, acceptable-use policy, capacity alarms, and incident response. Keep API internal.

**Authorization:** Public infrastructure/edge changes are **not authorized**. Owner/infrastructure approval required.

**Status:** Open — public deployment blocked.

---

### SEC-R2 — Medium: temporary volume not encrypted / no forensic erasure

**Evidence:** API temp volume is a private Docker named volume. Inputs are deleted after operation; outputs are deleted after download or 600 s TTL; orphan sweep runs at startup and every 60 s. No encryption at rest or forensic-erasure process is implemented.

**Exploitability:** Requires host/volume compromise or filesystem recovery access.

**Impact:** Residual document data could be recovered after deletion.

**Remediation:** Encrypt the volume/host, shorten TTL, use ephemeral storage, restrict host access, or document explicit risk acceptance. Do not claim secure erasure.

**Authorization:** Deployment/storage decision; no code change required for the statement.

**Status:** Open — risk decision.

---

### SEC-R3 — Medium: CSP uses `wasm-unsafe-eval` and inline styles

**Evidence:** Production CSP includes `script-src 'self' 'wasm-unsafe-eval'` and `style-src 'self' 'unsafe-inline'`; required for OCR/WASM and current styling. No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` or `document.write` was found in application source.

**Exploitability:** Requires an injection sink; none identified. The policy is weaker than a strict CSP but is defense-in-depth, not the primary XSS control.

**Impact:** Reduced CSP hardening if a future injection sink is introduced.

**Remediation:** Replace inline styles with nonces/hashes where feasible; document WASM requirement; keep output escaping and safe Markdown rendering; add CSP regression tests before changes.

**Authorization:** Any CSP change requires implementation authorization and regression.

**Status:** Accepted trade-off for current build; review before public launch.

---

### SEC-R4 — Medium: no continuous dependency/SBOM monitoring

**Evidence:** `npm audit` and `pip-audit` are point-in-time; no CI, continuous SCA, image scanning or SBOM publication exists. Root Git/license/notices/SBOM remain pending (D3/D6).

**Exploitability:** Future dependency vulnerability may go unnoticed.

**Impact:** Supply-chain exposure and release-assurance drift.

**Remediation:** Add scheduled SCA/image scanning, lockfile review, SBOM generation and a release checklist. Do not publish notices/SBOM without D3 approval.

**Authorization:** Release engineering + D3/D6 owner decisions.

**Status:** Open.

---

### SEC-R5 — Medium: no external uptime/alerting

**Evidence:** Docker health checks and `deploy/scripts/status.sh` are local. No external monitor, alerting, pager, log aggregation or on-call process exists.

**Exploitability:** N/A locally; public outage could go undetected.

**Impact:** Delayed incident response and availability loss.

**Remediation:** Health-only external monitoring, alert thresholds, bounded log rotation, incident contacts and on-call procedure. Do not send document data to monitoring.

**Authorization:** Operations/infrastructure approval; no public deployment now.

**Status:** Open — launch-gating.

---

### SEC-R6 — Low: local port conflicts

**Evidence:** Ports `8000` and `8001` are occupied by unrelated services (including a non-APOS CTF service). The Docker API is internal-only, so production is unaffected. Verification used an isolated API on port 8010.

**Exploitability:** Local developer misconfiguration only.

**Impact:** Dev commands may target the wrong service; test confusion.

**Remediation:** Document ports and use explicit `APOS_API_URL`/`APOS_BASE_URL`; do not kill unknown processes. The test harnesses now accept these environment variables.

**Status:** Documented; no product defect.

---

### SEC-R7 — Low: overview grammar

**Evidence:** Rendered overview says “4 tool remains Planned” and “1 tool remains Conditional”.

**Exploitability:** None.

**Impact:** Cosmetic/professionalism.

**Remediation:** Pluralize counts in `apps/apos-web/src/pages/Overview.tsx`; add copy regression.

**Authorization:** Application source change requires owner authorization.

**Status:** Open — approval required.

---

### SEC-R8 — Low: test key/token hygiene

**Evidence:** Test certificate/private-key fixtures exist under gitignored `.apos/fixtures/`; a Cloudflare tunnel token variable exists in a gitignored env file. Values were not inspected or exposed.

**Exploitability:** Only if fixtures/env are shared, committed or shipped.

**Impact:** Test-key misuse or tunnel-token exposure.

**Remediation:** Keep `.apos` and `deploy/env/.env.production` out of distribution; use test-only keys; rotate any real token if exposure is suspected.

**Status:** Operational control.

---

### SEC-I1 — No authentication by design

APOS intentionally has no accounts/login. Local-only use is acceptable. Public anonymous processing requires an explicit abuse/usage policy and edge controls; this is a product/deployment decision, not a hidden authentication defect.

### SEC-I2 — Development endpoints/docs

Development `/api/dev/*`, `/api/docs` and `/api/openapi.json` are enabled in the development API and correctly disabled in production (Phase 10 27/27). Keep production `APOS_ENV=production`.

### SEC-I3 — Parser attack surface

PDF/Office parsers remain an attack surface. Container isolation, non-root, read-only roots, cap-drop, signature validation and size/page/archive limits reduce but do not eliminate parser risk. Keep dependencies patched and retain isolation.

### SEC-I4 — No telemetry

No APOS analytics/telemetry or third-party document egress was found. LocalStorage is limited to UI preferences.

---

## 5. Control verification detail

### 5.1 Upload and archive limits

| Control | Current |
| --- | ---: |
| PDF/Office file limit | 50 MB |
| nginx request body | 60 MB |
| PDF pages | 300 |
| Conversion timeout | 120 s |
| Concurrent jobs | 2 |
| Rate limit | 20 jobs/min/IP |
| Job TTL | 600 s |
| Office ZIP entries | 50,000 |
| Office uncompressed | 500 MB |
| Office compression ratio | 200:1 with 16 MB floor |
| Strip-form ToUnicode CMap | 4 MB / 65,536 entries |
| Strip-form candidates/records | 2,048 forms / 100,000 records |

The PDF-to-Word strip-form fallback added for BUG-001 is bounded and only runs when the clipped-form pattern is detected. It does not change normal extraction.

Signature validation is enforced before conversion: PDF header, OOXML ZIP/manifest, OLE2 header. The browser-supplied MIME type is not trusted.

### 5.2 Token lifecycle

- 32-byte URL-safe random token.
- Constant-time comparison.
- Single-use; second download returns 404.
- Tampered token returns 404.
- 600 s TTL.
- API access logs disabled; nginx redacts download paths.

### 5.3 Temporary cleanup

- Per-request input directory deleted after operation.
- Output deleted after download or TTL.
- Orphan sweep at startup and every 60 s; active jobs preserved.
- Current temp root: 1 directory (the root itself), no leftover job directories.
- Production performance run: 0 output dirs before/after.

### 5.4 Docker restrictions

Verified by `docker inspect`:

| Container | User | Read-only | Cap-drop | no-new-privileges | Memory | PIDs |
| --- | --- | --- | --- | --- | ---: | ---: |
| `apos-api-1` | `apos` | true | ALL | true | 2 GiB | 256 |
| `apos-web-1` | `101` | true | ALL | true | 256 MiB | 128 |

Web publishes only `127.0.0.1:8080`; API has no host port. No public exposure.

### 5.5 Backup/restore

Authoritative backup verification passes 79 artifacts / 184 checks. Restore simulation was not rerun in this mission; the prior restore readiness evidence remains historical. Public deployment requires a target-host restore/rollback rehearsal.

---

## 6. Public-launch residual blockers

1. Edge WAF/DDoS/abuse monitoring (SEC-R1).
2. Temporary-volume encryption/risk acceptance (SEC-R2).
3. Continuous SCA/SBOM/release engineering (SEC-R4, D3/D6).
4. External monitoring/alerting/on-call (SEC-R5).
5. Privacy notice/terms/license/legal review (D1–D4, D8).
6. Owner manual acceptance.
7. Target-host backup/restore/rollback rehearsal.
8. Public load/security testing.
9. DNS/TLS/Cloudflare/hosting approval.

**Public launch remains NO-GO.**

---

## 7. Conclusion

**Local-only security: PASS WITH DOCUMENTED RESIDUAL RISK.**  
**Active Critical/High local vulnerabilities: NONE IDENTIFIED.**  
**Public launch security: NOT READY.**

The build has credible isolation, validation and privacy controls. It is suitable for owner acceptance testing, not public exposure.
