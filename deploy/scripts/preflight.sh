#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${APOS_ENV_FILE:-$ROOT/deploy/env/.env.production}"
COMPOSE_FILE="$ROOT/deploy/compose/docker-compose.production.yml"

fail() { printf 'PREFLIGHT FAILED: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || fail "docker is not installed"
docker info >/dev/null 2>&1 || fail "Docker daemon is not running"
docker compose version >/dev/null || fail "docker compose is not available"
[ -f "$ENV_FILE" ] || fail "missing environment file: $ENV_FILE"
[ -f "$ROOT/deploy/fixtures/smoke.pdf" ] || fail "missing smoke fixture"
[ -f "$ROOT/apps/apos-api/requirements.txt" ] || fail "missing API requirements"
[ -f "$ROOT/package-lock.json" ] || fail "missing npm lockfile"

grep -q '^APOS_ENV=production$' "$ENV_FILE" || fail "APOS_ENV must be production"
grep -q '^APOS_ENABLE_DEV_ENDPOINTS=0$' "$ENV_FILE" || fail "development endpoints must be disabled"
if [ "${APOS_ALLOW_LOCAL:-0}" = "1" ]; then
  grep -q '^APOS_ALLOWED_HOSTS=.*127\.0\.0\.1' "$ENV_FILE" || fail "local simulation needs 127.0.0.1 in APOS_ALLOWED_HOSTS"
  grep -q '^APOS_ALLOWED_ORIGINS=.*8080' "$ENV_FILE" || fail "local simulation needs the local 8080 origin"
else
  grep -q '^APOS_ALLOWED_HOSTS=.*apos\.nxtgensec\.org' "$ENV_FILE" || fail "APOS_ALLOWED_HOSTS must include the production host"
  grep -q '^APOS_ALLOWED_ORIGINS=https://apos\.nxtgensec\.org$' "$ENV_FILE" || fail "APOS_ALLOWED_ORIGINS must be the exact production origin"
fi

node - "$ROOT/apps/apos-web/src/lib/tools.ts" <<'NODE'
const fs = require("node:fs");
const source = fs.readFileSync(process.argv[2], "utf8");
const statuses = [...source.matchAll(/status: "(planned|in-development|conditional|available)"/g)].map((m) => m[1]);
const counts = statuses.reduce((acc, status) => ({ ...acc, [status]: (acc[status] ?? 0) + 1 }), {});
if (statuses.length !== 43 || counts.available !== 40 || counts.conditional !== 1 || counts.planned !== 2) {
  console.error("Registry totals changed:", JSON.stringify(counts));
  process.exit(1);
}
console.log("Registry: 43 tools / 40 available / 1 conditional / 2 planned");
NODE

if find "$ROOT/deploy" -type f -name '.env*' ! -name '.env.production.example' ! -name '.env.production' -print -quit | grep -q .; then
  fail "unexpected extra environment file in deploy"
fi

if stat -c '%a' "$ENV_FILE" >/dev/null 2>&1; then
  mode="$(stat -c '%a' "$ENV_FILE")"
  case "$mode" in
    600|400) ;;
    *) printf 'WARNING: %s mode is %s; use chmod 600 on the server.\n' "$ENV_FILE" "$mode" >&2 ;;
  esac
fi

docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" config -q
printf 'Preflight passed for %s\n' "$COMPOSE_FILE"
