#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="${1:-$ROOT/backups/phase10}"
ARCHIVE="$DEST/apos-config-$STAMP.tar.gz"

mkdir -p "$DEST"

# Back up deployment configuration and manifests only. Temporary processing
# files are never backed up. The live .env.production is excluded because it
# may contain a Cloudflare tunnel token; restore secrets from a secret manager.
DOC_FILES=()
while IFS= read -r -d '' file; do
  DOC_FILES+=("${file#"$ROOT"/}")
done < <(find "$ROOT/docs" -maxdepth 1 -name 'PHASE_10_*.md' -print0)

tar -czf "$ARCHIVE" \
  --exclude='deploy/env/.env.production' \
  --exclude='deploy/certs' \
  --exclude='deploy/.state' \
  --exclude='node_modules' \
  --exclude='.venv' \
  --exclude='acquisitions' \
  --exclude='backups' \
  -C "$ROOT" \
  deploy \
  apps/apos-api/requirements.txt \
  apps/apos-web/package.json \
  package.json \
  package-lock.json \
  README.md \
  .gitignore \
  "${DOC_FILES[@]}"

sha256sum "$ARCHIVE" > "$ARCHIVE.sha256"
printf 'Backup written: %s\n' "$ARCHIVE"
printf 'Checksum: %s\n' "$ARCHIVE.sha256"
printf 'Secrets excluded: deploy/env/.env.production, deploy/certs\n'
