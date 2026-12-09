# APOS P1 Feature Technical Designs

**Date:** 24 November 2026  
**Status:** Design proposals for the remaining P1 features. P1.1 implemented Delete PDF Pages, Duplicate PDF Pages and Add Blank PDF Pages; P1.2 implemented Compress PDF. No other P1 feature was implemented.  
**Scope:** P1 parity features identified in `docs/APOS_FEATURE_CONVERGENCE_ROADMAP.md`

---

## 1. Design rules

1. Keep the live and new deployments independent.
2. Reuse the new repository’s existing browser-local architecture and security patterns.
3. No AGPL/GPL engine in the default stack.
4. No AI provider enabled without the consent/privacy architecture in `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`.
5. No “available” status until output is reopened and validated.
6. Do not copy live components; implement against the new repository’s patterns.
7. Every feature must have limits, errors, cancellation/cleanup and tests.

### Existing patterns to reuse

| Pattern | Location |
| --- | --- |
| Tool shell, status/mode badges, limits disclosure | `apps/apos-web/src/components/processing/ToolShell.tsx` |
| File dropzone/signature validation | `components/files/PdfDropzone`, `core/files/file-validator.ts` |
| Browser job runner/progress/cancel | `core/engine/usePdfJob`, `ProcessingProgressPanel`, `ToolErrorPanel` |
| Page thumbnails/selection | `components/pdf-preview/PdfThumbnailGrid` |
| Download panel | `components/downloads/DownloadPanel` |
| PDF load/save | `core/pdf/pdf-loader.ts` |
| Page range parsing | `core/pdf/page-ranges.ts` |
| Existing page operations | `core/pdf/pdf-processor.ts` |
| Editor/page operations | `core/pdf/pdf-editor-processor.ts` |
| Limits | `core/engine/processing-limits.ts` |
| Local API job/token model | `apps/apos-api/app/conversion/jobs.py`, routers |
| Registry/status | `apps/apos-web/src/lib/tools.ts` |

---

## 2. AI foundation and AI Assistant

### Objective

Add a consent-based generative text assistant (summarize, rewrite, explain, chat) only if the owner approves an AI mode.

### Current state

- New APOS has no generative AI.
- `summarize-document` is local extractive; it must stay distinct.
- Live APOS has `ai-assistant` with Sarvam 105B; that is not approval for the new stack.

### Proposed UX

1. User enters/pastes text or chooses a local text file.
2. Select task: Summarize, Rewrite, Explain, Ask.
3. If external mode: show consent panel (provider, data sent, purpose, retention link, cancel/send).
4. Run with progress/cancel.
5. Show output with “review before use” notice; copy/download only.
6. Local extractive alternative remains available.

### Proposed modules

```text
apps/apos-web/src/features/ai-studio/AiAssistantTool.tsx
apps/apos-web/src/features/ai-studio/AiConsentPanel.tsx
apps/apos-web/src/features/ai-studio/AiResultPanel.tsx
apps/apos-web/src/core/ai/provider-client.ts
apps/apos-web/src/core/ai/consent.ts
apps/apos-web/src/core/ai/validation.ts
apps/apos-api/app/ai/router.py
apps/apos-api/app/ai/gateway.py
apps/apos-api/app/ai/providers/<provider>.py
```

### Contract (conceptual)

```text
POST /api/ai/text
{
  "task": "summarize" | "rewrite" | "explain" | "chat",
  "text": "...",
  "consent": {
    "provider": "approved-provider-id",
    "dataCategories": ["text"],
    "acknowledged": true
  }
}
-> { "text": "...", "provider": "...", "model": "...", "usage": {...} }
```

Server must re-check provider allowlist and consent; a browser-only checkbox is not sufficient.

### Limits

- 12,000 input characters (initial).
- 128 KiB request body.
- Task allowlist.
- 30–120 s timeout.
- Rate limit per IP/session + global budget.
- No file upload; text only.

### Security/privacy

- Key server-side only.
- No prompts/completions in logs.
- Output sanitized; no HTML/scripts.
- No automatic actions.
- Prompt injection treated as untrusted input.

### Tests

