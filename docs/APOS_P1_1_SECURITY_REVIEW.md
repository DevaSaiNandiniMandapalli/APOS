# APOS P1.1 — Security Review

**Date:** 24 November 2026  
**Scope:** Delete PDF Pages, Duplicate PDF Pages, Add Blank PDF Pages  
**Status:** Reviewed and tested; local-only feature set  
**Related:** `docs/APOS_P1_1_PDF_PAGE_OPERATIONS.md`, `docs/APOS_P1_1_TEST_REPORT.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| Browser-local document processing | PASS — no upload on the UI path |
| External document/AI requests | NONE |
| File signature validation | PASS |
| File-size/page-count limits | PASS |
| Empty-PDF rejection | PASS |
| Index/selection validation | PASS |
| Output reopening/page-count validation | PASS |
| API temporary storage | PASS |
| Expiring single-use download tokens | PASS |
| Token redaction in nginx logs | Updated to include `/api/pages/download` |
| Document content in logs | None found |
| Internal path exposure | None observed |
| New AGPL/GPL dependency | None |
| Malformed/empty upload handling | PASS |
| Responsive/keyboard-accessible UI | PASS (390 px overflow 0) |

No critical or high-severity issue was found in the P1.1 scope. Residual risks are listed in section 9.

---

## 2. Data flow

### Browser path

```text
User file
  -> browser File object
  -> local signature/size validation
  -> PDF.js thumbnails in the tab
  -> pdf-lib worker operation
  -> Blob download
```

No network upload, external converter, AI provider or telemetry is involved.

### Optional local API path

```text
multipart upload
  -> loopback/private nginx
  -> signature validation
  -> bounded per-request temp directory
  -> pypdf operation
  -> output validation
  -> in-memory job + single-use token
  -> download
  -> delete after download or TTL
