# APOS P1.3 - Security Review

**Date:** 24 November 2026  
**Scope:** Fill, Create and Edit PDF Forms  
**Status:** Reviewed and tested; browser-local primary path, optional local inspect/fill API  
**Related:** `docs/APOS_P1_3_PDF_FORMS.md`, `docs/APOS_P1_3_TEST_REPORT.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| Browser-local document processing | PASS - no upload on the UI path |
| External document/AI requests | NONE observed |
| File signature/type validation | PASS |
| File-size/page-count/field-count limits | PASS |
| Malformed/encrypted PDF handling | PASS |
| XFA handling | PASS - detected best-effort and blocked |
| Unsupported field preservation | PASS |
| Field name/value validation | PASS |
| Safe field removal / annotation integrity | PASS after fix |
| Output reopen and structure verification | PASS |
| Source-file integrity | PASS - hashes unchanged |
| API temporary storage/cleanup | PASS |
| Single-use expiring download token | PASS |
| Document contents/values in logs | None found |
| Internal path exposure | None observed |
| New AGPL/GPL dependency | None |
| Digital signatures | **Invalidated by byte changes - disclosed** |
| Residual risk | Documented below |

No critical or high-severity issue was found in the P1.3 scope. One structural defect (dangling widget annotation after removal) was found by independent output inspection and fixed before acceptance.

---

## 2. Data flow

### 2.1 Browser path

```text
User PDF
  -> local extension/MIME/size/signature validation
  -> PDF.js thumbnails
  -> main-thread form inspection
  -> Web Worker
       -> pdf-lib load
       -> validate fields/values/names/coordinates
       -> fill/create/edit AcroForm dictionaries
       -> detach removed widgets from page /Annots
       -> update field appearances
       -> save with object streams
       -> reopen output
       -> verify page count, field values, field presence
       -> verify every page annotation reference resolves
  -> Blob download
```

No document bytes leave the browser tab. No document contents or field values are written to `localStorage`, `sessionStorage`, IndexedDB, URLs or logs.

### 2.2 Optional local API path

```text
POST /api/forms/inspect
POST /api/forms/fill
  -> loopback/private nginx
  -> streaming 50 MB cap
  -> PDF signature validation
  -> per-request temporary input directory
  -> pypdf inspect/fill in a threadpool
  -> bounded concurrency and 120 s timeout
  -> output validation
  -> in-memory job + single-use token
  -> GET /api/forms/download/{job}/{token}
  -> delete after download or TTL
