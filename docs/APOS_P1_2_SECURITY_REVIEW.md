# APOS P1.2 — Security Review

**Date:** 24 November 2026  
**Scope:** Compress PDF  
**Status:** Reviewed and tested; browser-local primary path, optional local structural API  
**Related:** `docs/APOS_P1_2_COMPRESS_PDF.md`, `docs/APOS_P1_2_TEST_REPORT.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| Browser-local document processing | PASS — no upload on the UI path |
| External document/AI requests | NONE observed |
| File signature/type validation | PASS |
| File-size/page-count limits | PASS |
| Malformed/encrypted PDF handling | PASS |
| Image candidate safety filter | PASS |
| Page count/dimension validation | PASS |
| Text preservation in tested cases | PASS |
| Source-file integrity | PASS — hash unchanged |
| API temporary storage/cleanup | PASS |
| Single-use expiring download token | PASS |
| Token redaction for `/api/pages/download` | PASS |
| Document content in logs | None found |
| Internal path exposure | None observed |
| New AGPL/GPL dependency | None |
| Digital signatures | **Invalidated by compression — disclosed** |
| Residual risk | Documented below |

No critical or high-severity issue was found in the P1.2 scope.

---

## 2. Data flow

### Browser path

```text
User PDF
  -> local signature/size/page validation
  -> PDF.js thumbnails
  -> pdf-lib load
  -> enumerate image XObjects
  -> safe DeviceRGB JPEG candidates only
  -> createImageBitmap + OffscreenCanvas resize/re-encode
  -> replace image stream/dict
  -> pdf-lib save with object streams
  -> reopen, verify page count/dimensions
  -> Blob download
```

No document bytes leave the browser tab.

### Optional local API path

```text
multipart PDF
  -> loopback/private nginx
  -> signature/size validation
  -> pypdf clone + content-stream compression + duplicate/orphan cleanup
  -> output validation
  -> in-memory job + single-use token
  -> download and cleanup
