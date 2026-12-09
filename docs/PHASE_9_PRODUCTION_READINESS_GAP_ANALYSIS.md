# APOS Phase 9 — Production Readiness Gap Analysis

**Date:** 22–23 November 2026  
**Status:** APOS is not deployed in Phase 9. The local development environment is functional, but production hosting, transport security, operational controls and several product decisions remain before a public deployment.

---

## 1. Current deployment reality

| Area | Current state |
| --- | --- |
| Frontend | Vite development server on `127.0.0.1:5173` |
| Backend | Uvicorn/FastAPI on `127.0.0.1:8000` |
| Production build | `npm run build` succeeds and writes `apps/apos-web/dist` |
| Containerization | No Dockerfile or Compose file in the workspace |
| Reverse proxy | None configured |
| TLS | Not configured |
| DNS/domain | Not configured |
| Persistent database | None, by design |
| Job store | In-memory, process-local |
| Temporary storage | OS temp root, configurable with `APOS_CONVERSION_TEMP` |
| External document storage | None |
| Deployment automation | None |
| Live deployment | Not performed |

The current setup is a development environment, not a production deployment.

---

## 2. Transport and browser security

### Required before public access

| Control | Current | Phase 10 action |
| --- | --- | --- |
| HTTPS | Absent | Terminate TLS at a trusted reverse proxy or hosting platform. |
| HSTS | Absent | Add `Strict-Transport-Security` after HTTPS is verified. |
| HTTP → HTTPS redirect | Absent | Redirect all cleartext traffic. |
| Content-Security-Policy | Absent on Vite dev origin | Define an APOS CSP. Allow `'self'`, the local `/theme-init.js` script, local workers/WASM and `blob:` workers as needed. Prefer a hash/nonce over `unsafe-inline`. |
| X-Content-Type-Options | Absent on APOS dev origin | Add `nosniff`. |
| Referrer-Policy | Absent | Add `no-referrer` or `strict-origin-when-cross-origin`. |
| Frame restriction | Absent | Add `frame-ancestors 'none'` and/or `X-Frame-Options: DENY`. |
| Permissions-Policy | Absent | Disable camera, microphone, geolocation and other unused capabilities. |
| Secure cookies | Not applicable | Use `Secure`, `HttpOnly`, `SameSite` if any session/auth cookie is added. |

The Parchment static server already sets CSP and related headers, but it serves
an acquired project, not the APOS application. Its policy allows external CDNs
and therefore is not the recommended APOS policy.

---

## 3. Application and API operations

### API process model

- `JobStore` is in-memory and process-local.
- A download token must be resolved by the process that created it.
- Running multiple Uvicorn workers without a shared job store would break
  downloads and rate limiting.
- **Deployment decision:** run one API worker by default. If horizontal scaling
  is required, a shared job store would be needed, which conflicts with the
  current no-Redis/no-database constraint and requires explicit approval.

### Limits and timeouts

Existing controls to preserve:

- 50 MB local-service upload.
- 300 PDF pages.
- 120-second conversion timeout.
- 2 concurrent jobs by default.
- 20 conversion jobs per 60 seconds per client.
- 10-second semaphore acquire timeout.
- 600-second job TTL.

Production proxy limits must be compatible:

- Request body limit at least the APOS limit, but not unbounded.
- Proxy read timeout longer than the 120-second job timeout.
- Response buffering must not break downloads.
- Do not add a second, conflicting rate-limit layer without documenting it.

### Logging and monitoring

- APOS logs errors without document contents.
- Access logs may contain download tokens in URL paths. Keep logs local,
  access-controlled and short-lived; redact tokens if shipping logs.
- No error-monitoring service is configured. Add one only after a privacy review;
  do not send document bytes or filenames.
- No metrics endpoint exists. Add bounded operational metrics without document
  identifiers if needed.

### Health and recovery

- `/api/health` is a simple liveness check.
- Add a readiness check that verifies required local engines and temp-directory
  writability.
- Define restart behavior for the API and web host.
- Ensure the in-memory job store loss on restart is acceptable; orphan cleanup
  handles abandoned output directories.
- No database backup is required because there is no application database.
  Version-control deployment configuration and document the recovery procedure.

### Secrets and environment

- No APOS secrets or cloud credentials were found.
- Document all environment variables, including
  `APOS_ALLOWED_HOSTS`, `APOS_CONVERSION_TEMP`, `APOS_CONVERSION_CONCURRENCY`,
  `APOS_CONVERSION_TIMEOUT`, `APOS_ENABLE_LIBREOFFICE` and
  `APOS_LIBREOFFICE_PATH`.
- Never commit `.env` files containing provider credentials.
- Translate Document has no provider credentials and must remain disabled.

---

## 4. File storage and retention

| Item | Current design | Production action |
| --- | --- | --- |
| User documents | Temporary only | Keep temporary; no permanent document storage. |
| Input workspace | OS temp | Use a dedicated temp volume/directory with restrictive permissions. |
| Output workspace | OS temp | Same; delete after single-use download or TTL. |
| Orphan cleanup | Startup + 60-second sweep, 1-hour cutoff | Monitor disk usage and cleanup failures. |
| Download tokens | Single-use, 10-minute TTL | Keep access logs controlled; consider cookie/one-time POST if token logging is unacceptable. |
| Deletion claim | Normal filesystem deletion | Do not claim forensic erasure. |
| Backup | Not applicable to document data | Back up configuration and deployment manifests only. |

