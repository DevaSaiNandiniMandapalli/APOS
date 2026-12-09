#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE="$ROOT/deploy/compose/docker-compose.production.yml"
ENV_FILE="${APOS_ENV_FILE:-$ROOT/deploy/env/.env.production}"
STATE="$ROOT/deploy/.state"
RELEASE="${APOS_RELEASE:-$(date -u +%Y%m%dT%H%M%SZ)}"
BASE_URL="${APOS_BASE_URL:-http://127.0.0.1:8080}"
COMPOSE_ARGS=(-f "$COMPOSE" --env-file "$ENV_FILE")

if [ "${APOS_TUNNEL:-0}" = "1" ]; then
  COMPOSE_ARGS+=(--profile tunnel)
fi

"$ROOT/deploy/scripts/preflight.sh"
mkdir -p "$STATE"
if [ -f "$STATE/current" ]; then
  cp "$STATE/current" "$STATE/previous"
fi

export APOS_RELEASE="$RELEASE"
printf 'Building release %s\n' "$RELEASE"
docker compose "${COMPOSE_ARGS[@]}" build

printf 'Starting release %s\n' "$RELEASE"
docker compose "${COMPOSE_ARGS[@]}" up -d --remove-orphans

ready=0
for _ in $(seq 1 60); do
  if curl -fsS "$BASE_URL/healthz" >/dev/null 2>&1 \
    && curl -fsS "$BASE_URL/api/health/ready" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done

if [ "$ready" != "1" ]; then
  printf 'Release did not become healthy; rolling back if possible.\n' >&2
  if [ -f "$STATE/previous" ]; then
    "$ROOT/deploy/scripts/rollback.sh" "$(cat "$STATE/previous")"
  fi
  exit 1
fi

if ! APOS_BASE_URL="$BASE_URL" "$ROOT/deploy/scripts/smoke-test.sh"; then
  printf 'Smoke test failed; rolling back if possible.\n' >&2
  if [ -f "$STATE/previous" ]; then
    "$ROOT/deploy/scripts/rollback.sh" "$(cat "$STATE/previous")"
  fi
  exit 1
fi

printf '%s\n' "$RELEASE" > "$STATE/current"
printf 'Release %s is healthy.\n' "$RELEASE"
printf 'Rollback: deploy/scripts/rollback.sh %s\n' "$RELEASE"
