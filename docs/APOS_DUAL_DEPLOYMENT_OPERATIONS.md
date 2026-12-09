# APOS Dual-Deployment Operations Model

**Date:** 24 November 2026  
**Decision:** Option C — keep the existing live APOS and the new Vite/FastAPI APOS independent  
**Status:** Operating model documented; **no deployment, DNS, Cloudflare, TLS or production change was made**

---

## 1. Purpose

This document defines how two separate APOS implementations are maintained without accidental coupling:

| Deployment | Identity | Current state |
| --- | --- | --- |
| **Live APOS** | Existing Next.js + Cloudflare Worker | Public at `https://apos.nxtgensec.org` |
| **New APOS** | Vite + FastAPI monorepo | Local only at `http://127.0.0.1:8080` |

They are separate products during this phase. They may share product ideas and documentation, but not runtime infrastructure, secrets, writable storage, source history or deployment commands.

---

## 2. Deployment identity card

| Item | Live APOS | New APOS |
| --- | --- | --- |
| Public URL | `https://apos.nxtgensec.org` | `http://127.0.0.1:8080` (loopback only) |
| Source | Public GitHub `DevaSaiNandiniMandapalli/APOS`, commit `1c42d965` | Local workspace; **no Git repository/history yet** |
| Framework | Next.js 16.4.5 static export + TypeScript Worker | React/Vite SPA + FastAPI |
| Hosting | Cloudflare Workers + static assets | Docker Compose: nginx + FastAPI |
| Edge/TLS | Cloudflare edge, Google Trust Services WE1 | Local HTTP; optional future tunnel/TLS not configured |
| Release unit | Git commit + Worker version | Container image tags (`apos-web:<tag>`, `apos-api:<tag>`) |
| Current release marker | Commit `1c42d965` | `deploy/.state/current` = `phase10-local` |
| API | `POST /api/ai` only | `/api/health`, conversion, security, inspection routes |
| API exposure | Public same-origin | Internal Docker network; only nginx on `127.0.0.1:8080` |
| Database | None claimed | None |
| Persistent documents | None claimed | None; private temp volume with TTL |
| Accounts | None | None |
| AI | Sarvam 105B | None generative; local extractive summary |
| Backup root | `backups/existing-live-apos/20261123T073821Z/` | `backups/phase10/` via `deploy/scripts/backup.sh` |
| Monitoring | Cloudflare dashboard/Worker observability | `deploy/scripts/status.sh`, health endpoints |
| Rollback | Worker version/redeploy | `deploy/scripts/rollback.sh <tag>` |
| Owner | Assigned operator (not documented here) | Assigned operator (not documented here) |

---

## 3. Source and history separation

### Live APOS

- Source of record: public repository at `1c42d965f71f2af819c3017af76b75e765c06f17`.
- Preserve the exact commit, Git bundle and source archive in the backup.
- Do not rewrite, force-push or replace the live history as part of new-repository work.
- Do not copy new-repository commits into the live repository without license/provenance review.

### New APOS

- The workspace currently has **no `.git` directory**, no remote and no history.
- Before collaborative or release work, create a **separate** repository/history. Do not reuse the live repository.
- Preserve the new repository’s own commits/tags; never merge the live history into it.
- Record the initial import/provenance in the first commit message.
- Do not copy live code into the new repository until `docs/APOS_OWNERSHIP_AND_LICENSE_REVIEW.md` gates are cleared.

### Shared documents

Documentation may reference both implementations, but must label which deployment a statement applies to. Avoid a single runbook that silently switches targets.

---

## 4. Environment and configuration separation

| Configuration | Live | New | Rule |
| --- | --- | --- | --- |
| Runtime config | `wrangler.jsonc` vars | `deploy/env/.env.production` | Never copy one to the other |
| Host/origin | `apos.nxtgensec.org` | `127.0.0.1`, `localhost` | Exact values only; no wildcards |
| AI key | Cloudflare Worker secret `SARVAM_API_KEY` | None | Never reuse/copy the live key |
| AI endpoint/model | Worker env overrides | N/A | New stack has no AI provider |
| Public API URL | Same-origin `/api/ai` | Internal `/api` | Never point live at new API |
| CORS | Same-origin + optional allowlist | `APOS_ALLOWED_ORIGINS` local only | Do not add the live domain to new CORS |
| TLS | Cloudflare-managed | Local HTTP; future TLS separate | No shared certificate/private key |
| Tunnel | No evidence in live path | Not configured | No shared tunnel token |
| Secrets | Cloudflare secret store | Future secret manager/host env | Separate stores, least privilege |

### Current local configuration (verified)

```text
APOS_ENV=production
APOS_ALLOWED_HOSTS=127.0.0.1,localhost,testserver
APOS_ALLOWED_ORIGINS=http://127.0.0.1:8080,http://localhost:8080
```

No secret value is recorded in this document.

---

## 5. Secret management

