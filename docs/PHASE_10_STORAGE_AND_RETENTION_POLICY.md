# APOS Phase 10 — Storage and Retention Policy

**Date:** 22–23 November 2026  
**Status:** Temporary storage architecture verified locally. No user documents are persistently stored.

---

## 1. Storage model

APOS has no application database and no persistent document store.

| Data | Location | Persistence |
| --- | --- | --- |
| Uploaded document | API temporary input workspace | Deleted after operation |
| Converted output | API temporary output job directory | Deleted after download or TTL |
| Browser-local document | Browser memory / object URLs | Released on reset/tab close |
| Job metadata/token | In-memory `JobStore` | Lost on API restart |
| Configuration | Host files / environment | Persistent, no documents |
| Logs | Container stdout / host log collector | Operational only, no document contents |
| Backups | Configuration archive | No documents, no secrets |

The production Compose file mounts the private named volume `apos_tmp` at
`/var/lib/apos/tmp`. nginx has no access to this volume.

---

## 2. Filesystem layout

Container:

```text
/app                         read-only application
/tmp                         tmpfs, runtime scratch
/var/lib/apos/tmp            writable private volume
  apos-conv-in-*             per-request input
  apos-conv-out-*            output job directory
  apos-sec-in-*              security input
  apos-sec-out-*             security output
  apos-inspect-*             inspection workspace
```

- The API runs as UID 10001, not root.
- `tempfile.mkdtemp` creates job directories with restrictive permissions on
  Linux (`0700`).
- Output filenames are sanitized basenames; no client path is used.
- No directory listing is served by nginx.
- The volume is outside `/usr/share/nginx/html` and outside the static root.

---

## 3. Lifecycle

1. Upload is streamed into a per-request temporary input directory.
2. Output is written to an isolated output job directory.
3. A single-use token is created and returned to the browser.
4. On successful download, the job directory is removed.
5. If not downloaded, the job expires after 600 seconds and is cleaned up.
6. At API startup and every 60 seconds, an orphan sweep removes abandoned
   `apos-conv-out-*` / `apos-sec-out-*` directories older than one hour.
7. Active jobs are preserved by resolving their directories before deletion.

The one-hour orphan threshold is deliberate: it avoids racing a job that was
just created by a process whose in-memory registry is not visible to the sweeper.

---

## 4. Limits

| Limit | Value |
| --- | ---: |
| Local-service upload | 50 MB |
| Request body (nginx) | 60 MB |
| PDF pages | 300 |
| Conversion timeout | 120 s |
| Concurrent jobs | 2 |
| Jobs per minute | 20 |
| Job TTL | 600 s |
| Inspector pages | 300 |
| Inspector fonts/images | 500 / 1,000 |
| OCR pages | 25 |

These limits are enforced before or during parsing; they are not raised for
deployment.

---

## 5. Monitoring and capacity

`deploy/scripts/status.sh` reports:

- container health and resources;
- `df -h /var/lib/apos/tmp`;
- count of output directories;
- recent redacted logs.

Local baseline:

- temporary output directories before/after the production performance run: 0 / 0;
- free disk reported by readiness: approximately 960,098 MB;
- API memory: ~100–150 MiB of a 2 GiB limit;
- web memory: ~10–12 MiB of a 256 MiB limit.

Recommended production alerts:

| Signal | Threshold |
| --- | --- |
| API readiness | 2 consecutive failures |
| Web `/healthz` | 2 consecutive failures |
| Temp disk free | below 10% or below 5 GB |
| Orphan output count | above 50 |
| API memory | above 80% of limit for 5 minutes |
| Repeated 5xx/429 | sustained increase |

No external analytics/monitoring service is configured. Any external uptime
monitor should check only health/readiness endpoints, never documents.

---

## 6. Deletion semantics

APOS uses normal filesystem deletion (`shutil.rmtree`, TemporaryDirectory
cleanup, single-use job consumption). It does **not** claim:

- forensic erasure;
- secure overwrite of disk sectors;
- deletion from hypervisor/backup/snapshot storage;
- deletion from host-level logs or crash dumps.

Production documentation must state the actual behavior. If the threat model
requires stronger erasure, use encrypted ephemeral storage or a dedicated
ephemeral volume with an approved destruction process.

---

## 7. Backup exclusion

The configuration backup explicitly excludes:

- `deploy/env/.env.production` (may contain a tunnel token);
- `deploy/certs/` (private keys/certificates);
- `deploy/.state/` (release metadata);
- temporary user documents;
- node modules, virtual environments and generated build output.

No user document is backed up because the product does not retain user documents.
Restore secrets separately from the approved secret manager and `chmod 600`
before starting the service.

---

## 8. Operational commands

```bash
# Inspect temporary volume and orphan count
deploy/scripts/status.sh

# Remove APOS containers but keep the volume
docker compose -f deploy/compose/docker-compose.production.yml \
  --env-file deploy/env/.env.production down

# DANGER: removes the temporary volume. Use only after confirming no active
# jobs, with operator approval. No user document should be relied on afterwards.
docker compose -f deploy/compose/docker-compose.production.yml \
  --env-file deploy/env/.env.production down -v
```

Do not run `down -v` as routine cleanup in production.

---

## 9. Verification

| Check | Result |
| --- | --- |
| Temp volume mounted at `/var/lib/apos/tmp` | Pass |
| API runs non-root | Pass |
| Temp volume not mounted in nginx | Pass |
| Output dirs removed after download | Pass (0 before/after smoke/performance) |
| Orphan sweep active | Pass (Phase 9 regression + runtime) |
| Readiness checks temp write | Pass |
| Backup excludes secrets/temp docs | Pass |
| No database/Redis/cloud document storage | Pass |
