# APOS Phase 10 — Production Architecture

**Date:** 22–23 November 2026  
**Status:** Implemented and verified locally; not publicly deployed.

---

## 1. Logical architecture

```text
Internet
  │
  ▼
Cloudflare edge / TLS
  │
  ├── Cloudflare Tunnel (recommended)
  │       │
  │       ▼
  │   cloudflared sidecar (private network)
  │
  └── or direct VPS host ports 80/443
          │
          ▼
      nginx (unprivileged, 8080/8443)
        ├── static Vite build + SPA fallback
        └── /api reverse proxy
                │
                ▼
          FastAPI/Uvicorn
          one worker, port 8000 internal only
                │
                ▼
          /var/lib/apos/tmp
          private Docker volume
```

The simplest reliable architecture is used: two application containers (nginx
and API) plus an optional tunnel sidecar. There is no database, Redis, worker
fleet or microservice decomposition.

---

## 2. Components

### Edge / TLS

Two approved deployment shapes are prepared:

1. **Cloudflare Tunnel (recommended):**
   - Cloudflare terminates public TLS.
   - `cloudflared` connects outbound to Cloudflare.
   - No public host ports are opened.
   - DNS route changes are approval-gated.
2. **Direct VPS TLS:**
   - Host ports 80/443 map to nginx 8080/8443.
   - nginx terminates TLS with a valid certificate.
   - TLS 1.2/1.3 only; HTTP redirects to HTTPS.
   - HSTS is sent only by the TLS server.
   - Firewall/DNS changes are approval-gated.

The live domain currently has edge TLS and HSTS from its existing deployment;
those are not inherited or claimed by this repository’s build.

### nginx

- Serves the production `dist` bundle.
- SPA fallback to `index.html`.
- Immutable caching for hashed assets; no-cache for `index.html`.
- Proxies `/api` to `http://api:8000` over the private network.
- Sets CSP and security headers.
- Redacts download tokens from access logs.
- Serves `.mjs` as JavaScript and `.wasm` as WebAssembly.
- Runs as the unprivileged nginx user.
- Health endpoint: `/healthz`.

### FastAPI

- Uvicorn, one worker.
- `APOS_ENV=production`.
- Development routes and docs disabled.
- Same-origin API through nginx.
- Request-size, page, concurrency, timeout and rate limits retained.
- In-memory job store with single-use, expiring downloads.
- Readiness endpoint checks temporary storage, disk space and core engines.
- No access log (download-token privacy); error logs only.
- Trusted proxy headers accepted only because port 8000 is not published.

### Temporary storage

- Private Docker volume `apos_tmp`.
- Mounted at `/var/lib/apos/tmp`, owned by the non-root API user.
- Never mounted into nginx or served publicly.
- Job output removed after download or TTL.
- Startup/periodic orphan sweep for abandoned output directories.

---

## 3. Trust boundaries

| Boundary | Control |
| --- | --- |
| Internet → edge | TLS, Cloudflare/WAF settings, HTTP→HTTPS |
| Edge → nginx | Tunnel or host port; exact Host header |
| nginx → API | Private Docker network; API port not published |
| API → temp volume | Private volume, non-root user, isolated job directories |
| Browser → static assets | CSP, `nosniff`, frame restrictions |
| Browser → API | Same origin, exact CORS, bounded uploads |
| Operator → secrets | Secret manager/host environment; not Git or backups |

The API has no user account system by design. This is appropriate for a local
single-user deployment, but public multi-user exposure requires a deliberate
authentication and abuse-control decision in Phase 10/11.

---

## 4. Why one API worker

`JobStore` is process-local and holds download tokens and job metadata. A
download request must reach the process that created the job. Running multiple
Uvicorn workers without a shared store would break downloads and rate limiting.

Production therefore uses:

```text
--workers 1
```

Horizontal scaling would require an approved shared job store and changes to the
temporary-file model. No such change was made.

---

## 5. Security header policy

The application CSP is:

```text
default-src 'self';
base-uri 'self';
object-src 'none';
frame-ancestors 'none';
form-action 'self';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self' data:;
connect-src 'self' blob: data:;
worker-src 'self' blob:;
child-src 'self' blob:;
media-src 'self' blob:;
manifest-src 'self'
```

Justified exceptions:

- `script-src 'wasm-unsafe-eval'`: PDF.js and Tesseract use WebAssembly.
- `style-src 'unsafe-inline'`: React inline style attributes and existing
  component styling. No inline script is allowed.
- `blob:` in workers/media/images/connect: PDF.js, Tesseract and browser-local
  output previews use blob URLs.

No external CDN, analytics, font or AI provider is allowed by the CSP.

Additional headers:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()`
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- HSTS only on HTTPS/TLS edge.

---

## 6. Request and processing flow

1. Browser loads static assets from nginx.
2. Browser-local tools process files without a network upload.
3. Local-service tools POST to `/api/convert`, `/api/security` or `/api/inspect`.
4. nginx streams the request to the private API.
5. FastAPI validates signature/size/page limits, acquires a bounded slot, converts
   in a temporary directory and creates a single-use download job.
6. The browser downloads through nginx; the job is consumed and its directory is
   removed.
7. A startup/periodic sweep removes abandoned outputs after crashes.

---

## 7. Deferred architecture decisions

- Multi-user authentication and public abuse controls.
- Shared job store / multi-worker API.
- External AI provider or local translation model.
- LibreOffice installation and sandboxing.
- Persistent storage for any future workflow history.
- External monitoring with a privacy review.

None of these is required for the current local-first product.