- Live `SARVAM_API_KEY` stays in the Cloudflare Worker secret store. It is never copied to the new repository, local `.env`, documentation or backup.
- New production secrets, if ever needed, must come from an approved secret manager or host environment, never Git.
- `deploy/env/.env.production` is gitignored and local-only; it must be mode `600` on a production host.
- Cloudflare API tokens, tunnel tokens, TLS private keys and certificate passwords are separate operator secrets.
- Rotate only the affected deployment’s secret during an incident. Do not rotate both as a shortcut.
- Do not print secrets in logs, shell history, screenshots, issues or reports.

---

## 6. Data and storage separation

| Data | Live | New | Shared? |
| --- | --- | --- | --- |
| User accounts | None | None | No |
| Application database | None claimed | None | No |
| Uploaded documents | Browser-local; no server store claimed | Browser + private temp volume | **No** |
| Temporary outputs | None public | `apos_tmp` Docker volume, TTL | **No** |
| Job metadata | None public | In-memory, one API worker | **No** |
| Preferences | Browser LocalStorage per origin | Browser LocalStorage per origin | **No** |
| Logs | Cloudflare edge/Worker | Container stdout/redacted nginx logs | **No** |
| Backups | Live backup root | `backups/phase10/` | **No** |

### Hard rules

1. Never mount the live backup directory into a new container.
2. Never mount `apos_tmp` into the live deployment or share it over NFS/SMB.
3. Never point the new API at a live document store (none is identified).
4. Never copy browser LocalStorage between origins.
5. Never put live user data into a new-repository test fixture.
6. If a future same-origin migration is considered, explicitly plan LocalStorage key collisions and cache/service-worker behavior.

---

## 7. Network and API isolation

| Boundary | Live | New |
| --- | --- | --- |
| Public ingress | Cloudflare edge → Worker/assets | Loopback `127.0.0.1:8080` only |
| API ingress | Same-origin `/api/ai` | nginx `/api` → private `api:8000` |
| API port published? | N/A (Worker) | **No** — `8000/tcp` internal only |
| CORS | Same-origin + optional allowlist | Exact local origins |
| CSP `connect-src` | Self + approved CDNs | Self + blob/data only |
| Tunnel | No evidence in live path | Not configured |
| Cross-deployment call | Not allowed | Not allowed |

### Prohibited configurations

- Do not add `https://apos.nxtgensec.org` to `APOS_ALLOWED_ORIGINS`.
- Do not add the new local origin to the live Worker `ALLOWED_ORIGINS`.
- Do not set live `NEXT_PUBLIC_APOS_API_URL` to the new API.
- Do not point a new frontend at the live `/api/ai`.
- Do not share a Cloudflare Tunnel token or route between deployments.
- Do not use the same hostname for both.
- Do not expose the new API port publicly to “test” it.

---

## 8. Deployment procedures

### Live APOS — authorized operator only

```text
1. Confirm approval and maintenance/rollback window.
2. Verify backup and current Worker version.
3. Extract exact source commit.
4. npm ci && npm run build.
5. Verify llms.txt/robots.txt hashes.
6. npx wrangler deploy (authenticated, approved account).
7. Verify routes, headers, TLS and /api/ai validation.
8. Record Worker version and result.
```

Do not run this from the new repository. Do not use the new Docker stack to “replace” the Worker.

### New APOS — local only in this phase

```text
1. Work from the new repository.
2. Use the local production compose stack or dev launcher.
3. Build images with an explicit release tag.
4. Start/verify on 127.0.0.1:8080 only.
5. Run local smoke/regression tests.
6. Stop or leave local; never expose publicly.
```

No public deployment is approved. Future Option B requires a separate approved subdomain, TLS, monitoring and backups.

### Release tagging

| Deployment | Release identifier | Rollback unit |
| --- | --- | --- |
| Live | Git commit + Cloudflare Worker version | Previous Worker version or exact commit redeploy |
| New | `apos-web:<tag>`, `apos-api:<tag>` | Previous image tag via `rollback.sh` |

Never use `latest` as a production tag.

---

## 9. Backup and restore separation

| Item | Live | New |
| --- | --- | --- |
| Backup root | `backups/existing-live-apos/20261123T073821Z/` | `backups/phase10/` |
| What is backed up | Public artifacts + exact source + bundle + metadata | Deployment/config manifests only |
| Secrets | Excluded | Excluded |
| User documents | Not backed up | Not backed up |
| Verification | `node scripts/verification/verify-existing-live-backup.mjs` | `deploy/scripts/backup.sh` + checksum |
| Restore test | Local PASS; remote BLOCKED | Local config restore PASS |
| Cadence | Verify weekly/monthly; before any change | Before each deployment; test quarterly |
| Cross-restore | **Never** | **Never** |

### Live backup cadence

- **Weekly:** run the verifier; record PASS/FAIL and timestamp.
- **Monthly:** re-check the manifest, source commit and public baseline hashes.
- **Before any live change:** re-run verifier, export current Cloudflare state, assign rollback owner.
- **On mismatch:** stop; do not “repair” by overwriting the backup; investigate and create a new backup.

### New backup cadence

- Before each image build/release.
- After any configuration change.
- Keep checksums; test restore into a clean directory.
- Never include `.env.production`, certs or tunnel tokens.

---

## 10. Monitoring and alerting

