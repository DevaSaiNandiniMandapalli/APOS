# APOS PDF Security Report

**Phase:** 3
**Scope:** the six browser-local APOS tools and their shared engine.
**Result:** security smoke check **3/3 passed**; unit validation tests pass.

Evidence: `docs/verification/phase3-security-results.json`.

---

## 1. Security model

Phase 3 is **browser-only**:

- Documents are read with the File API and processed by pdf-lib in a Web Worker.
- No document bytes are sent to the APOS API, pdfcpu, S-PDF, PDF Master, or any
  external service.
- No account, cloud storage, analytics, or telemetry.
- Source files are never opened for writing.
- Outputs are new Blobs and download URLs are revoked.

## 2. Controls implemented

| Control | Implementation | Test evidence |
| --- | --- | --- |
| Extension check | `file-types.ts` requires `.pdf` | Unit: wrong extension rejected |
| MIME check | `isPdfMime` accepts PDF/empty | Unit validation |
| Magic-byte signature | `%PDF-x.y` within first 1024 bytes | Unit: valid/non-PDF |
| Empty file | Zero-byte rejection | Unit |
| Per-file size | 100 MB | Unit with configurable cap |
| Total size | 250 MB | Unit |
| File count | merge 20, counter 20 | UI/engine checks |
| Page limits | 2,000 input / 5,000 merged / 500 extract / 100 split outputs | Unit 100-page and engine checks |
| Malformed PDF | pdf-lib page-tree validation and typed error | Unit malformed fixture |
| Encrypted PDF | explicit `encrypted-pdf` error; no fake count | Unit + E2E Page Counter |
| Page range validation | 1-based, bounds/reverse/empty checks | Unit range tests |
| Duplicate page selection | Extract rejects duplicates | Unit |
| Invalid rotation | only 0/90/180/270 | Unit |
| Filename sanitization | path basename, reserved names, special chars, length | Unit |
| Output collision | unique filename suffix | Unit + split/merge E2E |
| Original overwrite | always new output Blob | E2E source hash check |
| Object URL cleanup | revoked after 30 s | code review |
| Worker timeout | 120 s then terminate | code |
| Cancellation | terminate worker and reject | code path (not timed E2E) |
| External requests | network check during merge | Security smoke 3/3 |
| Server fallback | none; browser adapter only | Registry check |
| Arbitrary paths | no server path API in APOS | code review |
| Logging content | no document content logging | code review |

## 3. Network verification

The security smoke test processed a real merge in Edge and observed:

- 98 requests, all to the APOS dev origin (`127.0.0.1:5173`).
- **0 external-origin requests.**
- **0 requests to ports 5177, 8000, 8001, or 4000.**
- No failed security-relevant request beyond the browser's ordinary dev HMR
  behavior.

This verifies that the tool did not call pdfcpu, S-PDF, PDF Master, or a remote
service.

## 4. Privacy behavior

- The privacy notice is visible on every tool page: browser-local, no upload.
- No document content in URLs, logs, error details, or LocalStorage.
- Error details from pdf-lib may contain parser text but are rendered locally;
  they are not logged or transmitted by APOS.
- Metadata is displayed, not persisted.
- The tool pages fetch local dev status for the APOS dashboard hook; that request
  contains no document data.

## 5. Password-protected files

Phase 3 does not implement password entry. The loader maps
`encrypt|password|decrypt` errors to `encrypted-pdf`:

> “This PDF is password-protected. APOS cannot open it without the password.”

Users get a clear failure instead of a silently empty or fabricated result.
Page Counter E2E confirms this with the protected fixture.

## 6. Server security boundary

The existing PDF Toolkit API is **not exposed** and no server adapter is enabled.
This avoids:

- unauthenticated local uploads,
- the 512 MB pdfcpu buffering behavior,
- arbitrary `/api/open`/`/api/reveal` paths,
- missing CORS/CSRF controls,
- unmanaged server temp output.

A future server adapter must satisfy the checklist in
`docs/APOS_ENGINE_ADAPTER_REFERENCE.md` before it can be enabled.

## 7. Residual risks

1. **Browser memory exhaustion** from large/complex PDFs remains possible within
   the 100 MB/2,000-page caps. Caps reduce but do not eliminate memory pressure.
2. **PDF parser exposure:** pdf-lib parses untrusted files in the browser tab.
   A parser bug could crash the tab; it cannot escape the browser sandbox.
3. **No APOS CSP yet.** The app does not define a production CSP; this is a
   hardening item for deployment.
4. **PDF.js rendering worker** uses a bundled worker; no CDN is used, but the
   worker itself is a large parser surface.
5. **No real-device iOS/Android test.** Headless Edge passes responsive checks;
   Safari/Chrome memory behavior remains unverified.
6. **Cancellation** is implemented by termination but not separately timed in
   E2E.
7. **Metadata is read-only**; no editing risk yet.
8. **No OCR/Office/server conversion** in this phase, so their attack surface is
   absent.

## 8. Verdict

The six tools meet the Phase 3 privacy and security requirements: local-only
processing, signature validation, bounded inputs, no overwrite, no external
document transfer, no server fallback, and honest encrypted-file errors. The
remaining risks are browser resource limits and production CSP/real-device
hardening, not hidden data transfer.
