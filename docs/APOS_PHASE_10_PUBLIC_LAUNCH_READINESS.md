# APOS Phase 10 — Public Launch Readiness

**Date:** 25 November 2026  
**Scope:** Technical and operational readiness for a future public launch of the new local APOS build  
**Current state:** **Local production preparation complete; public deployment NOT authorized and NOT performed**  
**Existing live APOS:** `https://apos.nxtgensec.org` — independent, HTTP 200, untouched  
**Classification:** **PUBLIC DEPLOYMENT NOT AUTHORIZED — LAUNCH BLOCKED**

---

## 1. Decision summary

APOS is technically deployable as a single-host Docker Compose stack. It is **not** launch-ready because the following are unresolved:

| Gate | State |
| --- | --- |
| Owner manual acceptance | **Not started** |
| D1 ownership/provenance | Pending |
| D2 root license/terms | Pending (`UNLICENSED`) |
| D3 notices/SBOM | Pending |
| D4 acquisitions | Pending |
| D5 AI policy | Pending (AI disabled) |
| D6 Git/private remote | Pending (no root Git) |
| D7 future development authorization | Pending |
| D8 qualified legal review | Pending |
| Privacy notice/terms | Not ready |
| Public monitoring/alerting | Not configured |
| Edge WAF/DDoS/abuse controls | Not configured |
| Public load/capacity test | Not performed |
| DNS/TLS/Cloudflare change approval | Not granted |
| Rollback rehearsal on target host | Not performed |
| Incident response/on-call | Not established |

**No public URL is claimed. No DNS, Cloudflare, TLS, hosting or live-APOS change was made.**

---

## 2. Current deployment architecture

```text
Internet (future, not active)
  ↓
TLS edge (Cloudflare or approved TLS terminator — not configured)
  ↓
nginx web container (unprivileged, read-only)
  ├─ static SPA + assets
  └─ /api proxy → internal Docker network
                     ↓
                 FastAPI API (non-root, read-only, one worker)
                     ├─ in-memory JobStore
                     ├─ private temp volume
                     └─ no database / no external services
```

Current local exposure:

- `127.0.0.1:8080` → web container.
- API port 8000 is internal only.
- Optional `cloudflared` tunnel profile exists but is inactive.
- Optional direct-TLS nginx profile exists but is inactive.

Images:

- `apos-web:p3.2a-local`
- `apos-api:p3.2a-local`

---

## 3. Launch options and domain decision

Option C is in force: the existing live APOS and the new local APOS remain independent.

| Option | Description | Decision state |
| --- | --- | --- |
| **C — keep independent (current)** | New APOS stays local; live site untouched | **In force** |
| A — new subdomain | Deploy new APOS to a separate hostname, keep live site | Requires owner/infra/DNS/TLS approval |
| B — replace live site | Replace or redirect the existing live APOS | Requires explicit owner approval, legal review, migration/rollback plan; not authorized |

Do **not** reuse, redirect or overwrite `apos.nxtgensec.org` without a written cutover decision. Do not change Cloudflare/DNS/TLS as part of this mission.

If a future launch uses a new subdomain, the owner must approve:

- Exact hostname.
- DNS ownership and TTL.
- TLS certificate/edge configuration.
- Cloudflare zone/proxy/WAF rules.
- Redirect/canonical behavior.
- Rollback DNS/TTL plan.

---

## 4. Build and release reproducibility

### 4.1 Current build

- Frontend: `npm ci` + `npm run build -w apps/apos-web`.
- Web image: multi-stage Node 22 build → unprivileged nginx 1.27.
- API image: Python 3.12.10 slim → non-root UID 10001.
- Compose pins image tags via `APOS_RELEASE`.
- No root Git, no release tag, no signed image digest, no registry.

### 4.2 Required release process

1. Freeze source and record the exact files/commit (requires D6 Git decision).
2. Build web/API images with a unique release tag.
3. Record image IDs/digests and dependency lockfiles.
4. Run typecheck, unit, API and full regression suites.
5. Run `npm audit`, `pip-audit`, license audit and SBOM generation (D3 policy).
6. Run the P3.2A, P1 and Phase 3–8 suites against the release image.
7. Run production smoke/security headers/network audit.
8. Run a public-scale load test on a staging host.
9. Obtain owner/legal/infrastructure approvals.
10. Deploy to the approved host; run smoke tests; monitor; retain rollback.

No release tag/digest/SBOM is claimed today.

---

## 5. Container and host hardening

| Control | Current | Launch requirement |
| --- | --- | --- |
| Non-root users | Yes (web 101, API 10001) | Keep |
| Read-only root | Yes | Keep |
| Capabilities | Dropped ALL | Keep |
| no-new-privileges | Yes | Keep |
| Resource limits | 256 MiB web; 2 GiB API; CPU/PID limits | Validate on host |
| Temp volume | Private named volume | Encrypt or accept risk |
| Docker socket | Not mounted into app containers | Keep |
| Host firewall | Local-only port | Allow only edge → web |
| API exposure | Internal only | Keep |
| Seccomp/AppArmor | Docker defaults | Consider custom profile |
| Image scanning | Not configured | Add before release |
| Log driver | Docker default/host | Configure bounded rotation |

