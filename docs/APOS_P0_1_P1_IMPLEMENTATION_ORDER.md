# APOS P0.1 P1 Implementation Order

**Date:** 24 November 2026  
**Status:** Historical planning document. As of 25 November 2026, P1.1–P1.5 are complete and verified under the master assignment; no signed D7 approval record exists. P3 implementation is not authorized.  
**Decision ID:** D7  
**Source designs:** `docs/APOS_P1_FEATURE_TECHNICAL_DESIGNS.md`  
**Related:** `docs/APOS_FEATURE_CONVERGENCE_ROADMAP.md`, `docs/APOS_P0_1_OWNER_DECISION_REGISTER.md`

---

## 1. Recommendation

**Start with the shared page operations: Delete PDF Pages, Duplicate PDF Pages and Add Blank PDF Pages.**

Why:

1. **Browser-local** — no AI/provider, server, credential or consent dependency.
2. **Low complexity** — pdf-lib page operations and existing thumbnail/selection patterns.
3. **High parity value** — closes three live-only tools immediately.
4. **Shared foundation** — creates a `core/pdf/page-ops.ts` module and tests reused by later features.
5. **Low license risk** — pdf-lib MIT; no new dependency.
6. **Fast validation** — output page count/order can be reopened and verified deterministically.
7. **No privacy surface** — documents never leave the browser.

AI work should **not** start first because it depends on D5 (provider/privacy decision) and requires a consent/security subsystem. PDF Forms, Compress, Redact and Document Passport follow because they are browser-local but have higher validation/security complexity.

---

## 2. Proposed implementation sequence

| Order | Feature | Why here | Gate |
| ---: | --- | --- | --- |
| **1** | Delete PDF Pages | Simplest page operation; establishes page-ops/thumbnail reuse | D1–D4, D6 or local-only exception |
| **2** | Duplicate PDF Pages | Same module; ordering/max-count tests | After #1 |
| **3** | Add Blank PDF Pages | Same module; page-size/insertion tests | After #1–2 |
| **4** | Compress PDF | Reuses optimize engine; measured output; no AI | After #1–3 or parallel |
| **5** | Fill PDF Form | pdf-lib form APIs; field/flatten validation | After page-ops patterns |
| **6** | Redact PDF | Security-critical; rasterization/verification | After forms/compress; security review |
| **7** | Document Passport | Larger inspection/clean-copy surface | After redact/forms; PDF-first scope |
| **8** | AI Foundation + AI Assistant | Requires D5, provider/consent/security | D5 approved |
| **9** | Generative Document Summary | Requires AI foundation; preserve local extractive | After #8 |
| **10** | AI Document Agent | Requires AI + DOCX output validation | After #8–9 |

If the owner wants AI differentiation first, the order can change **only after D5**; page operations remain the lowest-risk starting point.

---

## 3. Feature plans

### 3.1 Delete PDF Pages

| Dimension | Plan |
| --- | --- |
| **Dependencies** | pdf-lib; existing `PdfThumbnailGrid`, `usePdfJob`, `DownloadPanel`, file validator |
| **Architecture** | New `core/pdf/page-ops.ts` with `deletePages(bytes, indices)`; `features/pdf-tools/DeletePagesTool.tsx`; registry ID `delete-pdf-pages`, route `/tools/delete-pdf-pages` |
| **Security** | Browser-local; no upload; reject encrypted/unsupported files; no path/filename trust |
| **Privacy** | No egress; no document text logging |
| **Acceptance** | Select pages; at least one remains; output page count = input − deleted; page order/content preserved; download works; source unchanged |
| **Testing** | First/middle/last/multiple pages; delete-all rejection; encrypted; malformed; output reopen; page thumbnails; responsive/a11y |
| **Limitations** | Cannot delete all pages; encrypted PDFs require explicit handling; max page limits |
| **Complexity** | **S** (1–3 days) |

### 3.2 Duplicate PDF Pages

| Dimension | Plan |
| --- | --- |
| **Dependencies** | Shared `page-ops.ts`; same UI patterns |
| **Architecture** | `duplicatePages(bytes, indices, placements)`; `DuplicatePagesTool.tsx`; registry `duplicate-pdf-pages` |
| **Security** | Browser-local; no upload; bounded output |
| **Privacy** | No egress |
| **Acceptance** | Selected pages duplicated in deterministic order; output count correct; source unchanged; download works |
| **Testing** | Single/multiple duplicates; ordering; max output; encrypted; malformed; reopen |
| **Limitations** | Max output pages; no cross-document duplication |
| **Complexity** | **S** |

