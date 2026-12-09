# APOS P1.4 - Security Review

**Date:** 25 November 2026  
**Scope:** Secure Redact PDF  
**Status:** Reviewed and tested; browser-local primary path, optional local PDFium API  
**Related:** `docs/APOS_P1_4_REDACT_PDF.md`, `docs/APOS_P1_4_TEST_REPORT.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| Browser-local document processing | PASS - no upload on UI path |
| External document/AI requests | NONE observed |
| File signature/type validation | PASS |
| File-size/page/region limits | PASS |
| Malformed/encrypted PDF handling | PASS |
| XFA handling | PASS - rejected |
| Original text removal | PASS - output has no extractable text |
| Original image/vector/form object removal | PASS - output has one new image per page and no Form XObjects |
| Annotation/attachment removal | PASS |
| Metadata removal by default | PASS |
| Optional metadata opt-out | PASS - explicit, basic Info only |
| Output reopen and structural validation | PASS |
| Source-file integrity | PASS - hashes unchanged |
| API temporary storage/cleanup | PASS |
| Single-use expiring download token | PASS |
| Redaction download token redacted in nginx | PASS |
| Document content/values in logs | None found |
| Internal path exposure | None observed |
| New AGPL/GPL dependency | None |
| Digital signatures | Not preserved - output is a new document |
| Residual risk | Documented below |

No critical or high-severity issue was found in the P1.4 scope.

---

## 2. Security model

The central claim is deliberately narrow and verifiable:

> The output PDF is a newly built image-only document. It does not contain the original PDF text, image, vector, form, annotation, attachment, optional-content or metadata objects, and selected visible regions are painted black in the rendered page image.

It does **not** claim:

- That the displayed image matches every third-party renderer exactly.
- That the original source file, browser memory or OS swap is erased.
- That the user marked every sensitive area.
- That a hash/signature proves authorship or legal authenticity.
- That rendering an untrusted PDF is safe from every parser exploit.

---

## 3. Data flow

### Browser path

```text
User PDF
  -> extension/MIME/size/signature validation
  -> PDF.js page render + text layer
  -> normalized region validation
  -> confirmation
  -> PDF.js re-render at ~200 DPI
  -> black rectangles painted into canvas pixels
  -> PNG encode
  -> new pdf-lib PDFDocument
  -> optional metadata policy
  -> save with object streams
  -> reopen: page count, no AcroForm, no annotations, metadata policy
  -> Blob download
```

No document bytes leave the browser tab.

### Optional API path

```text
POST /api/redact/apply
  -> loopback/private nginx
  -> streaming 50 MB cap
  -> PDF signature validation
  -> pypdf encryption/XFA/page checks
  -> PDFium render with annotations/forms
  -> Pillow black-region painting
  -> ReportLab image-only PDF
  -> pypdf metadata/object cleanup and validation
  -> in-memory job + single-use token
  -> GET /api/redact/download/{job}/{token}
  -> delete after download or TTL