The API must remain one worker unless the in-memory job/token architecture is redesigned. Horizontal scaling would break download tokens and job lookup.

---

## 6. TLS, domain and Cloudflare

### 6.1 Requirements

- HTTPS only for public traffic.
- HSTS at the TLS edge after HTTPS is verified.
- Secure TLS configuration (TLS 1.2/1.3; no obsolete ciphers).
- Certificate renewal and monitoring.
- No mixed content; CSP `connect-src 'self'`.
- Cloudflare/WAF/DDoS/rate limiting if Cloudflare is the edge.
- Origin lockdown so the public cannot bypass the edge to port 8080.

### 6.2 Current state

- Local HTTP origin intentionally has no HSTS.
- Optional direct-TLS nginx profile exists (`apos-tls.conf`) but is not active.
- Optional Cloudflare Tunnel profile exists but is inactive.
- No DNS/TLS/Cloudflare change was made.
- The domain currently serves a different live APOS.

### 6.3 Launch gate

Do not enable TLS/tunnel/DNS until:

- Owner approves the domain option.
- Certificate/edge ownership is confirmed.
- Rollback and TTL plan exists.
- The existing live APOS remains independent.
- Security headers/HSTS are verified on the public hostname.

---

## 7. Secrets management

| Secret | Current state | Launch requirement |
| --- | --- | --- |
| Cloudflare tunnel token | Variable in gitignored env; not inspected/exposed | Store outside repo; rotate if exposed; least privilege |
| TLS private key | Optional profile only; not configured | Secure mount/secret store; restrict access |
| AI provider key | None | Do not add until D5 |
| Signing keys | User-supplied per request; not stored | Keep ephemeral; never log |
| API keys | None | No client-side secrets |

Rules:

- No secrets in Git, images, frontend bundles, logs or docs.
- Use host/edge secret injection with least privilege.
- Rotate on suspicion.
- Restrict env file permissions.
- Do not print secret values in reports.

---

## 8. Health, monitoring, logging and alerting

### 8.1 Health endpoints

- `/healthz` — nginx liveness.
- `/api/health` — API liveness.
- `/api/health/ready` — temp storage, disk, core engines, LibreOffice status.
- `/api/convert/capabilities`, `/api/security/capabilities` — engine/limit status.

No filesystem paths or secrets are returned.

### 8.2 Current operations

- Docker health checks.
- `deploy/scripts/status.sh` for container state, readiness, CPU/memory, temp volume, orphan count and recent redacted logs.
- No external uptime monitor, alerting, pager or log aggregation.

### 8.3 Launch requirements

| Signal | Warning | Critical |
| --- | --- | --- |
| `/api/health/ready` | 2 consecutive failures | 5 consecutive failures |
| `/healthz` | 2 consecutive failures | 5 consecutive failures |
| Temp disk free | <10% or <5 GB | <5% or <1 GB |
| Orphan output dirs | >50 | >200 |
| API memory | >80% of 2 GiB for 5 min | >95% or OOM restart |
| Web memory | >80% of 256 MiB | >95% |
| HTTP 5xx | >1% over 5 min | >5% over 5 min |
| HTTP 429 | Sustained increase | Sustained high |
| Tunnel/edge | Disconnected 1 min | Disconnected 5 min |

External monitoring must check only health/readiness endpoints. Do not send document names, contents or download URLs to monitoring services.

### 8.4 Logging

- nginx JSON access log; download tokens redacted.
- API access log disabled.
- No document contents/passwords/private keys in logs.
- Configure bounded Docker log rotation.
- Do not ship logs to a third party without privacy review.

---

## 9. Rate limiting, abuse and WAF

Current local controls:

- 20 jobs/minute/IP (in-memory).
- 2 concurrent conversions.
- 50 MB/300-page limits.
- 120 s timeout.
- Container resource limits.

Public controls still required:

- Edge rate limiting/WAF/DDoS protection.
- Per-IP and global quotas.
- Abuse monitoring and blocking.
- Request-size/time limits at the edge.
- Bot/automation policy.
- Cost/CPU abuse alerts.
- Acceptable-use policy.

Per-IP in-memory limits are not sufficient against distributed abuse. Public anonymous processing is a launch-gating risk.

---

## 10. Backup, restore and disaster recovery

### 10.1 What must be backed up

- Deployment configuration (Compose, nginx, env references — not secrets in plain backups).
- Release image identifiers/digests.
- TLS/edge configuration (in the edge’s own backup).
- Any future persistent configuration.
- **Not** user documents: APOS does not persistently store them.

### 10.2 Current backup state

- Existing live APOS authoritative backup: `backups/existing-live-apos/20261123T073821Z/`.
- Verification: **PASS — 79 artifacts / 184 checks**.
- The incomplete earlier backup `20261123T073753Z` must not be substituted.
- No new-APOS production backup/restore has been performed because no public deployment exists.