- Validation/limits.
- Consent required/denied/revoked.
- Provider mock success/error/timeout/rate limit.
- Network audit: no request without consent.
- Output sanitization/injection corpus.
- Key-leak scan.

### Complexity / priority

**L / P1 after AI decision.** Requires an approved provider/privacy model.

### Open decisions

Provider, default mode, retention terms, cost ceiling, consent copy, fallback.

---

## 3. Generative Document Summary

### Objective

Add a generative summary for PDF/DOCX/TXT that matches the live `document-summary` capability **without** replacing the existing local extractive `summarize-document`.

### Current state

- New: `summarize-document` — local extractive, no egress.
- Live: `document-summary` — Sarvam 105B generative summary.
- Do not silently change the existing tool’s meaning.

### Proposed UX

- Two clearly labeled modes:
  - **Local extractive (default)** — current tool.
  - **AI summary (consent)** — new `document-summary` route/tool.
- File is parsed locally; show extracted text/character count.
- Consent panel before any external transfer.
- Summary length/format; output review.

### Proposed modules

```text
apps/apos-web/src/core/ai/document-text.ts        # reuse
apps/apos-web/src/features/ai-studio/DocumentSummaryTool.tsx
apps/apos-web/src/core/ai/consent.ts
apps/apos-api/app/ai/router.py
```

### Data flow

```text
File -> local extraction (PDF.js/DOCX ZIP/TXT)
     -> selected page/section text
     -> consent
     -> same-origin AI gateway
     -> provider
     -> sanitized summary
     -> user review/download
```

No original file is uploaded.

### Limits

- 12,000 characters (initial), page/section selection.
- 10 MB file / 500,000 extracted characters for local parsing.
- No images/attachments/metadata sent by default.
- Encrypted PDFs rejected with unlock-first guidance.

### Security/privacy

- Show exactly what will be sent.
- Do not send full document if a page range is selected.
- No retention by APOS; provider terms disclosed.
- Prompt injection cannot trigger actions.

### Tests

PDF/DOCX/TXT extraction, page ranges, empty/encrypted files, consent denied, provider error, output sanitization, no external request without consent.

### Complexity / priority

**M / P1 after AI foundation.** Keep local extractive tool unchanged.

---

## 4. AI Document Agent

### Objective

Turn a source PDF/DOCX/TXT into a new Word document following user instructions, with consent and output validation.

### Current state

- Live: `ai-document-agent` (Sarvam).
- New: absent.

### Proposed UX

1. Choose source; extract text locally.
2. Enter instructions (e.g., “reorganize into a report with headings”).
3. Show what text will be sent; consent.
4. Generate Markdown/structured text.
5. Convert to DOCX locally or via a permissive server generator.
6. Validate DOCX; review/download.

### Proposed modules

```text
apps/apos-web/src/features/ai-studio/AiDocumentAgentTool.tsx
apps/apos-web/src/core/ai/document-agent.ts
apps/apos-web/src/core/office/docx-export.ts        # or existing generator
apps/apos-api/app/ai/router.py
```

### Security

- Instructions are user input; document text is untrusted data.
- No macros, external relationships or scripts in DOCX.
- Output size/page limits; sanitize Markdown; no HTML execution.
- No automatic file overwrite or upload.
- Clearly label AI-generated draft; do not claim factual verification.

### Tests

DOCX structure, headings/tables, instruction handling, injection corpus, output size, no macros/links, provider failure.

### Complexity / priority

**L / P1 after AI foundation.**

---

## 5. Fill PDF Form

### Objective

Fill standard AcroForm fields locally and optionally flatten them.

### Current state

- Live: `pdf-forms` available.
- New: absent.

### Proposed UX

1. Drop PDF; parse form fields.
2. Render field list/overlay.
3. Fill text, checkbox, radio, dropdown.
4. Choose flatten or preserve fields.
5. Validate; download.

### Proposed modules

```text
apps/apos-web/src/core/pdf/forms.ts
apps/apos-web/src/features/pdf-editor/PdfFormsTool.tsx
apps/apos-web/src/features/pdf-editor/ids.ts
apps/apos-web/src/lib/tools.ts
```

Use pdf-lib form APIs; no server.

### Validation/limits

