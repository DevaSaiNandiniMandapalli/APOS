#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE="$ROOT/deploy/compose/docker-compose.production.yml"
ENV_FILE="${APOS_ENV_FILE:-$ROOT/deploy/env/.env.production}"

printf 'APOS operational status\n\n'
docker compose -f "$COMPOSE" --env-file "$ENV_FILE" ps
printf '\nHealth:\n'
curl -fsS http://127.0.0.1:8080/api/health || true
printf '\nReadiness:\n'
curl -fsS http://127.0.0.1:8080/api/health/ready || true
printf '\nContainer resources:\n'
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.NetIO}}\t{{.BlockIO}}' apos-api-1 apos-web-1 || true
printf '\nTemporary storage:\n'
docker compose -f "$COMPOSE" --env-file "$ENV_FILE" exec -T api sh -c \
  "df -h /var/lib/apos/tmp; printf 'orphan_count='; find /var/lib/apos/tmp -maxdepth 1 -type d -name 'apos-*-out-*' | wc -l" || true
printf '\nRecent web log lines (download tokens are redacted):\n'
docker compose -f "$COMPOSE" --env-file "$ENV_FILE" logs --tail=20 web || true
