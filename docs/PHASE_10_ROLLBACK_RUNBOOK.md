# APOS Phase 10 — Rollback Runbook

**Date:** 22–23 November 2026  
**Status:** Rollback tested locally from `phase10-deploytest` and `phase10-final` to `phase10-local`; smoke passed.

---

## 1. Rollback unit

The workspace is not a Git repository. Rollback uses immutable Docker image tags:

- `apos-api:<release>`
- `apos-web:<release>`

Deployment writes:

```text
deploy/.state/current    -> active release tag
deploy/.state/previous   -> previous successful release tag
```

`deploy/.state` is ignored by Git and excluded from configuration backups.

---

## 2. Standard rollback

```bash
deploy/scripts/rollback.sh <previous-release-tag>
```

The script:

1. verifies both API and web images exist;
2. sets `APOS_RELEASE` to the target;
3. starts Compose with `--no-build`;
4. waits for `/healthz` and `/api/health/ready`;
5. runs the production smoke test;
6. updates `deploy/.state/current`.

Example tested:

```bash
deploy/scripts/rollback.sh phase10-local
```

Result:

- API and web recreated from `phase10-local`;
- both healthy;
- production smoke passed;
- `deploy/.state/current` set to `phase10-local`.

---

## 3. Rollback after a failed deploy

If `deploy.sh` fails before recording the new release, the previous tag remains
in `deploy/.state/previous`. Run:

```bash
deploy/scripts/rollback.sh "$(cat deploy/.state/previous)"
```

If the state files are lost, list images:

```bash
docker images --format '{{.Repository}}:{{.Tag}}' | grep '^apos-'
```

Choose the last known-good tag and run the rollback script.

---

## 4. DNS / tunnel rollback

If a public cutover was performed:

1. restore the previous Cloudflare DNS record or tunnel route in the dashboard;
2. confirm the old site responds;
3. keep the APOS containers running or stop them as appropriate;
4. verify HTTPS and the old site's health;
5. record the cutover and rollback times.

No DNS or tunnel change was performed in this phase.

---

## 5. TLS rollback

If a new certificate causes failure:

1. restore the previous `fullchain.pem`/`privkey.pem` from the approved secret
   store;
2. reload/restart nginx;
3. verify certificate chain, hostname and TLS 1.2/1.3;
4. do not disable HTTPS or enable a self-signed public certificate.

---

## 6. Data rollback

There is no application database and no persistent document store. No database
migration rollback is required.

Temporary files are disposable. Do not restore temp documents from backup
because they are intentionally not backed up.

Configuration rollback:

```bash
deploy/scripts/restore.sh <config-backup.tar.gz> <target-directory>
```

Restore secrets separately from the approved secret manager.

---

## 7. Verification after rollback

```bash
deploy/scripts/status.sh
APOS_BASE_URL=http://127.0.0.1:8080 deploy/scripts/smoke-test.sh
```

Confirm:

- web and API healthy;
- readiness 200;
- dev/docs/openapi 404;
- CSP/security headers present;
- one real API conversion/download succeeds;
- download token is single-use;
- temp output count returns to 0;
- registry remains 43 / 40 / 1 / 2.

---

## 8. Point of no return

The point of no return is changing the public DNS/tunnel route to this
deployment. Before that, rollback is local and low-risk. After that, rollback
must restore the previous public route as well as the previous images.

No public route change was made.