- Encrypted PDFs: require unlock first or explicit error.
- Max pages/fields (e.g., 500 pages / 1,000 fields).
- Validate required fields and choice values.
- Flatten output must not retain editable fields; appearance preserved.
- Output page count unchanged.

### Security/privacy

- Browser-local; no upload.
- Field values not logged/persisted.
- No JavaScript actions or external submit.

### Tests

Text/checkbox/radio/dropdown, flatten, encrypted, malformed, output reopen, page count, no form fields after flatten.

### Complexity / priority

**M / P1.**

---

## 6. Delete PDF Pages

### Objective

Remove selected pages and download the remaining document.

### Proposed UX

- Thumbnail grid; select pages; show remaining count; confirm; download.
- Reject deleting every page.

### Proposed modules

```text
apps/apos-web/src/core/pdf/page-ops.ts       # new shared page operations
apps/apos-web/src/features/pdf-tools/DeletePagesTool.tsx
```

Reuse `PdfThumbnailGrid`, `usePdfJob`, `DownloadPanel`.

### Validation/limits

- 1–2,000 pages; at least one page remains.
- Encrypted PDF handling.
- Output page count = input − deleted.
- Preserve page order/resources.

### Tests

First/middle/last page, multiple disjoint pages, delete-all rejection, encrypted file, output reopen.

### Complexity / priority

**S / P1.**

---

## 7. Duplicate PDF Pages

### Objective

Duplicate selected pages in a chosen order.

### Proposed UX

- Select pages; choose insertion position/order; preview count; download.

### Proposed modules

```text
apps/apos-web/src/core/pdf/page-ops.ts
apps/apos-web/src/features/pdf-tools/DuplicatePagesTool.tsx
```

### Validation/limits

- Max output pages (e.g., 2,000 / existing limits).
- Duplicate order deterministic.
- Preserve page content/resources.
- Reject empty selection.

### Tests

Single/multiple duplicates, ordering, max limit, encrypted, output reopen/page count.

### Complexity / priority

**S / P1.**

---

## 8. Add Blank PDF Pages

### Objective

Insert blank pages at chosen positions, matching neighbouring or custom page size.

### Proposed UX

- Choose position (before/after page or end), count, size mode.
- Preview; download.

### Proposed modules

```text
apps/apos-web/src/core/pdf/page-ops.ts
apps/apos-web/src/features/pdf-tools/AddBlankPagesTool.tsx
```

### Validation/limits

- Max pages; valid position; size bounds.
- Match width/height of neighbouring page or standard size.
- Output page count = input + inserted.

### Tests

Beginning/middle/end, multiple blanks, custom size, invalid position, max limit, output reopen.

### Complexity / priority

**S / P1.**

---

## 9. Compress PDF

### Objective

Provide a real, measured structural compression tool, distinct from `optimize-pdf` if product semantics require it.

### Current state

- Live: `compress-pdf` available (structural rewrite).
- New: `compress-pdf` **planned**; `optimize-pdf` already available with lossless structural optimization.

### Proposed UX

- Choose profile: **Structural (lossless)** initially.
- Show before/after size and honest warning if output grows.
- Do not offer a “lossy image compression” profile until implemented and tested.

### Proposed modules

```text
apps/apos-web/src/core/pdf/compress.ts        # or shared optimize engine
apps/apos-web/src/features/pdf-repair/CompressPdfTool.tsx
apps/apos-web/src/lib/tools.ts                # planned -> available only after tests
```

### Validation/limits

- Page count/text/images preserved for lossless mode.
- Actual byte measurement.
- Encrypted/corrupt handling.
- Decompression-bomb and page limits.
- No false “up to X% smaller” claim.

### Tests

Fixtures (text/image-heavy/already-compressed), output reopen, size report accuracy, larger-output warning, encrypted, max pages.

### Complexity / priority

**M / P1.** Do not mark available until measured tests pass.

---

## 10. Redact PDF

### Objective

Permanently remove sensitive content inside user-drawn boxes — not merely cover it.

### Proposed UX

1. Render pages; draw boxes; review all pages.
2. Warn that metadata/attachments may need separate cleaning.
3. Apply redaction.
4. Verify text extraction no longer contains redacted content.
5. Download flattened/rasterized output with clear limitations.

