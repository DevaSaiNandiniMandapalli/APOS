# APOS P3.2A — Security and Privacy Review

**Date:** 25 November 2026  
**Scope:** Implemented browser-local PDF to Markdown  
**Status:** Reviewed and tested; **no external document or AI request**  
**Related:** `docs/APOS_P3_2_SECURITY_AND_PRIVACY_REVIEW.md`, `docs/APOS_P3_2A_TEST_REPORT.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| Processing | Browser-local PDF.js |
| Document upload | None |
| External network request from conversion | **0 observed** |
| External AI | None |
| PDF JavaScript/actions | Not executed by APOS; `getJSActions` is not called |
| Attachments/embedded files | Not extracted |
| File signature validation | PASS |
| Size/page limits | PASS — 50 MB / 300 pages |
| Encrypted/malformed PDFs | PASS — rejected with clear errors |
| Scanned/no-text PDFs | PASS — rejected with OCR guidance |
| HTML/script escaping | PASS |
| Unsafe URL schemes | PASS — not generated |
| Markdown preview | Existing `MarkdownPreview` with `skipHtml` and URL allowlist |
| Sensitive content logging | None observed |
| Persistent document storage | None |
| Source PDF mutation | None — SHA-256 unchanged |
| New dependencies | None |
| AGPL/GPL dependency | None |
| Residual risks | Documented below |

No critical or high-severity issue was found in the implemented P3.2A scope.

---

## 2. Data flow

```text
User PDF
  -> extension/MIME/size/%PDF- validation
  -> PDF.js in the same-origin worker
  -> page.getTextContent()
  -> page.getAnnotations()
  -> optional page.getOperatorList() for image references
  -> local line/block/table reconstruction
  -> escaped Markdown
  -> validateMarkdownOutput()
  -> MarkdownPreview (skipHtml, safe URL transform)
  -> Blob download
  -> object URL revoked on reset/unmount