```

The API does not create fields or remove fields. The UI does not call the API.

---

## 3. Threat model and controls

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Renamed non-PDF upload | Parser abuse | `.pdf` extension, PDF MIME, size and `%PDF-` signature checks; MIME never trusted alone | PASS |
| Empty/malformed PDF | Crash/500 | Signature/size validation; pdf-lib/pypdf errors mapped to stable codes | PASS |
| Encrypted PDF | Unauthorized access/errors | Rejected with unlock-first guidance before form processing | PASS |
| Oversized file/page/field counts | Memory/CPU exhaustion | Browser 100 MB / 2,000 pages / 500 fields / 100 created fields; API 50 MB / 300 pages / 500 fields | PASS |
| Huge text value | Memory/UI abuse | 10,000-character global limit; field `/MaxLen` also enforced | PASS |
| Malicious field name | Path/injection/ambiguity | 80-character cap; control/path characters rejected; duplicate names rejected; dotted renames rejected | PASS |
| Duplicate field names | Corrupt form tree | Client and engine validation | PASS |
| Out-of-page coordinates | Corrupt widgets | Page bounds and positive-size validation | PASS |
| Invalid option value | Reader inconsistency | Option membership checked against AcroForm `/Opt` | PASS |
| XFA confusion | False support claim/data loss | Raw `/XFA` preflight plus form API check; operations blocked; never claimed as supported | PASS (best-effort detection disclosed) |
| Unsupported field deletion | User data loss | Unsupported fields are listed and preserved; only supported fields have edit/remove controls | PASS |
| Field removal leaves dangling annotation | Corrupt output/reader crash | Widget refs detached from all page `/Annots`; output annotation refs verified; unit/E2E regression requires 0 dangling | PASS |
| Output with wrong page count | Data loss | Reopened and page count compared | PASS |
| Values not persisted | Silent failure | Reopened and per-field values verified | PASS |
| Flattening without consent | Loss of interactivity | No flattening in any P1.3 operation; explicit Flatten PDF remains separate | PASS |
| Source mutation | Original document loss | Source bytes never modified; E2E hashes unchanged | PASS |
| Path traversal via filename | File overwrite/escape | Safe basename/stem; per-request temp directories | PASS |
| Download token guessing | Unauthorized output | Random 32-byte token, constant-time compare, single use, TTL | PASS |
| Cross-job access | Confidentiality breach | Random job IDs/tokens; in-memory registry; private temp dirs | PASS |
| Temp files left behind | Data retention | Context-managed input dirs; output deleted on failure, after download or at TTL; orphan sweep | PASS |
| External service call | Privacy breach | No external fetch; E2E observed 0 external origins | PASS |
| Unsafe HTML rendering of field content | Script injection | React text rendering; no `dangerouslySetInnerHTML`; no HTML from PDF fields | PASS |
| Internal path disclosure | Reconnaissance | Stable error codes/messages; no filesystem paths in HTTP responses | PASS |
| Console errors leak data | Information disclosure | E2E checks console; no document content logged | PASS |

---

## 4. Browser-side controls

- File validation uses the existing `validatePdfFile` path:
  - `.pdf` extension.
  - PDF MIME.
  - non-empty file.
  - configured size limit.
  - PDF header signature.
- PDF processing runs in a dedicated Web Worker; cancellation terminates it.
- Field names:
  - Must be non-empty and at most 80 characters.
  - Must not include `.` for creation or rename.
  - Must not include `<>:"/\\|?*` or control characters.
  - Must be unique among all current fields, including unsupported fields.
- Field values:
  - Text is length-limited and checked against `/MaxLen`.
  - Checkbox values must be boolean.
  - Radio/dropdown values must be existing options.
  - Required fields cannot be empty during Fill.
- Read-only fields are not modified by the Fill UI.
- XFA is blocked before fill/create/edit.
- Unsupported fields are not rendered as editable controls and are never silently removed.
- Output verification:
  - Reopen with pdf-lib.
  - Compare page count.
  - Verify every expected field/value.
  - Verify every page annotation reference resolves.
- Source bytes are never mutated.
- No HTML is generated from field names or values.
- No external network requests; E2E tracks request origins.

### XFA limitation

pdf-lib removes XFA data when loading. APOS checks for a raw `/XFA` marker before load, but XFA inside compressed object streams may not expose that marker. In that case the tool does not claim XFA support and will show no supported AcroForm fields. XFA data is never evaluated or rewritten.

---

## 5. API-side controls

- PDF extension and signature validation.
- Streaming upload cap of 50 MB; request-body guard rejects oversized bodies early.
- Page cap of 300 and field cap of 500.
- Per-request temporary input directory and output directory.
- Output directory removed on failure; successful outputs deleted after download or TTL.
- Semaphore concurrency limit and 120-second timeout.
- Per-IP rate limit (20/min default; test override 1,000/min).
- In-memory jobs only; no database.
- Random job IDs and single-use download tokens.
- `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` on downloads.
- API access logs are not used for document content; errors do not include stack traces or document contents.
- nginx download-token redaction covers form downloads in addition to existing conversion, security and page downloads.
- pypdf inspect/fill is bounded and runs in a threadpool.
- The API does not implement field creation or removal; browser-only create/edit reduces server attack surface.

### API response content

`/api/forms/inspect` returns field names, types, current values, options and page numbers to the local caller. This is necessary for parity and is not logged. The endpoint is intended for loopback/private use only; the Docker deployment publishes only nginx on `127.0.0.1:8080`, not the API port.

---

## 6. Privacy and retention