### Proposed modules

```text
apps/apos-web/src/core/pdf/redact.ts
apps/apos-web/src/features/pdf-security/RedactPdfTool.tsx
apps/apos-web/src/features/pdf-security/ids.ts
```

### Recommended first implementation

**Rasterize affected pages** to a flattened image and rebuild the PDF. This guarantees the visual content is removed and eliminates the underlying text layer on those pages.

Limitations to disclose:

- Affected pages lose selectable text/searchability.
- File size may increase.
- Non-affected pages can remain vector.
- Metadata/attachments require separate scrubbing.

An object-level text-removal mode can be researched later; do not ship an overlay-only “redaction.”

### Validation/security

- Extract text from output and assert redacted strings are absent.
- Visual regression fixtures.
- Scrub metadata/attachments where selected.
- No upload; memory/page limits.
- Warn that redaction is irreversible.

### Tests

Text under boxes, images, annotations, multi-page, metadata, output text extraction, visual check, encrypted, malformed.

### Complexity / priority

**M–L / P1.** Security-critical; do not rush.

---

## 11. Document Passport

### Objective

Provide a local document fingerprint, metadata/attachment/form/risk report and a clean-copy action.

### Current state

- Live: `document-passport` available (PDF/Office).
- New: absent.

### Proposed UX

1. Choose PDF (initial scope); parse locally.
2. Show SHA-256 fingerprint, page count, metadata, attachments, forms, JavaScript, embedded files, external links, hidden/optional content.
3. Risk badges with plain-language explanations.
4. Offer “create clean copy” with explicit scope (metadata/attachments/forms/scripts).
5. Validate clean copy; warn that “clean” cannot guarantee forensic erasure.

### Proposed modules

```text
apps/apos-web/src/core/pdf/passport.ts
apps/apos-web/src/features/utility-studio/DocumentPassportTool.tsx
apps/apos-web/src/features/utility-studio/ids.ts
apps/apos-web/src/lib/tools.ts
```

Use PDF.js for parsing, pdf-lib for clean copy, fflate for attachments; no execution.

### Validation/limits

- 50 MB / 300 pages initial.
- SHA-256 of original and output.
- Detect but never execute JavaScript.
- Encrypted PDF: metadata/report only; no content claims.
- Clean copy removes selected categories; verify absence.
- Do not claim “virus-free” or “forensically erased.”

### Security/privacy

- Browser-local; no upload.
- No document text in logs.
- Do not open attachments/links.
- Accurate risk language; no security guarantees beyond tested checks.

### Tests

Fixtures with metadata, attachments, forms, JavaScript, hidden objects, external links, encrypted, clean-copy verification, hash stability.

### Complexity / priority

**L / P1–P2.** High product value; scope PDF first.

---

## 12. Shared implementation gates

Every P1 feature must pass:

- [ ] Registry ID/status updated honestly.
- [ ] Real file-signature validation.
- [ ] Limits and cancellation.
- [ ] Browser-local disclosure or explicit local-service disclosure.
- [ ] Output reopened/validated independently.
- [ ] Source file unchanged.
- [ ] No external request unless consented.
- [ ] No AGPL/GPL engine.
- [ ] Unit + browser tests.
- [ ] Responsive/a11y checks.
- [ ] Documentation/limitations updated.

---

## 13. Priority summary

| Feature | Complexity | Priority | Dependency |
| --- | --- | --- | --- |
| AI foundation + AI Assistant | L | P1 | Provider/privacy approval |
| Generative Document Summary | M | P1 | AI foundation |
| AI Document Agent | L | P1 | AI foundation + DOCX output |
| Fill PDF Form | M | P1 | pdf-lib form APIs |
| Delete PDF Pages | S | P1 | Shared page-ops |
| Duplicate PDF Pages | S | P1 | Shared page-ops |
| Add Blank PDF Pages | S | P1 | Shared page-ops |
| Compress PDF | M | P1 | Existing optimize engine |
| Redact PDF | M–L | P1 | Rasterization/verification |
| Document Passport | L | P1–P2 | PDF.js/pdf-lib/fflate |

No feature was implemented in this phase.
