# APOS Phase 10 — Completion Report


> **Historical phase report.** The counts and status in this report reflect the report date, not the current post-P3.2A registry. Current status is in `docs/APOS_MASTER_COMPLETION_ROADMAP.md`, `docs/APOS_MASTER_TASK_REGISTER.md` and `docs/APOS_FINAL_PHASE_AND_PUBLIC_LAUNCH_PLAN.md`.

**Date:** 22–23 November 2026  
**Phase:** 10 — Production Deployment, Hardening and Launch  
**Status:** **Production preparation and local deployment simulation complete. Public deployment is blocked at the approval gate and has not been performed.**

---

## 1. Overall outcome

APOS now has a repeatable production deployment stack:

- optimized Vite frontend served by unprivileged nginx;
- one-worker FastAPI service on a private network;
- same-origin API proxy;
- production environment gating;
- CSP and browser security headers;
- private temporary storage;
- health/readiness checks;
- redacted access logs;
- Docker/Compose deployment, rollback, backup and restore automation;
- local production browser and performance tests;
- local TLS 1.2/1.3 simulation.

The public domain `apos.nxtgensec.org` was **not changed**. It currently serves a
different live Next.js APOS deployment. Replacing or re-routing it requires
explicit approval, access, a current-site backup and a maintenance/rollback
window.

Phase 10 should therefore be read as:

> **Preparation complete; public launch approval required.**

It is not accurate to call the public production launch complete.

---

## 2. Acceptance criteria

| # | Criterion | Status |
| ---: | --- | --- |
| 1 | Production architecture documented | **Met** |
| 2 | Production frontend build passes | **Met** |
| 3 | Production backend configuration validated | **Met** |
| 4 | HTTPS/TLS configured for the production environment | **Not met** — local TLS simulation only; public certificate/edge not changed |
| 5 | Production security headers verified | **Partially met** — verified on local production stack; public host unverified |
| 6 | Development endpoints disabled/protected | **Met** |
| 7 | CORS and allowed hosts restricted | **Met** |
| 8 | Temporary-file storage isolated | **Met** |
| 9 | Health and readiness checks work | **Met** |
| 10 | Backup and restore tested | **Met locally** |
| 11 | Deployment and rollback verified | **Met locally** |
| 12 | Production smoke tests pass | **Met locally**; public smoke not run |
| 13 | No Critical/High security findings remain | **Met** for the audited local stack |
| 14 | No secrets exposed | **Met** — no real secrets in repo/docs |
| 15 | Registry totals unchanged | **Met** — 15 studios / 43 tools / 40 available / 1 conditional / 2 planned |
| 16 | Unresolved risks documented | **Met** |

Public launch cannot be marked complete until criteria 4, 5 (public), and 12
(public) are satisfied on an approved host.

---

## 3. Final registry

| Status | Count |
| --- | ---: |
| Studios | 15 |
| Registered tools | 43 |
| Available | 40 |
| Conditional — Office to PDF | 1 |
| Planned — Compress PDF, Translate Document | 2 |

No tool status was changed for deployment.

---

## 4. Security summary

- No Critical or High finding in the audited Phase 10 stack.
- Production dev routes/docs/openapi return 404 and are covered by API tests.
- Spoofed Host returns 400; evil CORS origin returns 400.
- No API port is published; only nginx is reachable.
- CSP, nosniff, referrer, frame and permissions headers verified locally.
- Download tokens are redacted from nginx logs; Uvicorn access logs are off.
- No secrets in frontend bundles or documentation.
- No external document/analytics requests from the production build.
- HSTS is not sent on the HTTP origin; it is present only on the TLS server or
  the Cloudflare edge.
- Public TLS certificate/host validation is unverified.

---

## 5. Test summary

| Suite | Result |
| --- | ---: |
| Unit | 68/68 |
| API | 46/46 |
| Phase 3 tools + security | 138/138 + 3/3 |
| Phase 4 tools + security | 175/175 + 13/13 |
| Phase 5 tools + security | 152/152 + 24/24 |
| Phase 6 | 121/121 |
| Phase 7 | 139/139 |
| Phase 8 | 123/123 |
| Main verification | 304/305, 0 failed, 1 skipped |
| Production browser check | 27/27 |
| Production route audit | 58/58 |
| Production responsive layout | 708/708 |
| Production themes | 177/177 |
| Production contrast | 118/118 |
| Production keyboard modal | 2/2 |
| Production network | 41/41 routes, 8/8 operations, 0 external |
| Production smoke | Pass |
| Deployment automation | Pass |
| Rollback automation | Pass |
| Backup/restore | Pass |
| Local TLS 1.2/1.3 | 200/200 |
| Local TLS 1.1 | Rejected |
| Typecheck/build | Pass |