- Primary UI path: documents stay in the browser tab.
- Optional API path: documents go only to the loopback/private local service.
- No analytics, external AI, cloud converter or CDN document processing.
- No document text, field values or image content in logs.
- No persistent document store, user account or application database introduced.
- Temporary API inputs are context-managed and removed after the request.
- API outputs are deleted after download, on failure, or when the job TTL expires; an orphan sweep covers leftover output directories.
- The source file is never modified.
- Existing digital signatures are invalidated by byte-changing form operations; this is disclosed in the tool UI and registry limitations.
- This is not a forensic-erasure guarantee. It documents the actual file lifecycle.

---

## 7. Dependency and licence review

No new runtime dependency was added.

| Package | License | Role |
| --- | --- | --- |
| `pdf-lib` 1.17.1 | MIT | AcroForm inspect/fill/create/edit, save and reopen |
| `pdfjs-dist` 6.5.438 | Apache-2.0 | Source-page preview |
| `pypdf` 7.1.1 | BSD-3-Clause | Optional local API inspect/fill |
| Browser Web Worker / Blob APIs | Platform API | Isolated processing and download |

No AGPL/GPL dependency was introduced. No license file or third-party notice was created, changed or published.

---

## 8. Verification evidence

| Check | Result |
| --- | --- |
| External request origins | 0 across all form workflows |
| Encrypted PDF rejection | PASS |
| Malformed PDF rejection | PASS |
| XFA rejection | PASS |
| No-form PDF handling | PASS - no fake fields |
| Required-field validation | PASS |
| Invalid option/name/bounds validation | PASS |
| Unsupported field preservation | PASS - forms still contain list box/button after fill and edit |
| Fields remain editable | PASS - 6 fields / 8 widgets after fill |
| Output page count | PASS |
| Values persist after reopen | PASS |
| Dangling annotations after removal | 0 |
| Source hashes unchanged | PASS |
| Mobile overflow at 390 px | 0 px |
| Console errors | None |
| API single-use token | PASS - second download 404 |
| Form download token redaction | PASS - nginx log shows `/api/forms/download/[redacted]` |
| API XFA rejection | PASS - 422 `unsupported-xfa` |
| API temp/output lifecycle | PASS by implementation and existing job-store tests |
| Docker containers | Both healthy |
| Live APOS | 200; normalized content unchanged |
| Authoritative backup | PASS - 79 artifacts / 184 checks |

---

## 9. Residual risks

1. **XFA detection is best-effort.** Compressed XFA may appear as an empty/unsupported form rather than an explicit XFA error. APOS never claims XFA support.
2. **Digital signatures are invalidated.** Any form byte change breaks existing signatures. Users must re-sign after editing.
3. **Standard font encoding.** Appearance updates use Helvetica/WinAnsi; characters outside that encoding may fail with an `unsupported-character` error rather than producing a broken appearance.
4. **Unsupported fields are preserved, not validated.** APOS does not evaluate signature, button, list-box or unknown field semantics; producers with unusual hierarchies may behave differently in third-party readers.
5. **Visual fidelity in every reader is not proven.** Output structure and values are independently verified; pixel-level rendering in Acrobat, Foxit and browser readers is outside P1.3 scope.
6. **Complex producer-specific forms.** Some PDFs use unusual field trees, duplicate names or appearance dictionaries. APOS fails closed or preserves unsupported objects, but a broad third-party corpus was not tested.
7. **Local API is not a multi-tenant service.** It is designed for loopback/private use. The Docker deployment publishes only nginx on loopback; do not expose the API directly.
8. **No forensic erasure claim.** Temporary files are deleted by lifecycle controls, but APOS does not claim guaranteed forensic erasure on all storage media.
9. **No JavaScript actions.** APOS does not execute or preserve newly authored form JavaScript; existing scripts are outside the tested scope and are not executed by APOS.

---

## 10. Conclusion

P1.3 uses real AcroForm APIs, keeps documents browser-local by default, validates untrusted field data, preserves unsupported fields, blocks XFA, verifies generated output and avoids persistent document storage. The independent-inspection defect found during field removal was fixed and covered by regression tests. No critical or high-severity security issue remains in the tested P1.3 scope; the residual risks above are explicit and disclosed.
