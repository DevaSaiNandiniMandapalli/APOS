# APOS Phase 10 — Deployment Runbook

**Date:** 22–23 November 2026  
**Status:** Local production deployment and rollback verified. Public deployment is approval-gated and not performed.

---

## 1. Preconditions

- A host with Docker Engine 29+ and Docker Compose v5+ (or compatible).
- Repository checkout at the approved release.
- `deploy/env/.env.production` on the host, mode `600`, not committed.
- Exact production values for host, origin, temp path and limits.
- Cloudflare Tunnel token **or** approved DNS/ports/TLS certificate.
- A backup of any existing site on the target domain.
- A maintenance window and rollback owner.
- Explicit approval to change public traffic.

The local simulation used Docker Desktop on Windows. Production should use Linux
for consistent file permissions and container behavior.

---

## 2. Preflight

```bash
cd /opt/apos                 # or the approved checkout path

cp deploy/env/.env.production.example deploy/env/.env.production
chmod 600 deploy/env/.env.production
# Edit the file with exact production values. Do not commit it.

APOS_ENV_FILE=deploy/env/.env.production \
  deploy/scripts/preflight.sh
```

Preflight checks:

- Docker daemon and Compose;
- required files and fixture;
- `APOS_ENV=production`;
- development endpoints disabled;
- exact production host/origin;
- registry totals 43 / 40 / 1 / 2;
- compose configuration validity.

For local simulation only, set `APOS_ALLOW_LOCAL=1`.

---

## 3. Build and start

```bash
RELEASE="$(date -u +%Y%m%dT%H%M%SZ)"
export APOS_RELEASE="$RELEASE"
export APOS_ENV_FILE=deploy/env/.env.production

deploy/scripts/deploy.sh
```

The script:

1. runs preflight;
2. saves the previous release tag;
3. builds `apos-api:$RELEASE` and `apos-web:$RELEASE`;
4. starts Compose with the current environment;
5. waits for `/healthz` and `/api/health/ready`;
6. runs `deploy/scripts/smoke-test.sh`;
7. records `$RELEASE` in `deploy/.state/current`.

Do not run `docker compose up` with `latest` tags.

---

## 4. Tunnel mode

```bash
export CLOUDFLARE_TUNNEL_TOKEN='...'   # supplied by the approved secret store
APOS_TUNNEL=1 APOS_RELEASE="$RELEASE" deploy/scripts/deploy.sh
```

The Compose `cloudflared` profile joins the private API/web network and the edge
network. It connects outbound to Cloudflare; no inbound port is opened.

Before changing the live domain:

- create/confirm the tunnel;
- configure the public hostname route to `http://web:8080`;
- back up the current live site;
- schedule the cutover and rollback window;
- obtain explicit approval.

**Do not change DNS or the tunnel route in Phase 10 without approval.**

---

## 5. Direct VPS TLS mode

Only after DNS/firewall/certificate approval:

```bash
# Place fullchain.pem and privkey.pem in deploy/certs/
docker compose \
  -f deploy/compose/docker-compose.production.yml \
  -f deploy/compose/docker-compose.tls.yml \
  --env-file deploy/env/.env.production \
  up -d
```

The TLS overlay maps host 80/443 to nginx 8080/8443. Verify a publicly trusted
certificate, HTTP→HTTPS redirect and TLS 1.2/1.3 before enabling HSTS.

---

## 6. Verification

```bash
APOS_BASE_URL=https://apos.nxtgensec.org deploy/scripts/smoke-test.sh
APOS_BASE_URL=https://apos.nxtgensec.org APOS_EXPECT_HSTS=1 \
  deploy/scripts/smoke-test.sh
```

Production smoke checks:

- frontend `/healthz`;
- API liveness and readiness;
- SPA fallback;
- theme bootstrap;
- capability endpoint;
- dev/docs/openapi 404;
- CSP/nosniff/referrer/frame/permissions headers;
- a real PDF security operation and single-use download;
- no token reuse.

Browser verification:

```bash
APOS_BASE_URL=https://apos.nxtgensec.org \
  node scripts/verification/phase10-production-check.mjs
```

---

## 7. Post-deployment

- Run `deploy/scripts/status.sh`.
- Confirm API/web health.
- Confirm temp output count returns to 0 after downloads.
- Confirm no external requests from APOS pages.
- Confirm the 43/15 registry in the live UI.
- Record the release tag, image digests, deployment time and operator.
- Monitor readiness, disk and 5xx/429 rates.

---

## 8. Expected downtime

| Scenario | Expected downtime |
| --- | --- |
| First container start | seconds to ~1 minute |
| Redeploy with rolling container replacement | brief 502 window while nginx/API restart; use a maintenance window |
| Rollback to previous image | seconds to ~1 minute |
| Tunnel/DNS cutover | depends on DNS/Cloudflare propagation; plan a window |
| TLS certificate change | seconds after nginx reload |

No database migration is required.

---

## 9. Failure handling

If preflight fails, do not deploy.

If health or smoke fails:

1. collect `docker compose ps`, logs and `status.sh` output;
2. run `deploy/scripts/rollback.sh <previous-release>`;
3. verify rollback smoke;
4. preserve logs and report the failure.

If DNS/tunnel cutover fails, revert the Cloudflare route and keep the existing
site live.

---

## 10. Approval gate

Public deployment requires:

- hosting target and access;
- DNS/tunnel authority;
- permission to replace/re-route the existing Next.js site;
- backup and rollback plan for that site;
- maintenance window;
- cost approval, if any new resource is required;
- explicit written approval.

Until then, the verified deployment is local-only at
`http://127.0.0.1:8080`.
