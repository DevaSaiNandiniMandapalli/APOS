# APOS Phase 10 — Infrastructure Configuration

**Date:** 22–23 November 2026  
**Status:** Production configuration prepared and locally built. Public hosting is not configured.

---

## 1. Container images

| Image | Role | Build file | Base |
| --- | --- | --- | --- |
| `apos-web:${APOS_RELEASE}` | Static frontend + reverse proxy | `deploy/docker/web.Dockerfile` | `node:22.14.0-alpine` build; `nginxinc/nginx-unprivileged:1.27.4-alpine` runtime |
| `apos-api:${APOS_RELEASE}` | FastAPI processing service | `deploy/docker/api.Dockerfile` | `python:3.12.10-slim-bookworm` |
| `cloudflare/cloudflared:2025.2.1` | Optional private tunnel | Compose profile `tunnel` | Pinned Cloudflare image |

Base image digests observed during the local build:

- `node:22.14.0-alpine`:
  `sha256:9bef0ef1e268f60627da9ba7d7605e8831d5b56ad07487d24d1aa386336d1944`
- `nginxinc/nginx-unprivileged:1.27.4-alpine`:
  `sha256:62a904036bfc0e4a4f2b556e34cbf17bc136b47fde8cdb4628762725f48c5782`
- `python:3.12.10-slim-bookworm`:
  `sha256:fd95fa221297a88e1cf49c55ec1828edd7c5a428187e67b5d1805692d11588db`
- `cloudflare/cloudflared:2025.2.1`:
  `sha256:03737f27c38ecfb257a55664953cac510727cf27052c51ddb7c8ff1a2b9969e1`

Dockerfile builds use the pinned `docker/dockerfile:1.7` frontend. Images are
tagged by release timestamp/name; `latest` is not used for APOS application
images.

---

## 2. Compose topology

Files:

- `deploy/compose/docker-compose.production.yml` — API, nginx, optional tunnel.
- `deploy/compose/docker-compose.tls.yml` — optional direct-VPS 80/443 overlay.

Networks:

- `internal` — `internal: true`; API and nginx; no direct outbound internet.
- `edge` — nginx and cloudflared; used for host port publishing/tunnel egress.

API:

- Not published to the host.
- `read_only: true` root, with `/tmp` tmpfs and the private temp volume.
- `no-new-privileges`, all capabilities dropped.
- `pids_limit: 256`, `mem_limit: 2g`, `cpus: 2.0`.
- Health check: `/api/health/ready`.

Web:

- Published only on `127.0.0.1:8080` for operations/smoke tests.
- `read_only: true` root with tmpfs for nginx cache/run/tmp.
- `no-new-privileges`, all capabilities dropped.
- `pids_limit: 128`, `mem_limit: 256m`, `cpus: 1.0`.
- Health check: `/healthz`.

Cloudflare Tunnel:

- Profile `tunnel`; not started by default.
- Requires `CLOUDFLARE_TUNNEL_TOKEN` supplied outside the repository.
- Attached to `internal` and `edge`; can reach nginx and Cloudflare.
- No public APOS port is required in tunnel mode.

---

## 3. Environment configuration

Template: `deploy/env/.env.production.example`  
Local simulation file: `deploy/env/.env.production` (ignored by Git; no secrets)

| Variable | Production value / purpose |
| --- | --- |
| `APOS_ENV` | `production` |
| `APOS_ALLOWED_HOSTS` | `apos.nxtgensec.org,127.0.0.1,localhost` |
| `APOS_ALLOWED_ORIGINS` | `https://apos.nxtgensec.org` |
| `APOS_CONVERSION_TEMP` | `/var/lib/apos/tmp` |
| `APOS_CONVERSION_CONCURRENCY` | `2` |
| `APOS_CONVERSION_TIMEOUT` | `120` |
| `APOS_CONVERSION_RATE_JOBS` | `20` |
| `APOS_CONVERSION_JOB_TTL` | `600` |
| `APOS_CONVERSION_MAX_BYTES` | `52428800` |
| `APOS_CONVERSION_MAX_PAGES` | `300` |
| `APOS_ENABLE_DEV_ENDPOINTS` | `0` |
| `APOS_ENABLE_LIBREOFFICE` | `0` |
| `APOS_LIBREOFFICE_PATH` | empty |
| `CLOUDFLARE_TUNNEL_TOKEN` | supplied only in tunnel mode, never committed |

The live `.env.production` is ignored. The local simulation values use
`127.0.0.1`/`localhost` and `http://127.0.0.1:8080`; the production template uses
the exact public host and HTTPS origin.

---

## 4. Local build and runtime evidence

Built locally:

- `apos-web:phase10-local`
- `apos-api:phase10-local`
- `apos-web:phase10-deploytest` / `phase10-final`
- `apos-api:phase10-deploytest` / `phase10-final`

Local runtime:

| Container | Status | Ports | Image |
| --- | --- | --- | --- |
| `apos-api-1` | healthy | internal 8000 only | `apos-api:phase10-local` |
| `apos-web-1` | healthy | `127.0.0.1:8080` | `apos-web:phase10-local` |

Local resource observations:

| Container | Memory limit | Observed memory |
| --- | ---: | ---: |
| API | 2 GiB | ~100–150 MiB |
| Web | 256 MiB | ~10–12 MiB |

Container and volume:

- `apos_tmp` is a private named volume.
- nginx has no access to the API temp volume.
- `docker compose down` does not remove the volume; use `down -v` only after
  confirming no active jobs and with operator approval.

---

## 5. Health and restart configuration

| Service | Liveness | Readiness | Restart |
| --- | --- | --- | --- |
| API | `/api/health` | `/api/health/ready` | `unless-stopped` |
| Web | `/healthz` | `/healthz` | `unless-stopped` |
| Tunnel | cloudflared process | Compose dependency on web health | `unless-stopped` |

The API readiness check verifies:

- writable temporary storage;
- at least 100 MB free disk;
- importable core engines;
- Office to PDF status (Conditional, not a core readiness failure).

The frontend `healthz` is served by nginx and does not proxy the API.

---

## 6. Commands

```bash
# Validate configuration
APOS_ALLOW_LOCAL=1 deploy/scripts/preflight.sh

# Build/start local production simulation
APOS_ALLOW_LOCAL=1 APOS_RELEASE=phase10-local deploy/scripts/deploy.sh

# Status
deploy/scripts/status.sh

# Smoke test
APOS_BASE_URL=http://127.0.0.1:8080 deploy/scripts/smoke-test.sh

# Production tunnel mode (approval required)
APOS_TUNNEL=1 APOS_RELEASE=<release> deploy/scripts/deploy.sh

# Direct TLS overlay (approval required)
docker compose -f deploy/compose/docker-compose.production.yml \
  -f deploy/compose/docker-compose.tls.yml \
  --env-file deploy/env/.env.production up -d
```

No real secrets are present in the repository. The local environment file is
ignored and contains only non-secret local values.
