# APOS Phase 8 Pre-Implementation Audit

**Date:** 22 November 2026
**Phase:** 8 — AI, Automation, Utility and Developer Studios
**Status:** Investigation complete. Implementation authorized by the Phase 8 brief.
**Backup:** `backups/2026-11-22_phase8-preflight/` (394 files; source, docs and
scripts; excludes node_modules, .venv, dist and caches).

---

## 1. Baseline before changes

| Check | Result |
| --- | --- |
| Registered tools | **43** |
| Registered studios | **15** |
| Available | **33** |
| Conditional | **1** — Office to PDF |
| Planned | **9** |
| API/pytest | **37/37 passed** |
| Unit tests | **65/65 passed** |
| Phase 7 E2E | **139/139 passed** |
| Verify | **247/248, 0 failed, 1 N/A** |
| Production build | Pass |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `pip check` | Clean |

No working Phase 3–7 tool was modified during this audit.

---

## 2. Exact remaining Planned inventory

| # | Tool | ID | Studio | In Phase 8 scope? |
| ---: | --- | --- | --- | --- |
| 1 | Compress PDF | `compress-pdf` | PDF Essentials | **No** — outside four target studios |
| 2 | Summarize Document | `summarize-document` | AI | Yes |
| 3 | Translate Document | `translate-document` | AI | Yes, provider-dependent |
| 4 | Batch Convert | `batch-convert` | Automation | Yes |
| 5 | Workflow Builder | `workflow-builder` | Automation | Yes |
| 6 | Verify & Compare | `verify-compare` | Utility | Yes |
| 7 | PDF to JSON | `pdf-to-json` | Developer | Yes |
| 8 | PDF Inspector | `pdf-inspector` | Developer | Yes |
| 9 | API Playground | `api-playground` | Developer | Yes, restricted implementation |

The prompt authorizes AI, Automation, Utility and Developer only. `compress-pdf`
is a PDF Essentials tool and is **not implemented in Phase 8**. It remains
Planned.

---

## 3. Existing architecture relevant to Phase 8

### Frontend

- `apps/apos-web/src/lib/tools.ts` — registry.
- `apps/apos-web/src/lib/studios.ts` — studios.
- `apps/apos-web/src/pages/ToolDetail.tsx` — lazy workspaces.
- `apps/apos-web/src/core/pdf/` — PDF.js, pdf-lib, editor processors, page
  ranges.
- `apps/apos-web/src/core/document/extract-text.ts` — Phase 7 PDF text.
- `apps/apos-web/src/core/office/office-client.ts` — local service client.
- `apps/apos-web/src/components/conversion/` and `components/processing/` —
  shared UI.
- No AI, automation, utility or developer feature directories exist yet.

### Backend

- FastAPI with `/api/convert/*` and `/api/security/*`.
- Bounded uploads, temp workspaces, job tokens, timeouts, rate limiting.
- pypdf available for PDF inspection.
- No AI provider, no model runtime, no translation service.
- No arbitrary command or scripting endpoint.

### Reusable capabilities

- Browser PDF operations: rotate, merge, split, extract, watermark, page numbers,
  reorder, N-up, crop.
- Browser image-to-PDF and Markdown-to-PDF.
- Local DOCX/XLSX/PPTX → PDF renderers.
- PDF.js text extraction.
- pypdf structural inspection.
- fflate ZIP.

---

## 4. Proposed implementation decisions

### AI Studio

**Summarize Document**

- Implement a **browser-local extractive summarizer**.
- Input: PDF, DOCX, TXT (existing registered formats).
- PDF text via existing PDF.js extraction.
- DOCX text via local ZIP/XML parsing with `fflate` + `DOMParser`; no upload.
- Algorithm: sentence segmentation, stopword-aware term frequency, position and
  length scoring, top N sentences preserved in source order.
- Output: labeled extractive summary with page/paragraph references where
  available, plus TXT/Markdown download.
- No external provider, no model, no prompt-injection surface, no document
  upload.
- Clearly state that it selects source sentences and does not generate new facts.

**Translate Document**

- No approved local translation model is present.
- No external provider credentials/consent flow is configured.
- Implementing a dictionary-only “translation” would be misleading.
- Decision: keep **Planned** unless a real, provider-backed, consented
  implementation can be completed. Document the blocker.

### Automation Studio