### 3.3 Add Blank PDF Pages

| Dimension | Plan |
| --- | --- |
| **Dependencies** | pdf-lib `insertPage`; shared `page-ops.ts` |
| **Architecture** | `addBlankPages(bytes, position, count, sizeMode)`; `AddBlankPagesTool.tsx`; registry `add-blank-pdf-pages` |
| **Security** | Browser-local; validate position/size; bounded count |
| **Privacy** | No egress |
| **Acceptance** | Blank pages inserted at chosen positions; size matches neighbor/custom; output count correct; source unchanged |
| **Testing** | Beginning/middle/end; count; custom size; invalid position; max; reopen |
| **Limitations** | No content on blank pages; page-size bounds |
| **Complexity** | **S** |

### 3.4 Compress PDF

| Dimension | Plan |
| --- | --- |
| **Dependencies** | Existing `optimize-pdf` structural engine; pdf-lib/PDF.js |
| **Architecture** | `core/pdf/compress.ts` or shared optimize module; `CompressPdfTool.tsx`; registry `compress-pdf` (currently planned) |
| **Security** | Browser-local; decompression/page limits; no fake ratios |
| **Privacy** | No egress |
| **Acceptance** | Lossless structural profile; measured before/after; output page/text/images preserved; honest larger-output warning; source unchanged |
| **Testing** | Text/image/already-compressed fixtures; output reopen; size accuracy; encrypted; max pages |
| **Limitations** | No lossy image downsampling initially; some files may grow; do not claim guaranteed reduction |
| **Complexity** | **M** (4–10 days) |

### 3.5 Fill PDF Form

| Dimension | Plan |
| --- | --- |
| **Dependencies** | pdf-lib form APIs; PDF.js preview; existing dropzone/job/download |
| **Architecture** | `core/pdf/forms.ts` (inspect/fill/flatten); `PdfFormsTool.tsx`; registry `pdf-forms`, route `/tools/pdf-forms` |
| **Security** | Browser-local; no JavaScript actions; validate field values; flatten correctly |
| **Privacy** | Field values stay in tab; no logs/egress |
| **Acceptance** | Detect fields; fill text/checkbox/radio/dropdown; optional flatten; output reopens; fields absent when flattened; page count unchanged |
| **Testing** | Field types; required/choices; flatten; encrypted; malformed; output reopen; appearance |
| **Limitations** | AcroForm only; XFA not supported; encrypted requires unlock; complex appearances may differ |
| **Complexity** | **M** |

### 3.6 Redact PDF

| Dimension | Plan |
| --- | --- |
| **Dependencies** | PDF.js rendering, canvas, pdf-lib; no new engine |
| **Architecture** | `core/pdf/redact.ts`; `RedactPdfTool.tsx`; registry `redact-pdf`, route `/tools/redact-pdf` |
| **Security** | **High** — rasterize affected pages, remove text layer; scrub selected metadata/attachments; verify extraction |
| **Privacy** | Browser-local; no egress; warn about metadata/attachments |
| **Acceptance** | Draw boxes; apply; output text extraction does not contain redacted strings; visual check; page count preserved; source unchanged |
| **Testing** | Text/images/annotations; multi-page; metadata; encrypted; malformed; output extraction; visual regression |
| **Limitations** | Affected pages lose selectable text; file may grow; metadata/attachments need separate cleaning; not forensic erasure |
| **Complexity** | **M–L** (1–3 weeks) |

### 3.7 Document Passport

| Dimension | Plan |
| --- | --- |
| **Dependencies** | PDF.js, pdf-lib, fflate; optional metadata inspection |
| **Architecture** | `core/pdf/passport.ts` (hash/metadata/attachments/forms/JS/links/clean copy); `DocumentPassportTool.tsx`; registry `document-passport` |
| **Security** | Browser-local; never execute JS/attachments; accurate risk language; validate clean copy |
| **Privacy** | No upload; no document text in logs |
| **Acceptance** | SHA-256 fingerprint; metadata/attachments/forms/JS/hidden objects report; clean copy removes selected categories; output reopens; warnings honest |
| **Testing** | Fixtures with metadata/attachments/forms/JS/links; encrypted; clean-copy verification; hash stability; malformed |
| **Limitations** | PDF-first; Office support later; “clean” is not forensic erasure/virus-free |
| **Complexity** | **L** (2–4 weeks) |

