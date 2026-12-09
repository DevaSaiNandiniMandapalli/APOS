# APOS Phase 10 — Production Test Report

**Date:** 22–23 November 2026  
**Status:** Full local production simulation passed. Public deployment tests were not run because no public host/DNS/tunnel approval exists.

---

## 1. Environment

| Item | Value |
| --- | --- |
| Local production URL | `http://127.0.0.1:8080` (loopback only) |
| Public domain | `https://apos.nxtgensec.org` — currently serves a different live Next.js APOS |
| Browser | Microsoft Edge / Playwright |
| Container runtime | Docker Desktop 29.8.0, Compose v5.5.1 |
| Images | `apos-web:phase10-local`, `apos-api:phase10-local` |
| API workers | 1 |
| TLS test | Local self-signed certificate only; public certificate unverified |

---

## 2. Application regression totals

| Suite | Result |
| --- | --- |
| Unit tests | 68/68 |
| API/pytest | 46/46 |
| Phase 3 tools | 138/138 |
| Phase 3 security | 3/3 |
| Phase 4 tools | 175/175 |
| Phase 4 security | 13/13 |
| Phase 5 tools | 152/152 |
| Phase 5 security | 24/24 |
| Phase 6 | 121/121 |
| Phase 7 | 139/139 |
| Phase 8 | 123/123 |
| Main verification | 304/305, 0 failed, 1 skipped |
| TypeScript typecheck | Pass |
| Production build | Pass |

One Phase 6 responsive check transiently failed during a heavily loaded combined
run, then passed on isolated rerun (121/121). It was a test/environment flake, not
a reproducible layout failure.

---

## 3. Production-specific checks

| Check | Result |
| --- | --- |
| Production browser check | **27/27** |
| Production route audit (41 tools, 2 planned specs, 15 studios) | **58/58** |
| Production responsive layout | **708/708** |
| Production themes | **177/177** |
| Production contrast pages | **118/118** |
| Production keyboard modal checks | **2/2** |
| Production network audit | **41/41 routes, 8/8 operations, 0 external requests** |
| Production smoke test | Pass |
| Deploy automation | Pass (`phase10-deploytest`, then `phase10-final`) |
| Rollback automation | Pass (`phase10-local`) |
| API restart | Pass |
| Web restart | Pass |
| Configuration backup checksum/restore | Pass |
| Local TLS 1.2/1.3 | 200/200 |
| Local TLS 1.1 | Rejected (`000`) |
| HSTS on TLS server | Present |
| HTTP→HTTPS redirect | 301 |
| Temp output dirs after tests | 0 |
| Download token reused | 404 |
| Download token in Nginx logs | Redacted |

---

## 4. Security checks

| Check | Result |
| --- | --- |
| CSP present on production HTML | Pass |
| `X-Content-Type-Options: nosniff` | Pass |
| Referrer-Policy | Pass |
| `X-Frame-Options: DENY` + `frame-ancestors` | Pass |
| Permissions-Policy | Pass |
| HSTS on HTTP origin | Absent by design |
| `/api/dev/status` | 404 |
| `/api/dev/echo` | 404 |
| `/api/docs` | 404 |
| `/api/openapi.json` | 404 |
| API Playground production endpoints | 3 allowlisted, no `/api/dev` |
| Spoofed Host through nginx | 400 |
| Evil CORS origin | 400 |
| Local CORS origin | 200 |
| Readiness exposes paths | No |
| Nginx log token redaction | Pass |
| Secrets in frontend bundle | None found |
| External requests from APOS production page | 0 |

---

## 5. Production performance baseline

Evidence: `docs/verification/phase10-production-performance.json`

| Metric | Result |
| --- | ---: |
| Frontend HTML first byte | 94 ms (warm local cache) |
| Main JS asset | 430,437 bytes in 24 ms |
| API health, 50 requests | p50 3 ms, p95 4 ms, max 5 ms |
| Sequential word-to-PDF | 228 ms / 82 ms / 104 ms |
| 4 concurrent word-to-PDF | 415 ms wall |
| Output validation | All PDFs valid |
| API memory | ~104 MiB before, ~127 MiB after |
| Web memory | ~10–11 MiB |
| Temp output dirs | 0 before / 0 after |
| Readiness free disk | ~959 GB reported by container |

These are local desktop/container measurements, not production-host capacity
guarantees.

---

## 6. Deployment and recovery tests

| Test | Evidence |
| --- | --- |
| Build API image | `apos-api:phase10-local` / `phase10-deploytest` / `phase10-final` |
| Build web image | `apos-web:phase10-local` / `phase10-deploytest` / `phase10-final` |
| Compose config (base) | Valid |
| Compose config (TLS overlay) | Valid |
| Compose config (tunnel profile) | Valid |
| Deploy script | Built release, health passed, smoke passed |
| Rollback script | Reverted to `phase10-local`, smoke passed |
| Backup archive | Created, SHA-256 `OK` |
| Restore | Files restored; secret env file absent as designed |
| API graceful restart | Pass |
| Web restart | Pass |
| Local TLS container | 200 on TLS 1.2/1.3; 1.1 rejected |

---

## 7. Failures found and corrected

| Issue | Resolution |
| --- | --- |
| API crashed in container because `devstatus` assumed repo-relative parents | Added container-safe root fallback |
| Production docs/dev endpoints were still reachable | Added `APOS_ENV` gating and production subprocess tests |
| Production frontend still polled `/api/dev/status` | Disabled dev status polling when dev mode is off |
| Dev routes/UI available in production | Hidden dev button, disabled dev mode, `DevGate` returns 404 in production |
| Overview copy still said “Phase 5” and “every other tool remains planned” | Updated to accurate 40-tool / 1 Conditional / 2 Planned copy |
| PDF.js worker served as `application/octet-stream` | Added `.mjs` MIME and `.wasm` MIME handling |
| Nginx default access log leaked download tokens | Replaced main nginx config with a single redacted JSON access log |
| Unprivileged nginx failed on duplicate `server_tokens` | Removed duplicate directive |
| Compose internal network prevented port publishing | Attached web to edge network while keeping API internal |

No failure was hidden. The Phase 6 transient responsive failure was rerun and
recorded transparently.

---

## 8. Unverified areas

- Public TLS certificate and hostname validation.
- Public DNS/tunnel cutover.
- Real iOS/Android hardware.
- Firefox and WebKit.
- NVDA/JAWS/VoiceOver/TalkBack.
- 200%/400% zoom and forced-colors mode.
- Long-duration production soak.
- Cloudflare edge behavior with the final CSP.
- Multi-user concurrency/rate limiting behind Cloudflare.
- LibreOffice conversion because it is not installed.

These are not reported as passes.
