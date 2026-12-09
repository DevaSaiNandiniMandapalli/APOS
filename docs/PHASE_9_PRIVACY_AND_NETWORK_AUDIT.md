# APOS Phase 9 — Privacy and Network Audit

**Date:** 22–23 November 2026  
**Result:** 0 external document requests observed; all inspected document operations stayed on the local browser origin or the loopback APOS service. No analytics, external OCR, hidden AI provider, CDN asset or credential transmission was found in the APOS application.

---

## 1. Classification model

Every registered tool was classified into one of:

1. **Browser-local** — document bytes remain in the browser tab.
2. **Local APOS service** — document bytes go only to `127.0.0.1:8000`.
3. **External service with explicit consent** — not used by any current tool.
4. **External service without consent** — unacceptable; none found.

The acquired projects under `acquisitions/` are separate research applications
and are not part of the APOS processing path. Their upstream analytics/CDN
behaviour is documented elsewhere and is not silently inherited by APOS.

---

## 2. Runtime network evidence

Script: `scripts/verification/phase9-network-audit.mjs`  
Report: `docs/verification/phase9-network-audit.json`

| Check | Result |
| --- | --- |
| Available/Conditional tool routes loaded | 41/41 |
| Representative operations | 8/8 |
| Recorded browser requests and WebSockets | Reviewed; see report |
| External requests | **0** |
| Static executable remote-request findings | **0** |
| Local API document POSTs | `/api/convert`, `/api/security`, `/api/inspect` only |

Representative operations included:

- Merge PDF (browser-local).
- PDF to Word (local APOS service).
- OCR PDF with bundled Tesseract assets.
- Batch Convert (hybrid browser + local service).
- Verify & Compare (browser-local).
- Protect PDF (local APOS service).
- Summarize Document (browser-local).
- API Playground (fixed local allowlist).

Every operation completed without contacting an external host. Requests to the
Vite development origin and `127.0.0.1:8000` are local infrastructure, not
document uploads to a third party.

---

## 3. Tool privacy classification

### Browser-local

Merge PDF, Split PDF, Rotate PDF, Extract Pages, PDF to Images, Images to PDF,
Edit PDF Text, Watermark PDF, Add Page Numbers, Reorder Pages, N-up Layout,
Crop PDF, Image Converter, Image Compressor, Image Resize, OCR PDF, Markdown to
PDF, Extract Text, CSV to PDF, Summarize Document, Batch Convert (browser
portion), Workflow Builder, PDF Metadata, Verify & Compare, Page Counter, PDF to
JSON.

Notes:

- OCR uses Tesseract.js worker/core/language assets served from the local APOS
  origin under `/tesseract`. No CDN or cloud OCR is contacted.
- `pdfjs-dist` worker assets are local.
- Markdown rendering does not fetch remote images; raw HTML/script is not
  executed.
- Image tools use browser canvas and local decoders.

### Local APOS service

PDF to Word, PDF to Excel, PDF to PowerPoint, Office to PDF (Conditional),
Protect PDF, Unlock PDF, Sign PDF, Repair PDF, Optimize PDF, Flatten PDF,
Word to PDF, Excel to PDF, PowerPoint to PDF, PDF Inspector, API Playground.

These send bytes only to the loopback APOS API. The browser is shown a
local-service disclosure before the conversion. The service writes inputs to an
isolated temporary directory, produces a single-use download, and deletes the
output after download or TTL expiry.

### External service with consent

None. No current tool has an external provider integration.

### External service without consent

None.

---

## 4. Static source and asset review

- No APOS analytics or telemetry script is loaded.
- No third-party script, stylesheet, font or analytics CDN is referenced by the
  APOS `index.html`.
- The only outbound URLs in source are repository links and descriptive strings
  for acquired projects; they are not fetched by APOS.
- `fetch`/XHR usage in APOS source is limited to same-origin `/api` paths.
- The new `/theme-init.js` is a local static asset and only reads
  `localStorage`/`matchMedia`; it makes no network request.
- No hidden AI provider URL, API key or model download was found.
- Tesseract language data is bundled locally; the UI explicitly states that no
  cloud OCR is used.
- The Markdown renderer does not load remote images or execute embedded HTML.

---

## 5. Infrastructure requests observed

| Request class | Observed | Classification |
| --- | --- | --- |
| Vite development assets | Yes | Local development origin |
| Vite HMR WebSocket | Yes in dev | Local development only |
| APOS API health/capabilities | Yes | Loopback local service |
| Document conversion POSTs | Yes, only during user actions | Loopback local service |
| Tesseract worker/core/language | Yes | Local `/tesseract` assets |
| External analytics | No | — |
| External document upload | No | — |
| External AI/OCR request | No | — |

The development launcher and acquired-project servers may make their own local
health checks. They are not part of the APOS document path and are not used as
fallbacks.

---

## 6. Data retention and deletion behavior

- Browser-local tools keep document bytes in memory and object URLs in the tab;
  they are released when the tool is reset or the tab closes.
- Local-service inputs are written to a temporary workspace and removed after
  the operation; successful outputs are kept only for the single-use download
  job.
- Download tokens expire after 600 seconds and are consumed on first successful
  download.
- The job registry is in memory. An API restart loses the registry; the Phase 9
  orphan cleanup removes abandoned output directories older than one hour at
  startup and every 60 seconds.
- No application database, cloud storage, analytics store or document archive
  exists.
- Deletion is normal filesystem deletion, not guaranteed forensic erasure. The
  product must not claim otherwise.

Privacy disclosures in the UI distinguish:

- browser-local processing;
- local APOS service processing;
- the fact that no external server or online converter is used.

---

## 7. Privacy findings

| Finding | Status |
| --- | --- |
| No silent document upload | Verified |
| No external OCR | Verified |
| No hidden AI provider request | Verified |
| No analytics/telemetry in APOS | Verified |
| No unnecessary CDN dependency in APOS | Verified |
| Local API only on loopback | Verified |
| Local-service disclosure before upload | Verified in UI and tests |
| Download token single-use and expiring | Verified |
| Temporary output cleanup gap | Fixed in Phase 9 |
| Access logs may contain download tokens | Residual low risk; keep logs local |
| Parchment upstream analytics | Separate acquired app; blocked by its local CSP; not part of APOS |

---

## 8. Unverified privacy scope

The following could not be verified in this environment:

- Real mobile network capture on iOS/Android hardware.
- Public production DNS/TLS/reverse-proxy traffic.
- A packaged desktop/PWA build.
- External provider consent flows, because no provider is configured.

These are reported as unverified, not passed.

---

## 9. Conclusion

APOS is privacy-preserving for the audited document operations. No document was
silently sent to an external host. The local service is used only where the UI
discloses it. Temporary outputs are single-use and now have an orphan cleanup
path. The remaining privacy risks are deployment/operations issues, not hidden
data transfer in the current application.