```

The API does not re-encode images. It is not used by the UI.

---

## 3. Threat model and controls

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Renamed non-PDF upload | Parser abuse | PDF header/signature validation; `.pdf` extension check; no MIME trust | PASS |
| Empty/malformed PDF | Crash/500 | Signature/size checks; pdf-lib/pypdf errors mapped to safe messages | PASS |
| Encrypted PDF | Unauthorized access/errors | Rejected with unlock-first guidance | PASS |
| Page-count/size exhaustion | Memory/CPU exhaustion | Browser 100 MB/2,000 pages; API 50 MB/300 pages; bounded worker/API timeouts | PASS |
| Malicious JPEG XObject | Decoder/resource abuse | Only DCTDecode DeviceRGB 8-bit images; no masks/decode arrays; browser decoder sandbox; failure skips image | PASS |
| Image corruption | Bad output | Re-encode via Canvas; only replace if smaller; output reopened and page dimensions checked | PASS |
| Image orientation change | Visual regression | `imageOrientation: "none"` and same aspect ratio; unsupported images skipped | PASS |
| Unintended rasterization | Text/form loss | Only image XObjects replaced; pages/text/forms not rasterized | PASS |
| Form flattening | Data/behavior loss | No flattening; save with `updateFieldAppearances: false` | PASS |
| Metadata loss | Provenance loss | pdf-lib load/save preserves metadata; unit test checks title/author | PASS |
| Digital signature invalidation | Trust/compliance failure | **Disclosed**; compression changes bytes; no claim of signature preservation | PASS (disclosed) |
| Path traversal via filename | File overwrite/escape | Safe basename/stem; per-request temp dirs | PASS |
| Download token guessing | Unauthorized output | 32-byte token, constant-time compare, single use, TTL | PASS |
| Token in logs | Output access | nginx redaction covers `/api/(convert|security|pages)/download`; API access logs off | PASS |
| Cross-job access | Confidentiality breach | Random job IDs/tokens; in-memory registry; private temp dirs | PASS |
| Temp files left behind | Data retention | Context-managed input; output TTL; orphan sweep for `apos-pages-out-` | PASS |
| External service call | Privacy breach | No fetch to external hosts; E2E observed 0 external origins | PASS |
| Internal path disclosure | Reconnaissance | API returns stable error codes/messages; no filesystem paths | PASS |
| Console errors | Information/UX | E2E reports no console errors | PASS |

---

## 4. Browser-side controls

- File signature and size validation through the existing `PdfDropzone`/`validatePdfFile`/`inspectSelectedPdf` path.
- Encrypted PDFs rejected before compression.
- Compression runs in a dedicated Web Worker; cancellation terminates the worker.
- Image optimization is limited to safe JPEG XObjects:
  - `/Subtype /Image`
  - `/Filter /DCTDecode`
  - `/ColorSpace /DeviceRGB`
  - `/BitsPerComponent 8`
  - no `/SMask`, `/Mask`, `/Decode`, `/DecodeParms`, `/ImageMask`, `/Alternates`
- Re-encoded image is installed only when at least 5% smaller.
- Output is reopened and page count/dimensions are compared before download.
- Standard metadata is preserved (title/author unit-tested).
- Source bytes are never mutated; source hashes unchanged.
- No external network requests; E2E tracks request origins.

---

## 5. API-side controls

- PDF signature validation and `.pdf` extension check.
- 50 MB upload cap and 300-page cap.
- Per-request temp input/output directories; output removed on failure, after download, or at TTL.
- Semaphore concurrency limit and 120-second timeout.
- Per-IP rate limit (20/min default).
- In-memory jobs; random IDs and single-use tokens.
- `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`.
- API access logs disabled; nginx redacts page download tokens.
- pypdf structural compression only; no image re-encoding.
- Errors do not include stack traces or document contents.

---

## 6. Privacy

- Primary UI path: documents stay in the browser tab.
- Optional API path: documents go only to loopback/private local service.
- No analytics, external AI, cloud converter or CDN document processing.
- No document text or image content in logs.
- No persistent document store or account introduced.
- Temporary API outputs are deleted after download/TTL.
- Signed PDFs are modified and signatures invalidated; this is disclosed.

---

## 7. Dependency/license review

No new dependency was added.

| Package | License | Role |
| --- | --- | --- |
| `pdf-lib` | MIT | Load/save, XObject replacement |
| `pdfjs-dist` | Apache-2.0 | Thumbnail preview |
| `pypdf` | BSD-3-Clause | Optional API structural compression |
| Browser Canvas/OffscreenCanvas | Platform API | JPEG decode/downsample/encode |

No AGPL/GPL dependency introduced. No notice file or license was created or changed.

---

## 8. Verification evidence

| Check | Result |
| --- | --- |
| Image-heavy compression | PASS — synthetic 2,555,765 → 14,547 bytes |
| Image XObject dimensions | PASS — 1500 × 1000 after high mode |
| Page count/dimensions | PASS |
| Text preservation | PASS — text-only fixture page text intact |
| No-reduction honesty | PASS — 575 → 575 bytes, UI warned |
| Encrypted PDF rejection | PASS |
| Source hash unchanged | PASS |
| External requests | PASS — 0 external origins |
| Mobile layout | PASS — 390 px, 0 overflow |
| API larger-output honesty | PASS — reports negative saving/larger output |
| Token redaction | PASS — nginx log shows `[redacted]` |

---

## 9. Residual risks

1. **Digital signatures** — any compression invalidates existing signatures. Do not compress signed records without a re-signing workflow.
2. **Quality loss** — high mode re-encodes large JPEGs at quality 0.65. Users should visually verify photos before archival use.
3. **Unsupported image types** — CMYK, grayscale, indexed, masked and Flate/PNG images are skipped; image-heavy PDFs may not shrink.
4. **Parser vulnerabilities** — pdf-lib/pypdf/PDF.js must stay patched; release-time vulnerability audits are required.
5. **Complex document structures** — forms, bookmarks, attachments and PDF/A conformance were not exhaustively tested across all producers. Verify archival PDFs.
6. **Browser API availability** — `createImageBitmap`/`OffscreenCanvas` support varies; the tool falls back to structural compression.
7. **API parity** — API compression is structural-only and may produce larger files; it reports that honestly.
8. **No authentication** — the local API remains unexposed and unauthenticated; public exposure requires a separate authorization/abuse decision.

---

## 10. Conclusion

Compress PDF meets the P1.2 security/privacy requirements for a browser-first local tool. The image path is deliberately conservative and skips unsupported structures. No critical/high issue was found. Digital-signature invalidation and quality loss remain explicit user-facing limitations.