### 3.8 AI Foundation + AI Assistant

| Dimension | Plan |
| --- | --- |
| **Dependencies** | **D5 approval**; provider contract/consent; server-side key; gateway/rate limits |
| **Architecture** | Provider abstraction; `AiAssistantTool`, consent/result panels; `core/ai/provider-client`; FastAPI `/api/ai/text`; adapters |
| **Security** | Key server-side; origin allowlist; body/char limits; timeout; prompt-injection defenses; output sanitization; no actions |
| **Privacy** | Text-only; explicit consent; minimization; no prompts/completions in logs; provider retention disclosure |
| **Acceptance** | Consent required; no request when denied; task allowlist; output sanitized; cancel/error paths; key absent from bundle; network audit |
| **Testing** | Mock provider; consent; limits; timeout/rate limit; injection corpus; key-leak scan; no external request without consent |
| **Limitations** | Provider-dependent quality/latency/cost; no automatic actions; no guarantee of factual accuracy |
| **Complexity** | **L** (2–4 weeks) |

### 3.9 Generative Document Summary

| Dimension | Plan |
| --- | --- |
| **Dependencies** | AI foundation; existing local extraction; D5 |
| **Architecture** | `DocumentSummaryTool`; local extraction → consent → `/api/ai/document-summary`; keep local extractive `summarize-document` separate |
| **Security** | Text-only; page/section minimization; consent; output sanitization |
| **Privacy** | No original file upload; show extracted text scope; provider disclosure |
| **Acceptance** | Local extractive remains default; AI mode requires consent; page ranges; output review; encrypted/empty handling |
| **Testing** | PDF/DOCX/TXT; ranges; consent denied; provider error; output validation; no unsolicited egress |
| **Limitations** | Provider-dependent; 12k-char initial cap; no images/attachments by default |
| **Complexity** | **M** |

### 3.10 AI Document Agent

| Dimension | Plan |
| --- | --- |
| **Dependencies** | AI foundation; DOCX output generator; D5 |
| **Architecture** | `AiDocumentAgentTool`; local text extraction → consent → `/api/ai/document-agent`; Markdown/structured output → DOCX; validate |
| **Security** | No macros/external relationships/scripts; sanitize Markdown; bounded output; no overwrite/upload |
| **Privacy** | Text-only; user instructions + document text disclosure; no training/logging |
| **Acceptance** | Source text extracted locally; instructions applied; DOCX valid; no macros; output review; failure paths |
| **Testing** | Structure/headings/tables; injection corpus; output size; no macros/links; provider failure |
| **Limitations** | Draft quality; no factual verification; provider-dependent; output may need editing |
| **Complexity** | **L** |

---

## 4. Shared acceptance gates

Every feature:

- [ ] Registry ID/status honest (`planned` until verified).
- [ ] File-signature validation.
- [ ] Bounded size/pages/time.
- [ ] Cancellation/cleanup.
- [ ] Source file unchanged.
- [ ] Output reopened and validated.
- [ ] Browser/local-service disclosure as applicable.
- [ ] No external request without consent.
- [ ] No AGPL/GPL engine.
- [ ] Unit + browser tests.
- [ ] Responsive/keyboard/a11y checks.
- [ ] Documentation/limitations updated.

---

## 5. Decision gates

| Gate | Required before |
| --- | --- |
| D1 ownership | Any distribution/license |
| D2 license/terms | Public source/distribution |
| D3 notices/SBOM | Distribution |
| D4 acquisition handling | Git initialization |
| D5 AI mode/provider | AI features |
| D6 Git initialization | Collaborative implementation history |
| D7 P1 authorization | Any feature work |
| D8 legal review | Public/commercial release |

Page operations may be developed locally before D6 only if the owner explicitly authorizes a local-only exception; they must not be published.

---

## 6. Recommendation summary

1. Approve **D1–D4** and **D6** (or a documented local-only exception).
2. Authorize **Delete → Duplicate → Add Blank Pages** as the first implementation slice.
3. Add **Compress PDF** next.
4. Add **PDF Forms**, then **Redact PDF**, then **Document Passport**.
5. Do not start AI until **D5** is approved; then build the AI foundation before the three AI tools.
6. Keep each feature behind honest status and tests.

No feature was implemented in this phase.
