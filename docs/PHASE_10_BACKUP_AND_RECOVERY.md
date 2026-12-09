# APOS Phase 10 — Backup and Recovery

**Date:** 22–23 November 2026  
**Status:** Configuration backup and restore tested locally. No user documents are backed up by design.

---

## 1. What persists

APOS has no application database and no persistent document store.

| Data | Persisted? | Backup? |
| --- | --- | --- |
| User source documents | No | No |
| Converted outputs | Only until download/TTL | No |
| Job metadata/token | In-memory only | No |
| Application source | Repository/deployment artifact | Repository/image |
| Deployment configuration | Yes | Yes |
| Environment secrets | Yes, outside repository | **No** — secret manager only |
| TLS private keys/certificates | Yes | Separate encrypted secret backup |
| Logs | Operational | Not as a document backup |
| Database | None | Not applicable |

The backup is therefore a **configuration and deployment metadata backup**, not a
document backup.

---

## 2. Backup design

Script: `deploy/scripts/backup.sh`

Included:

- `deploy/` configuration (excluding `.env.production`, certs and state);
- `apps/apos-api/requirements.txt`;
- `apps/apos-web/package.json`;
- root `package.json`, `package-lock.json`, `README.md`, `.gitignore`;
- `docs/PHASE_10_*.md` when present.

Excluded:

- `deploy/env/.env.production` (may contain tunnel token);
- `deploy/certs/` (private keys);
- `deploy/.state/` (release metadata);
- `node_modules`, `.venv`, build output;
- acquired repositories;
- user temporary files;
- backups.

Output:

```text
backups/phase10/apos-config-<UTC timestamp>.tar.gz
backups/phase10/apos-config-<UTC timestamp>.tar.gz.sha256
```

---

## 3. Retention and RPO/RTO

| Item | Policy |
| --- | --- |
| Configuration backup frequency | Daily, and before each deployment |
| Retention | 30 daily backups, 3 monthly copies |
| Encryption | Host disk encryption at rest; encrypt archive if moved off-host |
| Access | Deployment operator only |
| RPO (configuration) | 24 hours |
| RTO | Target 1 hour on an approved host with images/registry access |
| RPO (documents) | Not applicable — no document persistence |
| Restore test | Required before each production release |

Secrets are excluded. Store the production `.env.production` and certificate
private keys in an approved secret manager with its own backup policy.

---

## 4. Restore procedure

```bash
deploy/scripts/restore.sh <archive.tar.gz> <target-directory>
```

The script:

1. verifies the archive exists;
2. rejects absolute paths and `..` traversal in archive entries;
3. extracts into the target directory;
4. reminds the operator to restore secrets separately and set mode `600`.

Then:

1. restore `deploy/env/.env.production` from the secret manager;
2. restore `deploy/certs/` from the encrypted certificate backup if using direct
   TLS;
3. validate with `deploy/scripts/preflight.sh`;
4. deploy the known-good release or restore images;
5. run `deploy/scripts/status.sh` and `deploy/scripts/smoke-test.sh`.

---

## 5. Local restore simulation

Performed:

- generated final archive
  `backups/phase10/apos-config-20261123T062531Z.tar.gz`;
- generated SHA-256 checksum;
- verified checksum with `sha256sum -c` → `OK`;
- restored into `.apos/restore-test-final2`;
- confirmed compose/nginx/deploy files and all 12 Phase 10 reports restored;
- confirmed `deploy/env/.env.production` was **not** in the archive;
- confirmed no user documents in the archive.

This proves the archive format, checksum and safe extraction path. It does not
prove a real host-loss recovery because no production host exists.

---

## 6. Full host-loss recovery

1. Provision an approved Linux host with Docker/Compose.
2. Restore the configuration archive to the approved path.
3. Restore secrets/environment and certificates from the secret manager.
4. Pull or build the pinned release images.
5. Start Compose with the tunnel or TLS overlay after approval.
6. Verify readiness/smoke tests.
7. Restore the Cloudflare route only after the origin is healthy.
8. Record recovery time and evidence.

No database restore is required.

---

## 7. What is not guaranteed

- Recovery of temporary user documents (intentionally not stored).
- Recovery of in-memory jobs lost on restart.
- Forensic erasure of deleted files.
- Recovery of secrets not stored in the secret manager.
- Recovery of an unbacked-up DNS/tunnel configuration.

These limits must be stated in production operations documentation.
