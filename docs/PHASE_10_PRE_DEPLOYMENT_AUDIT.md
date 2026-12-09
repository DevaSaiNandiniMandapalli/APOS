# APOS Phase 10 — Pre-Deployment Audit

**Date:** 22–23 November 2026  
**Phase:** 10 — Production Deployment, Hardening and Launch  
**Status:** Local production preparation and simulation complete. Public deployment to `apos.nxtgensec.org` is **blocked pending explicit approval** because the domain already serves a different live deployment.

---

## 1. Scope and method

This audit inspected:

- Phase 9 completion, security, privacy, dependency, readiness, responsive and test reports.
- The APOS React/Vite frontend and FastAPI service.
- Existing Docker, Compose, reverse-proxy, environment and deployment files.
- DNS, HTTP, TLS and current responses for `apos.nxtgensec.org`.
- Local Docker, Compose and `cloudflared` availability.
- The 15-studio / 43-tool registry.
- Existing test evidence and the pre-Phase-10 backup.

No DNS, certificate, firewall, hosting or public deployment change was made.

---

## 2. Product baseline

| Measure | Value |
| --- | ---: |
| Studios | 15 |
| Registered tools | 43 |
| Available | 40 |
| Conditional | 1 — Office to PDF |
| Planned | 2 — Compress PDF, Translate Document |
| Test status before Phase 10 | Unit 68/68, API 44/44, Phase 3–8 and Phase 9 all passing except the documented Parchment skip |

Phase 10 did not add, remove or promote any tool.

---

## 3. Repository and backup state

| Item | Value |
| --- | --- |
| Workspace | `C:\Users\devas\OneDrive\Desktop\APOS` |
| Git repository | Not present in workspace root |
| Preflight backup | `backups/2026-11-23_phase10-preflight/` |
| Backup files | 469 |
| Existing deployment files before Phase 10 | None |
| Existing Dockerfile / Compose | None |
| Existing APOS reverse proxy | None |
| Existing APOS production host config | None |

The backup includes application source, scripts, docs and manifests; it excludes
`node_modules`, virtual environments, build output and acquired repositories.

---

## 4. Infrastructure discovery

### DNS

`apos.nxtgensec.org` resolves through Cloudflare:

- A records: `172.67.215.230`, `104.21.16.201`.
- AAAA records: Cloudflare addresses.
- Authoritative nameservers for `nxtgensec.org`: `coen.ns.cloudflare.com`,
  `kenia.ns.cloudflare.com`.

### Current public site

`https://apos.nxtgensec.org` is **already live** and returns HTTP 200 through
Cloudflare. It is not this workspace’s Vite/FastAPI build:

| Observation | Current live site |
| --- | --- |
| Framework | Next.js/Turbopack |
| Product name | APOS |
| Tool count claimed | 43, but a different tool list |
| AI claim | Sarvam 105B external service |
| `/api/health` | HTTP 404 |
| HTTP → HTTPS | 301 redirect |
| HSTS | Present |
| CSP | Present, but allows external CDNs and `unsafe-inline` scripts |
| `Server` | Cloudflare |

This existing deployment must not be overwritten, replaced or re-routed without
explicit approval, a backup of the current site and a rollback window.

### Local infrastructure

| Tool | State |
| --- | --- |
| Docker | 29.8.0, Docker Desktop running |
| Docker Compose | v5.5.1 |
| Nginx binary on host | Missing |
| Caddy / Certbot on host | Missing |
| cloudflared | Installed |
| Cloudflare tunnel credentials | A credential for `vps01.nxtgensec.org` exists locally; no APOS tunnel credential or authorization was used |
| Existing APOS containers | None before Phase 10 |

No hosting account, server credentials, DNS API token or Cloudflare tunnel token
for APOS was found in the repository. No credentials were printed or copied.

---

## 5. Current application architecture

### Frontend

- React 19, TypeScript, Vite 6, Tailwind 4.
- Static production build in `apps/apos-web/dist`.
- Relative `/api` calls, so the same origin works behind nginx.
- Browser-local PDF/image/OCR/AI processing.
- Lazy-loaded tool routes.
- No frontend secrets.

### Backend

- FastAPI + Uvicorn, Python 3.12.
- Modular monolith with conversion, security and inspection routers.
- In-memory `JobStore`; no database or Redis.
- Single-use download tokens; 600-second TTL.
- Temporary input/output directories; startup and periodic orphan cleanup.
- Existing limits: 50 MB local upload, 300 PDF pages, 120-second timeout,
  2 concurrent jobs, 20 jobs/minute.

### Production implications

- The API must run **one worker** unless a shared job store is approved.
- The API must not be published directly.
- A dedicated temporary volume is required.
- No persistent application database is required.
- No external document-processing service is required.

---

## 6. Production environment requirements

| Requirement | Decision |
| --- | --- |
| Frontend hosting | Static nginx container serving the Vite build |
| API hosting | Python container on a private Docker network |
| Reverse proxy | nginx, with same-origin `/api` proxy |
| TLS | Cloudflare edge/Tunnel recommended; direct VPS TLS fallback prepared |
| Temporary storage | Private Docker volume `/var/lib/apos/tmp` |
| Database | None |
| Redis | None |
| External document service | None |
| Monitoring | Local health/status script; optional external uptime check with no document data |
| Backups | Configuration only; secrets excluded; no user documents |

---

## 7. Domain and hosting blockers

Public deployment cannot proceed until the following are approved and supplied:

1. Permission to replace or re-route the existing Next.js deployment.
2. A backup and rollback plan for the current live site.
3. Hosting target and access method:
   - existing VPS or server, or
   - a new approved host.
4. Cloudflare tunnel creation/token **or** DNS/port/certificate approval.
5. A maintenance window and expected downtime.
6. Confirmation that `apos.nxtgensec.org` should serve this repository’s
   Vite/FastAPI product rather than the existing Next.js product.

No paid resource was purchased. No DNS record was changed.

---

## 8. Cost estimate

These are planning estimates, not quotes:

| Option | Incremental cost |
| --- | --- |
| Existing VPS + Cloudflare Tunnel | $0 incremental, assuming the host exists and is approved |
| New small VPS (2 vCPU / 4 GB / 80 GB) | approximately $10–30/month, provider-dependent |
| Cloudflare Tunnel / TLS edge | $0 on the existing Cloudflare plan, subject to account limits |
| Domain/DNS | Already active; no new purchase observed |
| External monitoring | Optional, cost depends on provider; no document data should be sent |

No service was purchased or subscribed.

---

## 9. Pre-deployment conclusion

The APOS application is ready for a controlled production simulation. The
production container stack, reverse proxy, security headers, single-worker API,
temporary storage, readiness checks, deployment scripts and rollback scripts
were prepared and tested locally.

Public launch is not approved. The domain already serves a different live APOS
implementation, and no APOS hosting/DNS/tunnel authorization was provided. The
next step is the approval gate in the completion report.