```

No PDF bytes, extracted text, Markdown or metadata are sent to APOS servers, external services or AI providers.

---

## 3. Threat model and controls

| Threat | Control | Verification |
| --- | --- | --- |
| Renamed non-PDF upload | Extension, MIME, `%PDF-` signature, size | P3.2A rejection tests / existing validator |
| Empty file | Rejected | Existing validator |
| Encrypted PDF | Detected and rejected with unlock guidance | E2E PASS |
| Malformed PDF | PDF.js parse failure -> safe error, no output | E2E PASS |
| Oversized file | 50 MB limit before parsing | Code review / UI limit |
| Too many pages | 300-page limit after PDF.js load | Code review / 300-page test |
| Text/item exhaustion | 200,000 items / 8,000,000 chars caps | Code review |
| Output exhaustion | 5 MB / 2,000,000 chars caps | Code review |
| Table exhaustion | 5,000 rows / 50,000 cells caps | Code review |
| Image enumeration exhaustion | 150 image references per document | Code review |
| Huge page rendering | No full-page rendering in P3.2A | Code review |
| PDF JavaScript/actions | APOS does not call `getJSActions`; no action execution | Code review |
| Attachments | Not enumerated or extracted | Code review |
| Unsafe link schemes | `http`, `https`, `mailto` allowlist; others dropped | E2E link test |
| Raw HTML/script in PDF text | HTML characters escaped; output validation rejects script tags | E2E injection test |
| Markdown injection | Structural characters escaped in plain text; table pipes escaped | Unit/E2E tests |
| Table pipe/newline injection | Pipes escaped; newlines normalized | Unit/E2E table tests |
| Preview XSS | `skipHtml`; URL transform; no `dangerouslySetInnerHTML` | Code review |
| External image fetch | Image references are text; preview uses placeholders | Network audit 0 origins |
| Sensitive logging | No document text in console/errors; generic error details | Console sweeps |
| Object URL leak | Revoked on reset/unmount | Code review / E2E reset |
| Source mutation | Source bytes never modified | SHA-256 before/after |
| Hidden/occluded text | Explicit warning; no redaction claim | UI warning / docs |
| Visual redaction confusion | Prominent Secure Redact PDF warning | UI warning |
| Bidi/control spoofing | Control characters removed; Unicode preserved; residual risk documented | Code review |
| Parser exploit | Browser sandbox + same-origin PDF.js worker; residual risk | Residual |

---

## 4. Input validation

- `.pdf` extension, PDF MIME and `%PDF-` header.
- Non-empty file.
- 50 MB limit.
- 300-page limit.
- Selected page range validated against page count.
- Encrypted PDFs rejected.
- Malformed PDFs fail closed; no partial Markdown is returned as success.
- No document text is written to logs or error details.

---

## 5. Output safety

- HTML characters (`&`, `<`, `>`) are escaped before Markdown generation.
- Markdown structural characters are escaped in paragraph/link/table text.
- Table pipes and newlines are escaped/normalized.
- Link URLs are restricted to `http:`, `https:` and `mailto:`.
- Parentheses/spaces in URLs are encoded.
- `validateMarkdownOutput` rejects raw script/iframe/object/embed markup and unescaped unsafe link syntax.
- Preview reuses `MarkdownPreview`, which skips raw HTML and transforms URLs.
- No raw HTML is generated from document content.
- No external images are loaded by the preview.
- Output is deterministic for the same input/settings.

---

## 6. Resource and lifecycle controls

- PDF.js loading task destroyed in `finally`.
- Loading-task destruction also runs on load failure.
- Pages processed sequentially with a browser yield between pages.
- Abort checks before/after extraction and before rendering.
- Per-page cleanup.
- Object URL revoked on reset/unmount.
- No LocalStorage/IndexedDB/OPFS document storage.
- No server temp files, job tokens or queues in P3.2A.

---

## 7. Privacy

- The PDF remains in the browser tab.
- No upload to FastAPI.
- No external AI, cloud conversion or analytics containing document content.
- No persistent document storage.
- Download is user-initiated.
- No document content in console logs.
- Hidden/occluded text warning is visible in the tool and in conversion warnings.

---

## 8. Hidden text and redaction

The tool explicitly warns:

> Text extraction can include hidden or occluded text. A black rectangle or visual overlay is not secure redaction. Use APOS Secure Redact PDF when content must be permanently removed.

P3.2A does not claim that extracted text equals only visible text or that visual overlays remove underlying content.

---

## 9. Dependency and license review

No new dependency was added.

| Dependency | License | Role |
| --- | --- | --- |
| `pdfjs-dist` 6.5.438 | Apache-2.0 | PDF parsing/text/annotations/image operator inspection |
| `react-markdown` 10.1.0 | MIT | Safe preview |
| `remark-gfm` 4.0.1 | MIT | Preview tables |
| React / Vite / TypeScript | MIT / MIT / Apache-2.0 | Existing UI/build |

No AGPL/GPL dependency, commercial engine, model download or provider SDK was introduced. No license file or third-party notice was created.

---

## 10. Residual risks

1. **PDF.js parser vulnerability.** A malicious PDF could exploit the browser/PDF.js. APOS relies on the browser sandbox and keeps PDF.js updated; no parser is risk-free.
2. **Heuristic conversion errors.** Wrong headings, columns, lists or tables can misrepresent structure. Warnings and preview are provided; no fidelity guarantee.
3. **Hidden text.** Extraction can reveal content that is not visually apparent. This is inherent to PDF text layers and is disclosed.
4. **Downloaded Markdown in a permissive renderer.** APOS escapes content and previews safely, but a third-party Markdown renderer may behave differently.
5. **Bidi/control characters.** Unicode is preserved; visual order can still be misleading.
6. **Large documents.** Limits reduce but do not eliminate memory/CPU pressure.
7. **No OCR.** Image-only PDFs fail with OCR guidance.
8. **No authenticity claim.** Markdown output does not prove the source PDF is complete, unmodified or authentic.

---

## 11. Security acceptance result

| Gate | Result |
| --- | --- |
| No external request | PASS — 0 origins |
| Unsafe link blocked | PASS |
| HTML/script escaped | PASS |
| Invalid/encrypted/scanned/malformed rejected | PASS |
| Source unchanged | PASS |
| No document content in console | PASS |
| Preview safe | PASS |
| Unit/E2E/independent tests | PASS |
| Regression suites | PASS |
| No new dependency/license | PASS |

**P3.2A security review: PASS within the declared browser-local scope.** Residual risks are documented and accepted for this phase.
