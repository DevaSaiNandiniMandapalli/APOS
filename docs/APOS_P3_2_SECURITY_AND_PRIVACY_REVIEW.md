# APOS P3.2 — Security and Privacy Review

**Date:** 25 November 2026  
**Scope:** Proposed browser-local PDF to Markdown converter (P3.2A)  
**Status:** Implemented controls verified; see `docs/APOS_P3_2A_SECURITY_REVIEW.md`.  
**Related:** `docs/APOS_P3_2_PDF_TO_MARKDOWN_DESIGN.md`, `docs/APOS_P3_2_TECHNICAL_FEASIBILITY.md`

> This is an engineering security review, not a legal privacy opinion. It describes the intended controls and the residual risks that must be re-tested after implementation.

---

## 1. Summary

| Area | P3.2A design position |
| --- | --- |
| Processing mode | Browser-local PDF.js |
| Document upload | None |
| External AI / cloud conversion | None |
| Network requests from document content | None |
| Temporary server files | None in P3.2A |
| Persistent document storage | None |
| File signature validation | Required |
| Size/page limits | 50 MB / 300 pages |
| Encrypted PDFs | Rejected; unlock first |
| Malformed PDFs | Rejected; no partial output |
| PDF JavaScript/actions | Not executed |
| Attachments/embedded files | Not extracted |
| Hidden/occluded text | Extracted if present in the text layer; warning required |
| Visual redaction | **Not treated as secure redaction** |
| Markdown preview | Raw HTML skipped; safe URL allowlist |
| Output escaping | Required for text, tables, links and HTML characters |
| Sensitive content logging | None |
| New dependency | None |
| AGPL/GPL | None |

P3.2A is privacy-preserving by construction: the PDF stays in the browser tab. The main risks are parser exposure, misleading extraction of hidden text, heuristic conversion errors and unsafe Markdown output.

---

## 2. Data flow

### 2.1 P3.2A — browser-local

```text
User selects PDF
  -> extension/MIME/size/signature validation
  -> PDF.js document load in the bundled same-origin worker
  -> page.getTextContent() + page.getAnnotations()
  -> optional page.getOperatorList() for image references
  -> line/block/table detection in the tab
  -> Markdown string
  -> output validation and escaping
  -> safe preview (react-markdown, skipHtml, URL allowlist)
  -> Blob download
  -> object URL revoked on reset/unmount
```

No document bytes, extracted text, Markdown or metadata are sent to APOS servers, external services or AI providers.

### 2.2 P3.2B — optional local service (not authorized)

```text
Browser -> POST /api/convert/... (127.0.0.1 only)
  -> existing upload limit, PDF signature validation
  -> isolated temp input directory
  -> pdfplumber/pypdf extraction
  -> Markdown output
  -> in-memory job + single-use token + TTL
  -> download
  -> delete output on download/TTL/failure
```

P3.2B is not part of this design approval and must not be implemented without a separate decision.

---

## 3. Assets and sensitive data

| Asset | Sensitivity | P3.2A handling |
| --- | --- | --- |
| PDF bytes | High | Stay in browser memory; never uploaded. |
| Extracted text | High | Held in React state/memory for preview/download; no logging or persistence. |
| Document metadata | Medium | Not required for P3.2A; do not include in Markdown by default. |
| Links | Low–medium | Only safe external schemes; no automatic fetch. |
| Images | High | References only; no binary export in P3.2A. |
| Markdown output | High | Generated locally; downloaded by the user. |
| Error details | Low | Generic messages; do not include document text. |
| Source hash | Low | May be computed for "source unchanged" verification; not displayed as authenticity. |

---

## 4. Threat model and controls