```

The UI does not call the API.

---

## 4. Threat model and controls

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Renamed non-PDF upload | Parser abuse | `.pdf` extension, MIME, size, `%PDF-` signature | PASS |
| Empty/malformed PDF | Crash/500 | Validation and fail-closed errors | PASS |
| Encrypted PDF | Unauthorized access | Rejected with unlock-first guidance | PASS |
| XFA PDF | Unsupported processing | Best-effort raw/API detection; rejected | PASS (best-effort disclosed) |
| Oversized file/page/region count | Memory/CPU exhaustion | Browser 100 MB/100 pages/500 regions; API 50 MB/100 pages/500 regions; pixel budget | PASS |
| Coordinate race on page change | Incorrect redaction area | Page render readiness gate and normalized regions | PASS |
| Clipped/offset wide page | Incorrect area | Fit-width control and E2E visible-area handling | PASS |
| Black box over retained text | False security | Full-page raster rebuild; no original text objects | PASS |
| Hidden text/OCR layer | Recoverable content | Not rendered; no text layer in output | PASS |
| Original image retained | Recoverable pixels | Original image objects excluded; one new page image | PASS |
| Vector/Form XObject retained | Recoverable content | Original object graph excluded | PASS |
| Form/annotation retained | Data/interactivity leak | Output has no AcroForm or `/Annots`; visible only as raster | PASS |
| Attachment retained | Data leak | New output has no attachment name tree | PASS |
| Metadata retained by default | Privacy leak | Metadata omitted by default; explicit opt-out only copies basic Info | PASS |
| Output still contains sensitive marker | Redaction failure | Independent decoded-stream and raw-byte marker search | PASS |
| Source mutation | Original document loss | Source bytes never modified; hashes unchanged | PASS |
| Path traversal via filename | File overwrite/escape | Safe basename/stem, per-request temp dirs | PASS |
| Download token guessing | Unauthorized output | Random token, constant-time compare, single use, TTL | PASS |
| Token in nginx logs | Output access | `/api/redact/download` redaction pattern | PASS |
| Cross-job access | Confidentiality breach | Random job IDs/tokens; in-memory registry; private dirs | PASS |
| Temp files left behind | Data retention | Context-managed input; output removed on failure/download/TTL; orphan sweep | PASS |
| External service call | Privacy breach | No external fetch; E2E tracks origins | PASS |
| Unsafe HTML rendering of field/document content | Script injection | No PDF content inserted as HTML; text layer uses `textContent` | PASS |
| Internal path disclosure | Reconnaissance | Stable errors; no filesystem paths in responses | PASS |
| Console/debug leakage | Information disclosure | E2E console sweep; no document content logged | PASS |

---

## 5. Browser-side controls

- Existing file validation path checks extension, MIME, size and PDF header.
- Page limit 100 and region limit 500.
- Region bounds validated as normalized 0..1 with positive width/height.
- Page render readiness is tied to the current rendered page number; marking is blocked until ready.
- Only normalized coordinates are stored; no document text is stored in redaction state.
- Text selection is converted to rectangles immediately; selected text is not logged.
- Confirmation is explicit and cannot be bypassed by the primary button.
- Output is reopened and checked for page count, absence of AcroForm and annotations, and metadata policy.
- Original selectable preview is removed from the DOM after successful redaction.
- Source is never mutated.
- No external network requests; E2E reports 0 external origins.

### Raster guarantee

The output is constructed by `PDFDocument.create()` and `embedPng()` from rendered canvases. The source `PDFDocumentProxy` is only used for rendering and metadata opt-in; it is not copied into the output. Original fonts, text operators, image XObjects, Form XObjects, annotations, attachments and optional content are not part of the output object graph.

### Metadata policy

- Default: output has no document Info metadata; E2E verifies empty metadata.
- Opt-out: only basic Info fields from the source are copied; annotations/forms/attachments/hidden content remain removed.
- `pdf-lib` is created with `updateMetadata: false`; E2E verifies no metadata by default.

---

## 6. API-side controls

- PDF extension/signature validation.
- Streaming 50 MB cap; request-body guard.
- Encryption and XFA rejection.
- 100-page/500-region limits.
- 200 DPI, 16M pixel per-page budget.
- Per-request temp input/output directories.
- Output removed on failure; TTL/single-use download lifecycle.
- Semaphore concurrency and 120-second timeout.
- Per-IP rate limit.
- In-memory jobs; no database.
- Random job IDs/tokens.
- `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`.
- API access logs disabled in the production image.
- nginx redacts `/api/redact/download`.
- Output validation: page count, zero extractable text, no fields, no annotations, no attachments, metadata policy.
- No external network calls.

---

## 7. Privacy and retention

- Primary UI path: documents stay in the browser tab.
- Optional API path: loopback/private local service only.
- No analytics, external AI, cloud converter or CDN document processing.
- No document text or image content in logs.
- No persistent document store or account.
- Temporary API inputs are context-managed and removed.
- API outputs are deleted after download or TTL; orphan sweep covers leftover directories.
- The source file is never modified.
- No forensic-erasure claim is made for browser memory, OS swap or the original file.
- Output is image-only and does not retain original accessibility/selectable text.

---

## 8. Dependency and license review

No wholly new runtime package was added. `pypdfium2` was already present transitively via pdfplumber and is now explicitly declared for the optional API path.

| Package | License | Role |
| --- | --- | --- |
| pdf-lib 1.17.1 | MIT | New image-only PDF |
| PDF.js 6.5.438 | Apache-2.0 | Browser rendering/text layer |
| pypdf 7.1.1 | BSD-3-Clause | Validation/metadata cleanup |
| pypdfium2/PDFium 5.15.2 | BSD-3-Clause / Apache-2.0 | API rendering and independent test rendering |
| ReportLab 5.1.0 | BSD-3-Clause | API image-only PDF |
| Pillow 13.0.0 | HPND | Region painting and pixel checks |

No AGPL/GPL or commercial-only dependency was introduced. No license file or third-party notice was created or published.

---

## 9. Verification evidence

| Check | Result |
| --- | --- |
| Text-only output text length | 0 |
| Image-only output text length | 0 |
| Mixed output text length | 0 |
| Fields / annotations / attachments | 0 / 0 / 0 |
| Metadata default | empty |
| Sensitive marker raw/decoded hits | none |
| Page resources | one `/Image`, zero `/Form` per page |
| Redacted region black ratio | 1.0 in all tested regions |
| Unrelated sample pixels | non-black in all tested samples |
| Rotated page displayed size | 842x595, rotation normalized |
| Source hashes | unchanged |
| External origins | 0 |
| API token second use | 404 |
| nginx redaction log | `/api/redact/download/[redacted]` |
| Docker health | web + API healthy |
| Live APOS | 200; normalized content unchanged |
| Backup verification | PASS - 79 artifacts / 184 checks |

---

## 10. Residual risks

1. **Redaction is only as complete as the marked regions.** Unmarked sensitive content remains visible in the raster output.
2. **Rendering differences.** PDF.js/PDFium may render fonts or malformed content differently from another viewer. The output reflects APOS rendering, not every viewer.
3. **No forensic erasure.** The source file, browser memory, GPU/canvas memory, OS swap and network caches are outside APOS's erasure guarantee.
4. **Output is image-only.** Accessibility, selectable text, forms, links and annotations are intentionally removed. Users must not use the output where editable/searchable text is required.
5. **XFA detection is best-effort.** APOS rejects recognized XFA but does not evaluate XFA.
6. **Malicious PDF parsers.** APOS uses PDF.js/PDFium; a parser exploit remains a platform/browser risk. No JavaScript from the PDF is executed by APOS.
7. **Large outputs.** 100-page 200 DPI rasterization can produce large files; resource limits reduce but do not eliminate memory pressure.
8. **API is local-only.** Do not expose the API port directly; only nginx is published on loopback.
9. **Digital signatures.** Any prior signature is not preserved; output is a new document.
10. **Visual fidelity.** Complex transparency, blend modes or unusual fonts may render differently.

---

## 11. Conclusion

P1.4 replaces the original object graph with a new image-only PDF, paints selected regions black before encoding, validates the generated structure, and provides independent evidence that original text, forms, annotations, attachments, metadata and image/form resources are absent. The declared limitation - image-only output - is explicit. No critical or high-severity security issue remains in the tested scope; residual risks are documented and accepted.