**Batch Convert**

- Browser-local orchestration of real conversions:
  - Images → one PDF per image.
  - TXT/Markdown → PDF.
  - DOCX/XLSX/PPTX → PDF via the existing local service.
- Per-file status, failure isolation, retry, skip and ZIP of successful outputs.
- Sequential processing with a bounded queue; no arbitrary commands or scripts.
- Mixed-format batches accepted; unsupported files are skipped with a reason.

**Workflow Builder**

- Real browser-local PDF pipeline with an ordered, fixed allowlist of steps:
  - Rotate all pages.
  - Add text watermark.
  - Add page numbers.
  - Crop margins.
- Steps execute sequentially with pdf-lib; output is a new PDF.
- Invalid step configuration is rejected before execution.
- No arbitrary user expressions, scripts, network calls or filesystem access.
- Individual step status and failure reporting.

### Utility Studio

**Verify & Compare**

- Browser-local visual page comparison of two PDFs via PDF.js.
- Per-page pixel diff, changed percentage, page-count differences.
- Output a comparison PDF report and per-page diff PNGs in a ZIP.
- Visual diff only; it does not claim semantic or text-level comparison.
- Limits: 2 files, 50 MB each, 100 pages each, bounded render pixels.

### Developer Studio

**PDF to JSON**

- Browser-local PDF.js export: metadata, page dimensions/rotation and positioned
  text items with a versioned schema.
- Download/copy JSON.
- Limits and malformed/encrypted handling.

**PDF Inspector**

- Local APOS service pypdf inspection: version, page count, encryption state,
  metadata, object counts/types, fonts, images, attachments/forms/outlines and
  JavaScript presence.
- Returns structural metadata only; no document text and no arbitrary object
  dumps.
- Upload/cleanup/limits use the existing local-service pattern.

**API Playground**

- Restricted, allowlisted local API explorer.
- GET: health, status, conversion capabilities, security capabilities.
- POST: a new bounded JSON echo endpoint for testing request/response handling.
- No arbitrary URL, method, headers, credentials or file upload.
- Clearly labelled development-only.
- This avoids turning APOS into an open proxy or SSRF surface.

---

## 5. External services

No external service is required or used in the proposed Phase 8 scope.

- Summarize: local extractive algorithm.
- Translate: blocked without an approved provider.
- Batch/Workflow/Compare/JSON/Inspector/Playground: local.

No API keys are required. No document content is sent to a third party.

---

## 6. Dependencies

Phase 8 proposes **no new runtime dependency**.

| Existing dependency | Use |
| --- | --- |
| PDF.js 6.5.438 | PDF render/text extraction |
| pdf-lib 1.17.1 | PDF output, step composition, compare report |
| fflate 0.8.3 | DOCX text unzip, batch/compare ZIP |
| pypdf 7.1.1 | PDF Inspector |
| React/Vite/TypeScript | UI |

All are permissively licensed and already audited. No AGPL/GPL engine is added.

---

## 7. Security decisions

- Treat all document text as data, never as instructions.
- No LLM is present, so prompt injection cannot alter system behavior; the
  summarizer has no tool execution surface.
- Workflow steps are a fixed allowlist; no eval, shell or arbitrary code.
- API Playground has an endpoint/method allowlist and no file upload.
- Local-service Inspector validates PDF signature and uses isolated temp files.
- Compare/JSON/Batch/Workflow remain browser-local where stated.
- Output is validated before download.
- No secrets or document text in logs.

---

## 8. Acceptance tests

For each implemented tool:

- Valid fixture → real output → independent reopen/inspection.
- Empty input rejection.
- Malformed input rejection.
- Oversized input rejection.
- Source unchanged.
- No external network request.
- No console errors.
- Light/dark theme and all nine viewport widths.
- API tests for the Inspector and API Playground.
- Unit tests for summary/JSON/compare parsers where possible.

---

## 9. Expected outcome

- Implement 7 of the 8 in-scope Planned tools if all acceptance tests pass.
- Leave `translate-document` Planned with a documented provider blocker.
- Leave `compress-pdf` Planned because it is outside Phase 8 scope.
- Expected final totals: **40 Available / 1 Conditional / 2 Planned**, subject to
  actual verification. If API Playground cannot be secured safely, it remains
  Planned and the total is 39 / 1 / 3.