If the hosting platform uses ephemeral disks, confirm that temporary files are
not replicated to durable storage or included in snapshots.

---

## 5. Network and privacy policy

- Keep APOS API loopback-only unless a deliberate public architecture is
  approved.
- If public, update CORS to the exact production origin; never use `*`.
- Set `APOS_ALLOWED_HOSTS` to the exact public hostname(s).
- Do not expose the development `/api/dev/*` endpoints or interactive API docs
  in production.
- No analytics are currently present. If analytics are added, publish a clear
  policy, avoid document content and provide an opt-out where required.
- OCR and summarization remain local; do not silently switch to a cloud service.
- Translate Document must not be enabled without a consent flow and a documented
  data-transfer/retention policy.
- The acquired projects must not be exposed as part of the APOS production
  surface without their own security and licence review.

---

## 6. Product decisions still required

### Office to PDF

Before promotion:

1. Approve LibreOffice installation and licensing (MPL-2.0/LGPL-3.0).
2. Install a pinned LibreOffice build in an isolated environment.
3. Enable with `APOS_ENABLE_LIBREOFFICE=1` only after approval.
4. Test DOCX, XLSX, PPTX, ODT, ODS and ODP conversion quality.
5. Test fonts, pagination, tables, images and macro-free inputs.
6. Test timeouts, process cleanup and temp-profile isolation.
7. Verify no external network access from the converter.
8. Update the registry only after all acceptance tests pass.

### Compress PDF

Choose one:

- A permissively licensed lossless structural optimizer, labelled honestly as
  structural cleanup; or
- A reviewed lossy image-downsampling engine with explicit quality disclosure.

Do not use AGPL/GPL engines in the default build. Do not claim large size
reductions without measured evidence.

### Translate Document

Choose one:

- An approved local model with licence review, memory/performance limits and no
  network transfer; or
- A consent-gated external provider with explicit disclosure, credentials
  management, retention policy and failure handling.

Do not ship dictionary substitution or fabricated translations as real
translation.

---

## 7. Testing gaps

| Gap | Status | Phase 10 action |
| --- | --- | --- |
| Real iOS/Android hardware | Unverified | Test representative devices. |
| Firefox and WebKit | Unverified | Run Playwright cross-browser matrix. |
| Screen readers | Unverified | Manual NVDA/JAWS/VoiceOver/TalkBack pass. |
| 200%/400% zoom and forced colors | Unverified | Manual accessibility pass. |
| Production TLS/DNS/proxy | Unverified | Deployment staging test. |
| Long-duration soak | Unverified | Run a monitored soak with temp-disk and memory metrics. |
| LibreOffice conversion quality | Blocked | Install/licence/test separately. |
| Public concurrency/rate-limit behaviour | Partially measured | Load-test behind the production proxy. |
| Large mixed-format batch | Partially measured | 20-file batch used images; test mixed Office batches under rate limits. |

---

## 8. Phase 10 deployment-readiness checklist

### Build and hosting

- [ ] Build APOS web with `npm run build`.
- [ ] Serve `apps/apos-web/dist` from a production static host or reverse proxy.
- [ ] Configure SPA fallback to `index.html` without masking missing assets.
- [ ] Set immutable caching for hashed assets and no-cache for `index.html`.
- [ ] Set the CSP and browser security headers listed in section 2.
- [ ] Verify `/theme-init.js` is served before the app module and allowed by CSP.

### API

- [ ] Run the API on loopback behind the reverse proxy.
- [ ] Keep one API worker unless a shared job store is approved.
- [ ] Set `APOS_ALLOWED_HOSTS` to the exact production hostname(s).
- [ ] Set CORS to the exact production origin only.
- [ ] Disable `/api/dev/*`, `/api/docs`, `/api/openapi.json` and `/api/redoc`.
- [ ] Configure a dedicated temp directory with restrictive permissions.
- [ ] Set upload, timeout, concurrency and rate limits explicitly.
- [ ] Add readiness/liveness checks and process restart policy.
- [ ] Verify orphan cleanup and temp-disk monitoring.
- [ ] Confirm logs contain no document contents and control access-log tokens.

### Transport

- [ ] Provision TLS certificates.
- [ ] Redirect HTTP to HTTPS.
- [ ] Enable HSTS only after HTTPS is stable.
- [ ] Verify no mixed-content requests.

### Privacy

- [ ] Publish retention and deletion behavior.
- [ ] Confirm no analytics or external AI/OCR without disclosure.
- [ ] Confirm no document content is sent to error monitoring or logs.
- [ ] Keep Translate Document disabled without consent/provider approval.
- [ ] Do not describe deletion as forensic erasure.

### Verification

- [ ] Run the full Phase 9 regression matrix in the deployment environment.
- [ ] Add cross-browser and real-mobile checks.
- [ ] Run manual screen-reader and zoom checks.
- [ ] Run a production-like load/soak test.
- [ ] Verify the 43-tool/15-studio registry is unchanged.
- [ ] Record deployment evidence and rollback procedure.

---

## 9. Conclusion

APOS is ready to begin Phase 10 preparation, not public deployment. The
application is functional and locally secure under its current threat model, but
it lacks production transport security, browser security headers, a production
hosting/reverse-proxy configuration, authenticated public exposure, operational
monitoring and several environment-specific tests. These are explicit Phase 10
gaps, not hidden Phase 9 passes.
