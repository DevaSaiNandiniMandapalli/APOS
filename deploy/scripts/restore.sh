#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  printf 'Usage: %s <backup.tar.gz> <restore-directory>\n' "$0" >&2
  exit 2
fi

ARCHIVE="$1"
TARGET="$2"
if command -v cygpath >/dev/null 2>&1; then
  ARCHIVE="$(cygpath -u "$ARCHIVE")"
  TARGET="$(cygpath -u "$TARGET")"
fi
[ -f "$ARCHIVE" ] || { printf 'Missing archive: %s\n' "$ARCHIVE" >&2; exit 1; }

# Reject absolute paths and parent-directory traversal before extraction.
if tar -tzf "$ARCHIVE" | grep -E '(^/|(^|/)\.\.(/|$))' >/dev/null; then
  printf 'Unsafe path found in archive; refusing to restore.\n' >&2
  exit 1
fi

mkdir -p "$TARGET"
tar -xzf "$ARCHIVE" -C "$TARGET"
printf 'Restored configuration into %s\n' "$TARGET"
printf 'Secrets are not in this archive. Restore deploy/env/.env.production\n'
printf 'from the approved secret manager and chmod 600 before starting.\n'
