# APOS Phase 10 — TLS and Security Headers

**Date:** 22–23 November 2026  
**Status:** TLS and header configuration prepared and tested locally. Public certificate and edge configuration remain unverified because no deployment was performed.

---

## 1. TLS strategy

### Recommended: Cloudflare Tunnel

- Cloudflare terminates public TLS for `apos.nxtgensec.org`.
- `cloudflared` connects outbound to Cloudflare from the deployment host.
- nginx receives private HTTP from the tunnel and does not open 80/443.
- Cloudflare provides the public certificate and HTTP→HTTPS redirect.
- HSTS is configured at the Cloudflare edge after HTTPS is verified.

This is the recommended path because the domain is already managed by
Cloudflare and the current public site is proxied by Cloudflare.

### Fallback: direct VPS TLS

Prepared in `deploy/docker/nginx/conf.d/apos-tls.conf` and
`deploy/compose/docker-compose.tls.yml`:

- Host 80 → nginx 8080, returns 301 to HTTPS.
- Host 443 → nginx 8443, TLS termination.
- TLS 1.2 and TLS 1.3 only.
- Valid certificate required; self-signed certificates are not acceptable for
  public production.
- HSTS sent only by the TLS server.
- Certificate files mounted at `/etc/nginx/certs/fullchain.pem` and
  `/etc/nginx/certs/privkey.pem`.

No certificate, DNS record, firewall port or Cloudflare setting was changed.

---

## 2. Local TLS simulation

A temporary self-signed certificate was generated locally for test only, with
SANs `apos.nxtgensec.org`, `localhost` and `127.0.0.1`. The TLS nginx container
was run against the local API and tested with curl.

| Test | Result |
| --- | --- |
| HTTPS request | HTTP 200 |
| TLS 1.2 | HTTP 200 |
| TLS 1.3 | HTTP 200 |
| TLS 1.1 | Connection failed (`000`) |
| HTTP origin | 301 redirect to HTTPS |
| HSTS on HTTPS | `max-age=31536000; includeSubDomains` |
| CSP / nosniff / frame / referrer / permissions headers | Present |
| Self-signed certificate trusted publicly | **No** — local test only |

This proves the nginx TLS configuration and protocol floor. It does **not**
prove public certificate validity, DNS routing, Cloudflare behavior or HSTS
preload status.

---

## 3. HTTP production stack headers

Verified on `http://127.0.0.1:8080` (local production simulation):

```text
Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none';
  frame-ancestors 'none'; form-action 'self'; script-src 'self'
  'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:
  blob:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src
  'self' blob:; child-src 'self' blob:; media-src 'self' blob:; manifest-src
  'self'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(),
  usb=(), interest-cohort=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
```

HSTS is deliberately absent on the HTTP origin. It is present only in the TLS
server block or at the Cloudflare edge.

### CSP exceptions and justification

| Directive exception | Reason |
| --- | --- |
| `script-src 'wasm-unsafe-eval'` | PDF.js and Tesseract WebAssembly |
| `style-src 'unsafe-inline'` | React inline style attributes and existing component styles |
| `worker-src blob:` | Tesseract worker created from a blob URL |
| `child-src blob:` | compatibility for worker/content contexts |
| `img-src data: blob:` | local previews and rendered pages |
| `connect-src blob: data:` | local worker/blob fetches |

No `unsafe-eval`, no external script origin and no external connect origin is
allowed.

---

## 4. Browser verification

Production browser checks with Microsoft Edge/Playwright:

- Home page loads with no console/page errors.
- No `/api/dev/` request from the production frontend.
- No external request from the production home page.
- Merge PDF works under CSP (4-page output).
- PDF to Word works through the local API.
- OCR works with Tesseract blob worker and WASM under CSP.
- API Playground exposes only health and capabilities endpoints.
- SPA route fallback works.
- Download tokens are redacted from nginx logs.

Evidence: `docs/verification/phase10-production-check.json`.

---

## 5. MIME and asset hardening

Nginx was configured to serve:

- `.mjs` as `application/javascript`.
- `.wasm` as `application/wasm`.
- hashed assets with one-year immutable caching.
- `index.html` and SPA routes with no-cache.

This fixed a real production-only issue: PDF.js’s module worker was initially
served as `application/octet-stream`, causing a fake worker fallback and failed
PDF thumbnails. The fix was verified in the production container.

---

## 6. Public deployment still required

Before public launch:

1. Obtain a valid certificate or use Cloudflare Tunnel TLS.
2. Verify the public certificate chain and hostname.
3. Confirm HTTP → HTTPS redirect at the edge.
4. Enable HSTS only after HTTPS is confirmed.
5. Verify CSP and headers against the real public hostname.
6. Confirm Cloudflare does not inject scripts or providers prohibited by CSP.
7. Re-run the production smoke and browser checks against the public URL.

These steps require approval and access that were not provided. Public TLS is
therefore **unverified**, not claimed as configured.
