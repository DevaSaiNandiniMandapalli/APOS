#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BASE_URL="${APOS_BASE_URL:-http://127.0.0.1:8080}"
SMOKE_PDF="$ROOT/deploy/fixtures/smoke.pdf"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { printf 'SMOKE FAILED: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null || fail "missing command: $1"; }

need curl
need node
[ -f "$SMOKE_PDF" ] || fail "missing smoke PDF"
if command -v cygpath >/dev/null 2>&1; then
  SMOKE_PDF_ARG="$(cygpath -w "$SMOKE_PDF")"
else
  SMOKE_PDF_ARG="$SMOKE_PDF"
fi

curl -fsS "$BASE_URL/healthz" | grep -qx 'ok' || fail "frontend healthz"
curl -fsS "$BASE_URL/api/health" | grep -q '"status":"ok"' || fail "API liveness"
curl -fsS "$BASE_URL/api/health/ready" | grep -q '"status":"ready"' || fail "API readiness"
curl -fsS "$BASE_URL/" | grep -qi '<div id="root"' || fail "frontend HTML"
curl -fsS "$BASE_URL/tools/merge-pdf" | grep -qi '<div id="root"' || fail "SPA fallback"
curl -fsS "$BASE_URL/theme-init.js" | grep -q 'apos.theme' || fail "theme bootstrap"
curl -fsS "$BASE_URL/api/convert/capabilities" | grep -q '"mode":"local-service"' || fail "capabilities"
[ "$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/api/dev/status")" = "404" ] || fail "dev status exposed"
[ "$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/api/docs")" = "404" ] || fail "API docs exposed"
[ "$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/api/openapi.json")" = "404" ] || fail "OpenAPI exposed"

curl -sS -D "$TMP/headers.txt" -o /dev/null "$BASE_URL/"
grep -qi '^content-security-policy:' "$TMP/headers.txt" || fail "missing CSP"
grep -qi '^x-content-type-options: nosniff' "$TMP/headers.txt" || fail "missing nosniff"
grep -qi '^referrer-policy:' "$TMP/headers.txt" || fail "missing Referrer-Policy"
grep -qi '^x-frame-options: DENY' "$TMP/headers.txt" || fail "missing frame restriction"
grep -qi '^permissions-policy:' "$TMP/headers.txt" || fail "missing Permissions-Policy"
if [ "${APOS_EXPECT_HSTS:-0}" = "1" ]; then
  grep -qi '^strict-transport-security:' "$TMP/headers.txt" || fail "missing HSTS"
fi

curl -fsS \
  -F "file=@$SMOKE_PDF_ARG;type=application/pdf" \
  -F 'options={}' \
  "$BASE_URL/api/security/repair" > "$TMP/repair.json"
DOWNLOAD_URL="$(node -e 'const fs=require("fs");const d=JSON.parse(fs.readFileSync(0,"utf8"));process.stdout.write(d.downloadUrl||"")' < "$TMP/repair.json")"
[ -n "$DOWNLOAD_URL" ] || fail "no download URL from repair"
curl -fsS "$BASE_URL$DOWNLOAD_URL" -o "$TMP/repair.pdf"
head -c 5 "$TMP/repair.pdf" | grep -q '%PDF-' || fail "repaired output is not a PDF"
[ "$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL$DOWNLOAD_URL")" = "404" ] || fail "download token is reusable"

printf 'APOS production smoke test passed at %s\n' "$BASE_URL"
