# APOS Phase 10 — API and Backend Hardening

**Date:** 22–23 November 2026  
**Status:** Production configuration implemented and locally verified. No public API is exposed.

---

## 1. Production mode

`APOS_ENV=production` changes the API surface:

| Surface | Development | Production |
| --- | --- | --- |
| `/api/docs` | Enabled | **404** |
| `/api/openapi.json` | Enabled | **404** |
| `/api/dev/status` | Enabled | **404** |
| `/api/dev/projects` | Enabled | **404** |
| `/api/dev/logs/*` | Enabled | **404** |
| `/api/dev/echo` | Enabled | **404** |
| API Playground dev endpoints | Visible | Hidden in production build |
| `/api/health` | Enabled | Enabled |
| `/api/health/ready` | Enabled | Enabled |
| Conversion/security/inspection routes | Enabled | Enabled |

The production subprocess regression test checks exact status codes:

```text
dev status 404, dev echo 404, docs 404, openapi 404, health 200,
readiness 200, production host 200, evil host 400
```

Evidence: `apps/apos-api/tests/test_phase10.py`; API suite **46/46**.

---

## 2. Host validation

`TrustedHostMiddleware` remains enabled.

Development default:

```text
127.0.0.1, localhost, ::1, testserver
```

Production template:

```text
apos.nxtgensec.org, 127.0.0.1, localhost
```

The loopback entries exist only for container health checks. A spoofed
`Host: evil.example` returns HTTP 400 through nginx and directly on the API.

---

## 3. CORS

Allowed origins are environment-driven:

```text
APOS_ALLOWED_ORIGINS=https://apos.nxtgensec.org
```

No wildcard origin is configured. Development uses local 5173/4173 origins.
Production local simulation uses the same-origin 8080 origin.

Verified locally:

- local origin preflight → 200;
- `https://evil.example` preflight → 400;
- no wildcard `Access-Control-Allow-Origin`.

---

## 4. Reverse proxy and forwarded headers

nginx sends:

```text
Host $host
X-Real-IP $remote_addr
X-Forwarded-For $proxy_add_x_forwarded_for
X-Forwarded-Proto $scheme
Connection ""
```

Uvicorn runs with:

```text
--proxy-headers
--forwarded-allow-ips=*
```

This is safe only because the API port is not published and nginx is the sole
private peer. If the API port is ever published, `forwarded-allow-ips=*` must be
removed or restricted.

Residual consideration: behind Cloudflare Tunnel, the client IP seen by nginx
may be the tunnel/container address rather than the end-user address. The
current single-user/local-first model is not materially affected, but a public
multi-user deployment should configure trusted real-IP handling deliberately.

---

## 5. Logging and token privacy

- Uvicorn access logs are disabled in production (`--no-access-log`).
- nginx access logs use a custom JSON format.
- Download URLs are rewritten to `/api/.../download/[redacted]`.
- API errors are logged without document contents, passwords or private keys.
- No API keys or cloud credentials are present.
- Readiness and health responses do not expose filesystem paths.

Verified: nginx logs show `GET /api/security/download/[redacted]` for both
successful and rejected downloads. No raw token was present in the tested log
lines.

---

## 6. Error behavior

- Known `ConversionError` responses return stable codes and safe messages.
- Unexpected conversion failures return a generic local-service error.
- `HTTPException` and FastAPI defaults do not include stack traces in production.
- Production docs/openapi are disabled.
- No internal path or environment value is returned in health/readiness.

The conversion/security routers retain their bounded error taxonomy and status
codes (`400`, `404`, `413`, `422`, `429`, `500`, `503`, `504`).

---

## 7. Request and processing controls

Retained from Phase 9:

- 50 MB local-service upload.
- 300 PDF pages.
- 120-second job timeout.
- 2 concurrent jobs.
- 20 jobs per 60 seconds.
- 10-second semaphore wait.
- 600-second download TTL.
- Single-use download tokens.
- Zip/OOXML validation limits.
- Per-route size/content-length checks.
- Temp-directory isolation and orphan cleanup.

Production nginx adds:

- `client_max_body_size 60m`.
- `proxy_request_buffering off`.
- `proxy_buffering off`.
- 180-second read/send timeout.
- 10-second connect timeout.

---

## 8. One-worker requirement

The API runs one Uvicorn worker. This is required because `JobStore` is
process-local. The container command is explicit:

```text
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
  --no-access-log --no-server-header --proxy-headers
  --forwarded-allow-ips=* --timeout-keep-alive 65
```

Do not add workers or replicas without a shared job store and a new concurrency
review.

---

## 9. API Playground

Production build filters out `/api/dev/*`. The production API also returns 404 if
someone tries those paths directly. The Playground still works with:

- `GET /api/health`
- `GET /api/convert/capabilities`
- `GET /api/security/capabilities`

It remains an allowlisted explorer, not a proxy.

---

## 10. Verification

| Check | Result |
| --- | --- |
| API/pytest | 46/46 |
| Production dev/docs/openapi blocking | Pass |
| Production host validation | Pass (400 for evil host) |
| Production CORS local/evil | 200 / 400 |
| Production browser API Playground | 3 allowed endpoints, health request passed |
| Production download-token log redaction | Pass |
| Production API readiness | 200 with core engines and temp storage |
| Production conversion through nginx | Valid PDF output |
| Production browser no external requests | Pass |

Public API exposure remains blocked until DNS/hosting approval. No API port is
published in the production Compose file.