| Threat | Impact | Control | Status in design |
| --- | --- | --- | --- |
| Renamed non-PDF upload | Parser abuse | `.pdf` extension, MIME advisory, `%PDF-` signature, size limit | Required |
| Malformed PDF | Crash / undefined behavior | PDF.js parse failure -> safe error; no output | Required |
| Encrypted PDF | Unauthorized content access | Detect and reject; instruct user to unlock | Required |
| PDF JavaScript/actions | Script execution | Do not call `getJSActions`; do not execute actions; PDF.js does not run PDF JS | Required |
| Embedded files/attachments | Data exfiltration | Do not enumerate or extract attachments | Required |
| Malicious link annotation | Phishing / script URL | Allow only `http`, `https`, `mailto`; escape; no auto-open | Required |
| Raw HTML in PDF text | XSS in permissive renderer | Escape `<`/`>`; preview `skipHtml`; no raw HTML generation | Required |
| Markdown injection | Misleading formatting | Escape structural markers in plain text; generate only intended structure | Required |
| Table pipe/newline injection | Broken/malicious table | Escape `|`, normalize newlines, validate column counts | Required |
| Huge text layer | Memory/CPU exhaustion | 50 MB/300 pages, max text items/chars, per-page yielding, abort | Required |
| Huge page/operator list | Memory/CPU exhaustion | No full-page rendering; cap operator inspection; image references optional | Required |
| Text bomb / repeated glyphs | UI freeze | Max output characters; fail or truncate with explicit warning | Required |
| Path traversal via filename | File overwrite | Browser download only; `sanitizeBaseName`; no server path | Required |
| Sensitive text in logs | Privacy leak | No `console.log` of text; generic errors; no analytics | Required |
| Object URL leakage | Memory/privacy | Revoke on reset/unmount; no persistent cache | Required |
| Hidden/occluded text extraction | False sense of redaction | Warning: selectable text may include hidden content; direct to Secure Redact PDF | Required |
| Visual redaction mistaken for removal | Confidentiality breach | Prominent warning; never claim redaction | Required |
| Bidi/control-character spoofing | Misleading output | Strip C0/C1 controls; flag bidi controls; preserve text but warn | Required |
| External image fetch | Privacy leak | Preview renders image placeholders; no external image loading | Required |
| Clipboard leakage | Privacy | No automatic clipboard write; user action only | Required |
| Local service exposure (P3.2B) | Document upload risk | Not implemented; would use loopback-only, token/TTL, disclosure | Deferred |
| Dependency supply chain | Malicious package | No new dependency; existing lockfile; license audit | Required |
| Parser exploit in PDF.js | Browser compromise | Browser sandbox, same-origin worker, updates; residual risk | Residual |

---

## 5. Input controls

- Extension `.pdf` and MIME `application/pdf` are checked, but the signature is authoritative.
- Require `%PDF-` in the first 1,024 bytes, matching existing APOS validation.
- Reject empty files.
- Enforce **50 MB** and **300 pages** for P3.2A.
- Reject encrypted PDFs with an unlock-first message.
- Reject malformed PDFs; do not emit partial Markdown from a failed parse.
- Do not trust page count from the filename or metadata; use PDF.js `numPages`.
- Validate the selected page range against `numPages`.
- Use a single PDF.js loading task per run; destroy it in `finally`.
- Abort checks before/after every page and during block rendering.

---

## 6. Resource limits

| Limit | Proposed value | Enforcement |
| --- | ---: | --- |
| File size | 50 MB | Before PDF.js load |
| Pages | 300 | After document load |
| Text items | 200,000 | During extraction; fail with clear error |
| Extracted characters | 8,000,000 | During extraction; fail or stop cleanly |
| Markdown output | 5 MB / 2,000,000 characters | Before download; explicit error if exceeded |
| Preview | 120,000 characters | Existing `CONVERSION_LIMITS.markdownPreviewCharacters` |
| Table rows | 5,000 | Detection cap; warning/fallback |
| Table cells | 50,000 | Detection cap; warning/fallback |
| Image references | 150 | Operator inspection cap; warning |
| Worker timeout | 120 s | Existing worker/operation timeout pattern |

No full-page canvas rendering is used in P3.2A. If optional image export is later added, it must have its own pixel, dimension, count and total-byte caps.

---

## 7. Output safety

### 7.1 Markdown escaping

- Escape raw HTML characters in document text.
- Escape Markdown structural characters in paragraph text unless they are intentionally generated.
- Escape `|` in table cells; replace newlines with spaces or `<br>`.
- Escape link text and URL parentheses/spaces.
- Do not emit raw HTML from document content.
- Do not emit YAML front matter in P3.2A.

### 7.2 URL allowlist

Allow only:

- `http:`
- `https:`
- `mailto:`

Reject or strip:

- `javascript:`
- `data:`
- `file:`
- `vbscript:`
- `blob:`
- unknown schemes
- protocol-relative URLs unless explicitly resolved to `https:`

### 7.3 Preview

- Reuse `MarkdownPreview`, which uses `skipHtml` and a URL transform.
- Images are placeholders; no external image requests.
- Links open only on user click with `rel="noreferrer noopener"`.
- Preview is bounded; the full download remains available with a truncation notice.
- Never render extracted text with `dangerouslySetInnerHTML`.

### 7.4 Download

- UTF-8 `.md` file only.
- Safe base name, no path components.
- Blob created locally; object URL revoked.
- No server output token or URL in P3.2A.
- The source PDF is never modified.

---

## 8. Privacy

- No document upload.
- No external AI.
- No cloud conversion.
- No analytics or telemetry containing document text.
- No persistent document storage (no LocalStorage/IndexedDB/OPFS in P3.2A).
- No document text in console logs, errors or performance marks.
- No metadata extraction beyond what is needed for conversion; metadata is not written to Markdown by default.
- The user controls the downloaded file; APOS does not retain it.
- The preview and extracted text remain in browser memory until reset/unmount.

---

## 9. Hidden text, redaction and authenticity

This is a required product warning, not an optional note:

> PDF text extraction returns selectable text, which may include hidden, occluded, off-page or duplicate text. A black rectangle drawn over content does not remove the underlying text layer. Use **Secure Redact PDF** when content must be removed.

P3.2 must not:

- Claim that extracted text matches only visible content.
- Claim that a visually redacted PDF is safe.
- Claim that Markdown output is authentic, complete or legally equivalent to the PDF.
- Claim authorship, signature validity or provenance.

The optional Document Passport separately addresses byte identity; it does not prove authenticity.

---

## 10. Dependency and license review

P3.2A uses existing dependencies only:

| Dependency | License | Security note |
| --- | --- | --- |
| `pdfjs-dist` 6.5.438 | Apache-2.0 | Parser runs in same-origin worker; keep updated; do not execute PDF JS. |
| `react-markdown` 10.1.0 | MIT | Preview only; `skipHtml`; no raw HTML. |
| `remark-gfm` 4.0.1 | MIT | Tables/strikethrough; no network. |
| `fflate` 0.8.3 | MIT | Only needed if image ZIP export is later approved. |

No new dependency, AGPL/GPL package, commercial engine or model download is introduced. D3 notices/SBOM remain pending and are not changed by this design.

---

## 11. Residual risks

1. **PDF.js parser vulnerability.** A malicious PDF could exploit the parser/browser. APOS relies on the browser sandbox and keeps PDF.js updated; no parser is risk-free.
2. **Heuristic conversion errors.** Headings, columns, lists and tables can be wrong. Warnings and preview are required; no fidelity guarantee.
3. **Hidden text.** Extraction can reveal text that is not visually apparent. This is inherent to PDF text layers and must be disclosed.
4. **Markdown injection.** Escaping and safe preview reduce risk, but a downloaded `.md` opened in a permissive third-party renderer may still behave differently.
5. **Bidi/control characters.** Unicode preservation can produce misleading visual order; controls should be flagged.
6. **Large documents.** Limits reduce but do not eliminate memory pressure or UI stalls.
7. **No OCR.** Scanned pages produce no text; OCR is a separate tool.
8. **No authenticity.** Text extraction does not prove the document is complete, unmodified or authentic.
9. **Local-service mode (future).** P3.2B would introduce a local upload and temporary files; it needs a separate review and disclosure.
10. **Browser differences.** PDF.js/Unicode behavior may differ across browsers; E2E must cover Chromium/Edge and responsive layouts.

---

## 12. Security acceptance gates

P3.2A cannot be marked Available until:

- No external network request is observed during conversion or preview.
- Malformed, encrypted, oversized and over-page-limit PDFs fail safely.
- No document text appears in console/errors.
- Raw HTML and unsafe URLs are escaped/stripped.
- Table cells and link text are escaped correctly.
- Source SHA-256 is unchanged.
- Cancellation stops processing and leaves no object URL leak.
- Preview is safe and bounded.
- Unit, E2E, independent extraction and regression tests pass.
- This review is updated with actual implementation evidence.

No security result is claimed before those tests exist.
