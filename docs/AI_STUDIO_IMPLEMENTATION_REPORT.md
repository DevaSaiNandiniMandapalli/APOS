# AI Studio Implementation Report

**Phase:** 8
**Date:** 22 November 2026
**Tools:** Summarize Document (implemented), Translate Document (blocked)

---

## 1. Tool status

| Tool | ID | Route | Status | Mode |
| --- | --- | --- | --- | --- |
| Summarize Document | `summarize-document` | `/tools/summarize-document` | **Available** | Browser-local |
| Translate Document | `translate-document` | `/tools/translate-document` | **Planned** | Provider required |

---

## 2. Summarize Document

### Source map

```text
apps/apos-web/src/core/ai/document-text.ts
apps/apos-web/src/core/ai/summarize.ts
apps/apos-web/src/core/ai/summarize.test.ts
apps/apos-web/src/features/ai-studio/SummarizeDocumentTool.tsx
apps/apos-web/src/features/ai-studio/AiStudioWorkspace.tsx
apps/apos-web/src/features/ai-studio/ids.ts
```

### Processing

- PDF text is extracted with the existing local PDF.js extractor.
- DOCX text is read from `word/document.xml` with a filtered `fflate` unzip
  and browser `DOMParser`; no remote relationships are fetched.
- TXT/Markdown text is read with `File.text()`.
- Sentences are segmented, filtered by length, scored with stopword-aware term
  frequency, position and length normalization, then selected in source order.
- Output includes source section labels such as `[Page 1]` or
  `[Paragraph 4]`.

### Output

- Markdown or plain text.
- Length: 3, 5 or 8 sentences.
- Labels: "Extractive summary", "Generated locally", "not an AI-generated
  interpretation".
- Source section count, characters, sentence count, selected count and key terms.

### Privacy

- No external AI provider.
- No API key.
- No document upload.
- No prompt is constructed or sent anywhere.
- Document text cannot issue instructions to an agent because there is no
  model or tool-execution loop.
- Source text remains in the browser tab.

### Tested

- TXT, PDF and DOCX summaries.
- Source sentences retained and labelled.
- 600,000-character input rejected.
- Encrypted PDF rejected.
- Source unchanged.
- No external or document upload request.
- Theme and responsive checks.
- Unit tests for source order, output formats and no-sentence rejection.

### Limitations

- Extractive only; no abstractive rewriting.
- No cross-sentence reasoning or contradiction detection.
- Sentence splitting is Latin-punctuation oriented.
- DOCX extraction does not fully cover headers, footers, comments or text boxes.
- Image-only PDFs require OCR first.
- Summary quality depends on source structure.

---

## 3. Translate Document — blocker

The tool remains **Planned** because APOS has:

- no bundled local translation model;
- no approved external translation provider;
- no provider credentials, consent screen, data-retention contract or rate-limit
  handling.

A dictionary mapping would be misleading and would not meet the required
translation quality or privacy standard. Implementing it as Available would
violate the Phase 8 acceptance rules.

### Required before enablement

1. Approved provider or local model.
2. Server-side credential storage (never in frontend bundles).
3. Explicit user consent with a clear description of the data sent.
4. Timeout, rate-limit and provider-error handling.
5. Real translation tests against a configured provider.
6. Privacy review of provider retention and jurisdiction.

No placeholder Translate UI or fake output was added.