One Phase 6 responsive check transiently failed under a heavily loaded combined
run and passed on isolated rerun; this is recorded as a flake, not hidden.

---

## 6. Performance baseline

Local production stack:

- frontend HTML first byte ~94 ms (warm local cache);
- main JS asset 430,437 bytes / ~24 ms;
- API health p50 3 ms, p95 4 ms;
- word-to-PDF 82–228 ms sequential;
- 4 concurrent word-to-PDF 415 ms wall;
- API ~104–127 MiB / 2 GiB;
- web ~10–11 MiB / 256 MiB;
- temp output dirs 0 before/after;
- readiness free disk ~959 GB.

These are local measurements, not production-host guarantees.

---

## 7. Deployment plan for approval

| # | Item | Proposal |
| ---: | --- | --- |
| 1 | Hosting provider | Existing approved VPS if available; otherwise a new approved Linux host. No provider/credentials were supplied. |
| 2 | Server specification | Minimum 2 vCPU, 4 GB RAM, 40–80 GB SSD; Docker/Compose; private temp volume. |
| 3 | Estimated cost | $0 incremental on an existing approved host; approximately $10–30/month for a new small VPS. Not a quote. |
| 4 | Domain/DNS | `apos.nxtgensec.org` already on Cloudflare; current Next.js deployment must be backed up and explicitly replaced/re-routed. |
| 5 | TLS strategy | Cloudflare Tunnel/edge TLS preferred; direct VPS TLS with a valid certificate as fallback. |
| 6 | Reverse proxy | nginx container, same-origin `/api`, CSP and security headers. |
| 7 | Frontend | `apos-web` image serving the optimized Vite build with SPA fallback. |
| 8 | Backend | `apos-api` image, one Uvicorn worker, private port 8000. |
| 9 | Storage | Private `apos_tmp` Docker volume; no persistent user documents. |
| 10 | Backup | Daily config backup; secrets in a secret manager; no document backup. |
| 11 | Monitoring | `deploy/scripts/status.sh` + optional uptime-only external check; no document data. |
| 12 | Security | Exact host/origin, dev endpoints off, token-redacted logs, CSP/headers, no published API port. |
| 13 | Deployment commands | `APOS_RELEASE=<tag> deploy/scripts/deploy.sh`; tunnel `APOS_TUNNEL=1`; TLS overlay for direct VPS. |
| 14 | Rollback | `deploy/scripts/rollback.sh <previous-tag>`; restore DNS/tunnel route if cutover occurred. |
| 15 | Expected downtime | Seconds to a few minutes for container replacement; longer for DNS/tunnel cutover. |
| 16 | Outstanding risks | Existing live site conflict, no public TLS test, no user auth, Cloudflare client-IP handling, no real mobile/screen-reader tests. |

---

## 8. Approval required

Before public deployment, provide/approve:

1. Hosting target and access method.
2. Permission to replace or re-route the existing `apos.nxtgensec.org` site.
3. Backup and rollback plan for that existing site.
4. Cloudflare Tunnel creation/token **or** DNS/port/certificate change approval.
5. Maintenance window and expected downtime.
6. Cost approval if a new resource is required.
7. Confirmation that this repository’s Vite/FastAPI APOS is the intended
   production product.

Until then, APOS is running only at:

```text
http://127.0.0.1:8080
```

That URL is loopback-only and is not a public production URL.

---

## 9. Commands

```bash
# Local production simulation
APOS_ALLOW_LOCAL=1 APOS_RELEASE=phase10-local deploy/scripts/deploy.sh
deploy/scripts/status.sh
APOS_BASE_URL=http://127.0.0.1:8080 deploy/scripts/smoke-test.sh

# Production (after approval and env setup)
APOS_RELEASE=<timestamp> deploy/scripts/deploy.sh
APOS_TUNNEL=1 APOS_RELEASE=<timestamp> deploy/scripts/deploy.sh

# Rollback
deploy/scripts/rollback.sh <previous-release-tag>

# Backup/restore
deploy/scripts/backup.sh
deploy/scripts/restore.sh <archive.tar.gz> <target-directory>
```

---

## 10. Final stop condition

Phase 10 preparation is complete. No public deployment, DNS change, certificate
issuance, firewall opening or paid resource purchase was performed.

**STOP.** Public launch requires explicit approval and the missing external
infrastructure/access. Do not start another phase or make further product
changes without authorization.
