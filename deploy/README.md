# APOS Deployment

**Status:** The new browser-local APOS (this repository, `apps/apos-web`) is
deployed to Cloudflare Workers at **https://apos.nxtgensec.org** (custom
domain, assets-only Worker, config in `apps/apos-web/wrangler.jsonc`).
Browser-local tools run fully on the live site. Server-dependent tools
(Office conversions, OCR, PDF Inspector) require the local APOS API
(`apps/apos-api`) on the visitor's own machine and say so honestly.
The docker/nginx/VPS path below remains a documented option for hosting
the backend publicly; it is not in use.

## Architecture

```text
Internet
  ↓
Cloudflare / TLS edge
  ↓
cloudflared (optional private tunnel)  or  host 80/443 → nginx 8080/8443
  ↓
nginx: static Vite build + /api reverse proxy
  ↓
FastAPI (one worker, no published port)
  ↓
/var/lib/apos/tmp (private Docker volume)
```

Only nginx is reachable from the host (or, in tunnel mode, only the tunnel
connects to nginx). The API is on an internal-only network and its port is never
published.

## Files

| Path | Purpose |
| --- | --- |
| `deploy/docker/api.Dockerfile` | Production API image, non-root, one Uvicorn worker |
| `deploy/docker/web.Dockerfile` | Vite build + unprivileged nginx runtime |
| `deploy/docker/nginx/` | CSP, security headers, SPA fallback, API proxy, redacted logs |
| `deploy/compose/docker-compose.production.yml` | api + web + optional Cloudflare Tunnel |
| `deploy/compose/docker-compose.tls.yml` | Optional direct-VPS 80/443 overlay |
| `deploy/env/.env.production.example` | Production environment template |
| `deploy/scripts/preflight.sh` | Registry/env/compose checks |
| `deploy/scripts/deploy.sh` | Build, start, health-check, smoke-test |
| `deploy/scripts/rollback.sh` | Revert to a previously built image tag |
| `deploy/scripts/smoke-test.sh` | HTTP headers, SPA, API, conversion, token checks |
| `deploy/scripts/backup.sh` | Configuration backup (secrets excluded) |
| `deploy/scripts/restore.sh` | Safe restore into a target directory |
| `deploy/scripts/status.sh` | Local operational status report |
| `deploy/cloudflared/tunnel-config.example.yml` | Optional locally managed tunnel example |

## Local production simulation

```bash
# Local-only env (already present on this machine, ignored by Git)
cp deploy/env/.env.production.example deploy/env/.env.production
# For local simulation, set APOS_ALLOWED_HOSTS=127.0.0.1,localhost,testserver
# and APOS_ALLOWED_ORIGINS=http://127.0.0.1:8080,http://localhost:8080

APOS_ALLOW_LOCAL=1 APOS_RELEASE=phase10-local \
  deploy/scripts/deploy.sh

# or directly:
APOS_RELEASE=phase10-local docker compose \
  -f deploy/compose/docker-compose.production.yml \
  --env-file deploy/env/.env.production up -d
```

Open `http://127.0.0.1:8080` (loopback only). Do not expose this port publicly.

## Production preparation

1. Copy the environment template to `deploy/env/.env.production` on the host.
2. Set exact host/origin, editor permissions (`chmod 600`), and limits.
3. Supply `CLOUDFLARE_TUNNEL_TOKEN` through a secret manager or host environment.
4. Run `APOS_RELEASE=<timestamp> deploy/scripts/deploy.sh`.
5. For tunnel mode add `APOS_TUNNEL=1`.
6. For direct TLS, mount certificates under `deploy/certs/` and add
   `-f deploy/compose/docker-compose.tls.yml`.
7. Verify with `deploy/scripts/smoke-test.sh`.

## Cloudflare Tunnel (recommended for the existing Cloudflare DNS)

Create a named tunnel in Cloudflare, route `apos.nxtgensec.org` to the tunnel,
and point the tunnel ingress at `http://web:8080`. The Compose sidecar uses a
token supplied at runtime; never commit the token or credentials JSON.

**This changes the live domain and is an approval-gated action.** The existing
Next.js deployment on the domain must be backed up and scheduled for replacement
before any tunnel route is changed.

## Direct VPS TLS

Use `docker-compose.tls.yml` only after opening ports 80/443 and obtaining a
valid certificate for `apos.nxtgensec.org`. The TLS config uses TLS 1.2/1.3 and
sends HSTS only on the TLS server. Do not use a self-signed certificate for
public production.

## Rollback

```bash
deploy/scripts/rollback.sh <previous-release-tag>
```

The deploy script stores the previous release in `deploy/.state/previous` after
a successful deployment. Image tags are the rollback unit because this
workspace is not a Git repository.

## Backup and restore

```bash
deploy/scripts/backup.sh
deploy/scripts/restore.sh <archive.tar.gz> <target-directory>
```

The backup excludes `deploy/env/.env.production` and `deploy/certs/` because
they contain secrets. Restore those separately from the approved secret manager
with `chmod 600`. User temporary documents are never backed up.

## Monitoring

`deploy/scripts/status.sh` reports container state, readiness, memory/CPU,
temporary storage, orphan count and recent redacted Nginx logs. Do not add an
external analytics or monitoring service that receives document contents.
Health checks use `/api/health` and `/api/health/ready`.

## Security invariants

- API port 8000 is not published.
- API runs one worker because the job store is in-memory.
- `/api/dev/*`, `/api/docs` and `/api/openapi.json` return 404 in production.
- CORS and TrustedHost use exact values, not wildcards.
- Nginx access logs redact download tokens; Uvicorn access logs are disabled.
- Nginx serves `.mjs` as JavaScript and `.wasm` as WebAssembly.
- CSP allows self-hosted scripts, workers, WASM and blob assets only.
- Temporary storage is a private volume, excluded from the public static root.

## Approval gate

Before public deployment, provide the hosting provider, server specifications,
monthly cost, DNS/TLS plan, expected downtime, backup window and rollback owner.
Do not change DNS, open public ports or replace the existing live site until
that approval is explicit.