| Area | Live | New |
| --- | --- | --- |
| Edge | Cloudflare dashboard, Worker observability | N/A |
| App health | Public route checks, `/api/ai` validation | `/healthz`, `/api/health`, `/api/health/ready` |
| Container health | N/A | Docker health checks |
| Logs | Cloudflare/Worker (no document content) | Redacted nginx + API error logs |
| Alerts | Cloudflare/account configuration (not verified) | `status.sh`, local operator |
| Synthetic checks | 69-route public audit | 7-route local smoke |

Rules:

- Label alerts by deployment (`LIVE` vs `NEW-LOCAL`).
- Never send document content to a monitoring service.
- Do not use the live analytics property for new-stack traffic.
- Do not let a new-stack alert trigger a live deployment rollback.
- A shared on-call channel is acceptable only if alerts are clearly labeled.

### Current health snapshot (24 November 2026)

| Check | Result |
| --- | --- |
| Live home | 200, `server: cloudflare` |
| Live `llms.txt` | Hash `efc6082b...` |
| New `http://127.0.0.1:8080/healthz` | 200 `ok` |
| New `/api/health` | 200, `apos-api` 0.3.0 |
| New `/api/health/ready` | 200, ready; `officeToPdf: conditional` |
| New containers | `apos-web-1` healthy, `apos-api-1` healthy |
| New port exposure | Web `127.0.0.1:8080`; API `8000/tcp` internal only |

---

## 11. Release and change control

| Change type | Live | New |
| --- | --- | --- |
| Documentation | Allowed with review | Allowed with review |
| Dependency update | Requires build/test/backup/approval | Local build/test; no public effect |
| Feature addition | Requires parity/security/rollback review | Local feature work allowed |
| Public deployment | Explicit approval required | **Not authorized** |
| DNS/Cloudflare/TLS | Explicit approval required | **Not authorized** |
| Secret rotation | Approved operator only | Local only |

### Change freeze conditions

Freeze both deployments when:

- A live incident is active.
- A backup verification fails.
- Ownership/license review is unresolved for code being changed.
- A security incident involves shared credentials or infrastructure.
- A maintenance window is not staffed by a rollback owner.

---

## 12. Incident response

### Identify the deployment first

| Signal | Live | New |
| --- | --- | --- |
| Host | `apos.nxtgensec.org` | `127.0.0.1:8080` |
| Header | `server: cloudflare` | nginx headers, no Cloudflare |
| API | `/api/ai` | `/api/health`, conversion/security routes |
| Release | Worker commit/version | Image tag/state file |

### Rules

1. Do not fix a live incident by deploying the new stack.
2. Do not stop the live site to test the new stack.
3. Do not restore a new backup over live data.
4. Do not reuse a live secret in the new stack during recovery.
5. Preserve evidence before changing anything.
6. Escalate to the named owner; record the timeline.
7. If the deployments are confused, freeze both and verify URLs/headers before acting.

---

## 13. Routine operating calendar

| Cadence | Live | New |
| --- | --- | --- |
| Daily/weekly | Check 200/llms hash/API validation | Check health/readiness/containers |
| Weekly | Run backup verifier | Review local logs/status |
| Monthly | Review Cloudflare config/version; dependency/security watch | Dependency/license audit; rebuild test |
| Quarterly | Remote restore test when access exists; TLS/header review | Config restore test; image rollback test |
| Per release | Backup + build hash + smoke + rollback plan | Build/test/smoke + image tag + rollback tag |
| Per license change | Review notices/SBOM | Review notices/SBOM; no AGPL in default |

---

## 14. Cost and ownership separation

| Item | Live | New |
| --- | --- | --- |
| Hosting | Cloudflare plan + domain + Sarvam usage | Local $0 now; future host $5–$30/month |
| Billing owner | Not documented | Not documented |
| Support owner | Not documented | Not documented |
| Cost approval | Required for plan changes | Required for any public host |

Do not merge billing or cost centers without an explicit decision.

---

## 15. Decommission and sunset

No decommission is authorized.

If either deployment is ever retired:

- Export/verify its backup first.
- Preserve DNS/TLS/route rollback evidence.
- Announce and redirect only with approval.
- Do not delete the live backup or source history.
- Do not reuse its secrets or domain for the other deployment without review.

---

## 16. Current verification record

| Item | Result |
| --- | --- |
| Live status | 200; Cloudflare; unchanged |
| Local status | Web/API healthy; loopback only |
| Backup verifier | **PASS** — 79 artifacts, 184 checks, 0 failures (24 Nov 2026) |
| Exact source | `1c42d965f71f2af819c3017af76b75e765c06f17` |
| Incomplete backup | `20261123T073753Z` — do not use |
| Public deployment | **None** |
| DNS/Cloudflare/TLS changes | **None** |

---

## 17. Immediate operating rules

1. Live stays live; new stays local.
2. No shared secrets, storage, tunnel, domain or API origin.
3. No code copying until license/ownership review.
4. Verify the live backup weekly and before any change.
5. No public deployment without a separate approved plan.
6. Label every runbook, alert and document by deployment.