### 10.3 Restore/DR requirements

- Documented restore on the target host.
- Tested restore of configuration/images.
- RTO/RPO defined by owner.
- DNS/TLS rollback.
- Temp volume is ephemeral; no document restore is promised.
- Incident contact and decision authority.

---

## 11. Rollback

Current local scripts: `deploy/scripts/rollback.sh`, `deploy/.state/current`, `deploy/.state/previous`.

Launch rollback requirements:

1. Keep the previous known-good image tag.
2. Record current/previous state before deployment.
3. Verify health/smoke after rollback.
4. Keep DNS/TTL low enough for edge rollback.
5. Do not roll back by overwriting the existing live APOS.
6. Preserve logs/evidence.
7. Communicate status to users if public.

Rollback must be rehearsed on the target host before launch.

---

## 12. Privacy, terms, accessibility and legal

| Item | State | Launch requirement |
| --- | --- | --- |
| Privacy notice | Not ready | Publish accurate data flow, retention, subprocessors, cookies/storage |
| Terms/acceptable use | Not ready | Publish terms and abuse policy |
| Root license | `UNLICENSED` | D2 |
| Third-party notices/SBOM | Not published | D3 |
| Ownership | Not attested | D1 |
| Legal review | Not performed | D8 |
| Accessibility statement | Not published | Document conformance/limitations |
| Cookie consent | No analytics/cookies found | Reassess if analytics added |
| AI disclosure | No AI runtime | Required before AI enablement |
| Data retention | Temp deletion only; not forensic erasure | State honestly |

Privacy notice must explain:

- Browser-local vs local-service processing.
- No account/database.
- Temporary upload/output retention and deletion.
- No external AI/analytics by default.
- Download token behavior.
- Hosting/edge subprocessors.
- User responsibilities for sensitive documents.
- Contact and rights process.

---

## 13. Browser support and accessibility

Current automated evidence:

- 828/828 layout checks.
- 207/207 theme checks.
- 138/138 contrast pages.
- 2/2 keyboard checks.
- 0 failures in the current Phase 9 run.

Launch requirements:

- Manual Edge/Chrome/Firefox checks.
- Mobile 390×844 and desktop 1440×900.
- Keyboard-only critical flows.
- Screen-reader spot checks.
- Document browser support matrix and known limitations.
- Do not claim WCAG conformance without a formal audit.

---

## 14. Capacity and performance

Current local evidence:

- API health p50/p95: 5/7 ms.
- Word→PDF sequential: 321/114/103 ms.
- Four concurrent conversions: 568 ms wall.
- P3.2A 300 pages: 891 ms.
- Idle API memory: 139.8 MiB / 2 GiB.
- Idle web memory: 12.86 MiB / 256 MiB.

Not validated:

- Public concurrency.
- Sustained load/soak.
- 20-file batch behavior.
- Per-job peak memory.
- Large-file behavior outside P3.2A.
- Edge/CDN/TLS overhead.
- DDoS/abuse behavior.

Before launch, run a staging load test at expected concurrency and file sizes, and set capacity/alert thresholds.

---

## 15. Incident response

Minimum plan:

1. **Detect:** health/alert/monitor.
2. **Contain:** disable public traffic/edge, scale down, block abusive sources.
3. **Assess:** logs, health, temp volume, image integrity.
4. **Eradicate:** patch/rollback, rotate secrets, rebuild.
5. **Recover:** restore known-good image, verify health/smoke.
6. **Notify:** owner/users/legal as required.
7. **Review:** post-incident report, corrective actions.

Contacts, authority, legal notification duties and public communication templates are not established.

---

## 16. Go/no-go checklist

### Must be complete before public launch

- [ ] Owner manual acceptance signed.
- [ ] No open Critical/High product bugs.
- [ ] Medium bugs fixed or explicitly accepted.
- [ ] D1–D4, D6, D8 resolved; D5 if AI is in scope.
- [ ] Root license/terms/privacy notice published.
- [ ] Third-party notices/SBOM policy approved.
- [ ] Qualified legal review completed.
- [ ] Public domain/edge option approved.
- [ ] TLS/HSTS/WAF/rate limiting configured and verified.
- [ ] External monitoring/alerting/on-call active.
- [ ] Backup/restore/DR tested on target host.
- [ ] Rollback rehearsed.
- [ ] Staging load/security test passed.
- [ ] Capacity thresholds set.
- [ ] Incident response/contacts documented.
- [ ] Existing live APOS remains independent or an approved cutover plan exists.
- [ ] Final release tag/image digest/SBOM recorded.

### Current result

**NO-GO.** None of the public-launch gates above is fully satisfied.

---

## 17. Conclusion

The local build is a credible, privacy-first, containerized product with real tools and strong local evidence. It is **not** a public service yet. A responsible launch requires owner acceptance, governance/legal clearance, edge security/monitoring, capacity validation and a rehearsed rollback.

**PUBLIC DEPLOYMENT NOT AUTHORIZED.**
