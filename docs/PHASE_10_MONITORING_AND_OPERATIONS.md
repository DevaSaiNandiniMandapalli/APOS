# APOS Phase 10 — Monitoring and Operations

**Date:** 22–23 November 2026  
**Status:** Local operational health script works. No external monitoring service is configured.

---

## 1. Operational model

APOS is a single-host, two-container deployment:

- `apos-web` — nginx static/proxy.
- `apos-api` — one FastAPI worker.
- Optional `cloudflared` — outbound tunnel sidecar.

The API has no database, so there is no database health check, migration or
backup job. The critical operational resources are disk, memory, API
availability, temporary-file cleanup and tunnel/edge connectivity.

---

## 2. Health endpoints

| Endpoint | Purpose | Exposure |
| --- | --- | --- |
| `/healthz` | nginx liveness | Public/edge or local |
| `/api/health` | API liveness | Through nginx |
| `/api/health/ready` | temp storage, disk, core engines | Through nginx |
| `/api/convert/capabilities` | conversion engines/limits | Through nginx |
| `/api/security/capabilities` | security engines/limits | Through nginx |

`/api/health/ready` returns `200` only when temporary storage is writable, disk
space is at least 100 MB and core engines import. Office to PDF is reported as
`conditional` and does not fail readiness.

Health responses contain no filesystem paths or secrets.

---

## 3. Status command

```bash
deploy/scripts/status.sh
```

It reports:

- Compose container state and health;
- API liveness and readiness JSON;
- container CPU/memory versus limits;
- temporary volume size/free space;
- orphan output-directory count;
- recent nginx logs (download tokens redacted).

The script is suitable for an operator console or a scheduled local job. It is
not a replacement for external uptime monitoring.

---

## 4. Local baseline

From `docs/verification/phase10-production-performance.json`:

| Metric | Baseline |
| --- | ---: |
| Frontend first byte | 94 ms (warm local cache) |
| Main JS asset | 430,437 bytes / 24 ms |
| API health p50/p95 | 3 ms / 4 ms |
| API health max | 5 ms |
| Sequential word-to-PDF | 82–228 ms |
| 4 concurrent word-to-PDF | 415 ms wall |
| API memory | ~104–127 MiB / 2 GiB |
| Web memory | ~10–11 MiB / 256 MiB |
| Temp output dirs | 0 |
| Readiness free disk | ~959 GB |

These baselines are local and should be re-established on the production host.

---

## 5. Alert thresholds

Recommended for the production host:

| Signal | Warning | Critical |
| --- | --- | --- |
| `/api/health/ready` | 2 consecutive failures | 5 consecutive failures |
| `/healthz` | 2 consecutive failures | 5 consecutive failures |
| Temp disk free | < 10% or < 5 GB | < 5% or < 1 GB |
| Orphan output dirs | > 50 | > 200 |
| API memory | > 80% of 2 GiB for 5 min | > 95% or OOM restart |
| Web memory | > 80% of 256 MiB | > 95% |
| HTTP 5xx rate | > 1% over 5 min | > 5% over 5 min |
| HTTP 429 rate | sustained increase | sustained high rate |
| Tunnel disconnected | 1 minute | 5 minutes |

Any external monitor must check only health/readiness endpoints. Do not send
document names, contents or download URLs to monitoring services.

---

## 6. Logging

- nginx uses one JSON access log to stdout.
- Download paths are redacted.
- Uvicorn access logs are disabled.
- API errors do not log document contents, passwords, certificate passwords or
  private keys.
- Container logs are available through `deploy/scripts/status.sh` or the host's
  container log driver.
- Log rotation is the host/Docker responsibility; configure a bounded driver or
  host log rotation.
- Do not ship logs to a third party without a privacy review.

---

## 7. Incident procedures

### API unhealthy / readiness failing

1. `deploy/scripts/status.sh`
2. `docker compose ... logs --tail=200 api`
3. Check temp disk and permissions.
4. If the release is faulty, `deploy/scripts/rollback.sh <previous>`.
5. If the temp volume is full, stop new processing, remove only confirmed orphan
   directories, and expand/inspect the volume.

### Web unhealthy / 502

1. Check `docker compose ps`.
2. Check API health from the host/container network.
3. Restart web; verify `/healthz` and API readiness.
4. Roll back if the web image is faulty.

### Tunnel/edge down

1. Check `cloudflared` container logs/status.
2. Confirm outbound network and token validity.
3. Restore the previous tunnel route if the new cutover failed.
4. Keep the origin local; do not open public API ports as a workaround.

### Disk pressure

1. Identify `apos_tmp` usage.
2. Confirm active jobs before deleting anything.
3. Let the one-hour orphan sweep run; if necessary, remove only validated orphan
   output directories.
4. Expand the volume or adjust retention with approval.

### Compromised secret

1. Rotate the Cloudflare tunnel token/certificate in the approved secret store.
2. Recreate the affected container.
3. Review logs for misuse without exporting document data.
4. Follow the incident and notification policy.

---

## 8. No external monitoring purchased

No Datadog, Sentry, New Relic, analytics or external log service was configured.
This is intentional for privacy and cost control. The production approval gate
must state whether an external uptime-only monitor is required.
