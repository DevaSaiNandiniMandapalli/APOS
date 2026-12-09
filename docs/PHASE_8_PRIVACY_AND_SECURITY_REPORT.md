# APOS Phase 8 Privacy and Security Report

**Date:** 22 November 2026
**Scope:** Summarize Document, Batch Convert, Workflow Builder,
Verify & Compare, PDF to JSON, PDF Inspector, API Playground.

---

## 1. Processing disclosure

| Tool | Processing | External service |
| --- | --- | --- |
| Summarize Document | Browser-local extractive scorer | None |
| Batch Convert | Images/text/Markdown browser; Office local service | None |
| Workflow Builder | Browser-local pdf-lib steps | None |
| Verify & Compare | Browser-local rendering/diff | None |
| PDF to JSON | Browser-local PDF.js | None |
| PDF Inspector | Local APOS service `/api/inspect/pdf` | None |
| API Playground | Same-origin allowlisted local API | None |

No API key, external AI model, analytics or third-party document service is
used.

---

## 2. AI privacy

Summarize Document:

- No document or extracted text is uploaded.
- No prompt is sent to a model.
- No provider credentials exist.
- The source text remains in the browser tab.
- Output is explicitly labelled **extractive**, generated from source sentences.
- Prompt injection has no agent/tool surface to target; document text is never
  interpreted as instructions.
- DOCX text is parsed from local package bytes; external relationships are not
  fetched.
- Encrypted PDFs are rejected with an unlock-first message.

Translate Document:

- Remains **Planned** rather than silently sending content to an unconfigured
  provider.
- Requires an approved provider, consent, server-side credentials and data-
  retention review before enablement.

---

## 3. Automation security

Batch Convert:

- Fixed conversion operations only; no user code, shell or arbitrary URL.
- Office files use the existing bounded local conversion endpoints.
- Per-file failures are isolated.
- Sources are never modified.
- Queue limit 20 files / 200 MB.

Workflow Builder:

- Fixed step allowlist: rotate, watermark, page numbers, crop.
- No `eval`, `Function`, shell, network request or filesystem access.
- Step configuration is validated; a failed step stops the workflow.
- Source unchanged; output reopened with pdf-lib.

No workflow can authorize external actions or execute document content.

---

## 4. Developer security

PDF to JSON:

- Parses local PDF with PDF.js.
- Limits: 50 MB, 300 pages, 100,000 text items, 10 MB output.
- Does not execute JavaScript from the PDF.

PDF Inspector:

- Separate `/api/inspect/pdf` endpoint.
- PDF signature validation; temp directory; streaming 50 MB cap.
- Rate limit, semaphore, 60-second timeout.
- Returns structural metadata only; no page text or raw object contents.
- Detects JavaScript but never executes it.
- Encrypted files return encryption metadata and no page content.
- Path-traversal upload names neutralized.
- Response and logs do not include document text.

API Playground:

- Fixed endpoint selector; no arbitrary URL, method, headers, credentials or
  file upload.
- Same-origin fetch only.
- JSON echo body capped at 64 KB.
- Invalid JSON rejected before transmission.
- Response body capped at 200,000 characters.
- Development-only label.

---

## 5. Validation and limits

- File signatures and extensions checked before processing.
- PDFs: 50 MB / 300 pages (exact limits vary by tool).
- Compare: 100 pages per file, 2M render pixels per page.
- Summary: 10 MB source / 500,000 extracted characters.
- Workflow: 100 MB / 8 steps.
- JSON: 100,000 text items / 10 MB output.
- Inspector: 50 MB.
- Playground echo: 64 KB.
- Batch: 20 files / 200 MB.

Outputs are validated by reopening with pdf-lib/pypdf or parsing generated JSON.

---

## 6. Tested security behavior

- Summary rejects 600,000-character input and encrypted PDFs.
- Summary makes no `/api` or external request.
- Batch isolates corrupt DOCX failure, skips PDF and preserves successes.
- Workflow output rotation/crop verified; source unchanged.
- Compare source unchanged; browser-local.
- PDF to JSON source unchanged; no external request.
- Inspector response contains no fixture text.
- Inspector encrypted metadata path tested.
- Inspector rejects invalid signature and wrong extension.
- Path traversal filename test passes.
- API Playground GET/POST and invalid JSON tested.
- API Playground oversized echo body test passes.
- 41 API tests, 120 browser tests, no console errors on successful flows.

---

## 7. Residual risks

- PDF.js and pypdf process untrusted PDFs; browser/process isolation is the
  boundary.
- Extractive summarization can misrepresent emphasis by selecting sentences out
  of context, but it does not invent text.
- Visual diff is threshold-based and not a semantic change audit.
- API Playground is intentionally restricted; it is not a general HTTP proxy.
- Local service uses HTTP on loopback in development; production HTTPS is a
  Phase 9/deployment concern.
- Temp files are application-deleted; no forensic-erasure claim.
- No real mobile hardware or adversarial PDF corpus beyond existing fixtures.
- Translate Document remains blocked by missing approved infrastructure.