```

The API is not published to the host; the API container has no published port. Only nginx on `127.0.0.1:8080` reaches it.

---

## 3. Threat model and controls

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Renamed non-PDF upload | Parser confusion/abuse | PDF header/signature validation; extension check; no MIME trust | PASS |
| Empty/malformed PDF | Crash/500 | Signature/size checks; parser errors mapped to safe 422 | PASS |
| Encrypted PDF | Unauthorized content access/errors | Reject with unlock-first message; no password guessing | PASS |
| Delete every page | Empty/invalid PDF | UI disables; engine/API reject with `no-pages` | PASS |
| Invalid/duplicate page indices | Corrupt output/out-of-bounds | Integer/range/unique validation in TS and Python | PASS |
| Excessive page output | Memory/CPU exhaustion | 500 output limit; source limits; API 300 pages/50 MB | PASS |
| Excessive duplicate copies | Resource exhaustion | 20 copies per selected page; total output limit | PASS |
| Excessive blank pages | Resource exhaustion | 50 blank pages; total output limit | PASS |
| Oversized upload | Memory/disk exhaustion | Browser 100 MB; API 50 MB; nginx 60 MB body cap | PASS |
| Path traversal via filename | File overwrite/escape | Basename sanitization, safe output stem, temp dirs | PASS |
| Download token guessing | Unauthorized output access | 32-byte URL-safe token, constant-time compare, single use, TTL | PASS |
| Token leakage in logs | Output access | Nginx token redaction; API access logs disabled | PASS |
| One user reading another job | Confidentiality breach | Random job IDs/tokens; in-memory registry; no shared storage | PASS |
| Temp files left behind | Data retention | Per-request temp dirs; output TTL; orphan sweep includes `apos-pages-out-` | PASS |
| Malicious PDF JavaScript | Code execution | No PDF JavaScript execution; page content copied, not run | PASS |
| Formula/macro injection | N/A | Page operations do not execute or create macros/scripts | PASS |
| External data leakage | Privacy breach | No external requests; no AI/provider calls | PASS |
| Internal path disclosure | Reconnaissance | Responses expose no server filesystem paths | PASS |
| Console errors | Information leakage/UX | No errors in E2E; API errors are typed and non-sensitive | PASS |

---

## 4. Browser-side controls

- `PdfDropzone` accepts `.pdf`/`application/pdf`; server MIME is not trusted.
- `validatePdfFile` checks the PDF signature and file size before processing.
- `inspectSelectedPdf` rejects encrypted/unreadable PDFs before thumbnails.
- Selection is 1-based in the UI, converted to 0-based only at the engine boundary.
- Delete rejects empty selections and deleting all pages.
- Duplicate validates copies (1–20), placement reference page, unique selected pages and output length.
- Add blank validates count (1–50), reference page, page size and orientation.
- Output is reopened with `loadPdfDocument` and page count checked before download.
- Worker runs in a dedicated Web Worker; cancellation terminates it.
- Progress is real; no fake timers.
- Source bytes are never mutated; fixtures remained hash-identical.
- Standard document metadata is copied where available; document-level outlines/forms/attachments may not be preserved (see limitations).

---

## 5. API-side controls

- PDF signature validation and `.pdf` extension check before parsing.
- Uploads streamed to a per-request temp input directory with a 50 MB cap.
- Per-request temp output directories (`apos-pages-out-*`), removed on failure and after download/TTL.
- Semaphore limits concurrent operations; 120-second timeout.
- Per-IP rate limit: 20 operations/minute by default (`APOS_PAGES_RATE_JOBS`).
- In-memory job store; no database/Redis.
- 32-byte token, `hmac.compare_digest`, single-use download, 600-second TTL.
- `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` on downloads.
- API access logs disabled; nginx access logs redact `/api/pages/download/...` tokens.
- Error responses contain a stable code/message, not stack traces or paths.
- No external network calls in the operation code.

---

## 6. Privacy

- Primary UI path: document bytes never leave the browser tab.
- Optional API path: bytes go only to loopback/private local service, never to an external host.
- No analytics, telemetry, AI provider, cloud converter or CDN document processing.
- No document text is logged.
- Temporary API outputs are deleted after download or TTL; input temp dirs are context-managed.
- No persistent document store or user account is introduced.

---

## 7. Dependency/license review

No new dependency was added.

| Package | License | Role |
| --- | --- | --- |
| `pdf-lib` | MIT | Browser page copy/insert/save |
| `pdfjs-dist` | Apache-2.0 | Local thumbnails/page inspection |
| `pypdf` | BSD-3-Clause | Optional API page operations |

No AGPL/GPL dependency was introduced. Existing third-party notices are unaffected; no notice file was created or published.

---

## 8. Verification evidence

| Check | Result |
| --- | --- |
| Invalid/renamed file rejection | PASS (unit/API/E2E) |
| Empty/malformed upload | PASS (API) |
| Delete all rejection | PASS (unit/API/UI disabled) |
| Invalid indices/counts/sizes | PASS (unit/API) |
| Output page count/content/order | PASS (E2E) |
| Blank page emptiness/dimensions | PASS (E2E/API) |
| Source hash unchanged | PASS (E2E) |
| No external requests | PASS — P1.1 E2E observed 0 external origins; existing Phase 6/7 network checks also reported 0 external requests |
| Token single-use | PASS (API test) |
| Nginx token redaction | Updated for `/api/pages`; verified after rebuild |
| Local container health | PASS |

---

## 9. Residual risks and recommendations

1. **Parser vulnerabilities** — pdf-lib/pypdf/PDF.js dependencies must stay patched. Re-run license and vulnerability audits at release time.
2. **Resource exhaustion** — 500 output pages / 100 MB browser source can still stress low-memory devices. Keep limits configurable only through reviewed builds.
3. **No authentication** — the local API has no accounts. Do not expose it publicly without an authentication/abuse-control decision.
4. **Per-process limits** — API rate limiting and jobs are in-memory; a public deployment would need a shared/edge rate-limit design.
5. **Document-level features** — copying pages into a new document may not preserve outlines/bookmarks, AcroForm fields, attachments or all document-level metadata. Standard metadata is copied where available; users should verify complex documents.
6. **Validation depth** — output page count and E2E text/dimensions are validated; deeper object-level integrity checks are limited.
7. **Malware** — APOS does not scan PDFs for malware and does not execute PDF JavaScript; this is not an antivirus guarantee.
8. **API parity divergence** — browser and API use separate engines (pdf-lib/pypdf). Tests cover both, but future changes must keep semantics aligned.

---

## 10. Conclusion

The P1.1 page tools meet the security and privacy requirements for a local/browser-first APOS release. No critical/high issue was found. The optional local API adds a bounded, tokenized, temporary-file surface but remains unexposed and unauthenticated; public exposure would require a separate security/authorization review.
