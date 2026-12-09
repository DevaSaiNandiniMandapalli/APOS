#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE="$ROOT/deploy/compose/docker-compose.production.yml"
ENV_FILE="${APOS_ENV_FILE:-$ROOT/deploy/env/.env.production}"
STATE="$ROOT/deploy/.state"
TARGET="${1:-}"
BASE_URL="${APOS_BASE_URL:-http://127.0.0.1:8080}"

[ -n "$TARGET" ] || { printf 'Usage: %s <release-tag>\n' "$0" >&2; exit 2; }
docker image inspect "apos-api:$TARGET" >/dev/null 2>&1 || { printf 'Missing image apos-api:%s\n' "$TARGET" >&2; exit 1; }
docker image inspect "apos-web:$TARGET" >/dev/null 2>&1 || { printf 'Missing image apos-web:%s\n' "$TARGET" >&2; exit 1; }

export APOS_RELEASE="$TARGET"
docker compose -f "$COMPOSE" --env-file "$ENV_FILE" up -d --no-build --remove-orphans

ready=0
for _ in $(seq 1 60); do
  if curl -fsS "$BASE_URL/healthz" >/dev/null 2>&1 \
    && curl -fsS "$BASE_URL/api/health/ready" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
[ "$ready" = "1" ] || { printf 'Rollback target did not become healthy.\n' >&2; exit 1; }

APOS_BASE_URL="$BASE_URL" "$ROOT/deploy/scripts/smoke-test.sh"
mkdir -p "$STATE"
printf '%s\n' "$TARGET" > "$STATE/current"
printf 'Rolled back to %s\n' "$TARGET"
