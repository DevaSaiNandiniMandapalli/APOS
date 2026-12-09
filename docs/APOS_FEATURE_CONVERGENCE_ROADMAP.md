# APOS Feature Convergence Roadmap

**Date:** 24 November 2026  
**Scope:** Long-term convergence between the existing live Next.js APOS and the new Vite/FastAPI APOS  
**Status:** Planning document. P1.1 implemented Delete PDF Pages, Duplicate PDF Pages and Add Blank PDF Pages; P1.2 implemented Compress PDF. All other P1 work remains unimplemented.  
**Related:** `docs/APOS_DEPLOYMENT_COMPARISON.md`, `docs/APOS_OWNERSHIP_AND_LICENSE_REVIEW.md`, `docs/APOS_P1_1_PDF_PAGE_OPERATIONS.md`

> **P1 designs:** `docs/APOS_P1_FEATURE_TECHNICAL_DESIGNS.md` contains the technical proposals for the P1 features listed here. They are designs only; nothing was implemented.

---

## 1. Purpose and rules

This roadmap defines how the two independent implementations could converge in the future without risking the live site.

Rules:

1. The live site remains unchanged unless a future Option A is explicitly approved.
2. The new repository remains independent and locally deployed.
3. No code is copied between implementations until ownership and license compatibility are approved.
4. No AGPL/GPL engine enters the default distributable build.
5. AI provider/data-processing decisions come before AI implementation.
6. Route/SEO compatibility is a release gate, not a cleanup task.
7. “Available” means implemented, tested and honest about limitations.
8. Every work item below is **not authorized for implementation in this phase**.

---

## 2. Current position

| Area | Live Next.js | New Vite/FastAPI |
| --- | --- | --- |
| Registry | 43/43 available | 40 available, 1 conditional, 2 planned |
| AI | Sarvam 105B, 3 tools | No generative AI; local extractive summary |
| Live-only tools | 15 + compress available | Absent or planned |
| New-only capabilities | — | Batch, N-up, crop, flatten, image compress/resize, PDF-to-JSON, PDF Inspector, API Playground, page counter, certificate signing |
| Hosting | Cloudflare Worker | Docker/nginx/FastAPI local |
| Auth | None | None |
| Database | None claimed | None |
| Data migration | No server data identified | No server data |

---

## 3. Priority definitions

| Priority | Meaning |
| --- | --- |
| **P0** | Decision or safety gate required before any convergence/replacement work |
| **P1** | Required for credible feature parity before an Option A replacement |
| **P2** | Important differentiator or workflow; can follow parity |
| **P3** | Nice-to-have or dependent on a later product decision |

Complexity is a rough engineering estimate for one experienced developer, including tests and documentation:

| Size | Indicative effort |
| --- | --- |
| S | 1–3 engineering days |
| M | 4–10 engineering days |
| L | 2–5 engineering weeks |
| XL | 5+ engineering weeks or a new subsystem |

These are planning estimates, not commitments.

---

## 4. Workstream 1 — Sarvam AI and privacy architecture

### Current state

| Item | Live | New |
| --- | --- | --- |
| Provider | Sarvam AI, `sarvam-105b` | None |
| Proxy | Cloudflare Worker `POST /api/ai` | None |
| Key | Server-side Worker secret `SARVAM_API_KEY` | None |
| Tools | AI assistant, Document summary, AI document agent | Local extractive `summarize-document` only |
| Limits | 12,000 chars, 128 KiB body, 20/IP/600s per isolate, 120 s timeout | 500,000 extracted chars for local summary |
| Data flow | Extracted text sent to Sarvam; file stays in browser | No external model |

### Missing functionality

- No generative summary, rewrite, explain, chat or document-transform capability in the new stack.
- No AI secret management, provider client, rate limiting, origin policy or privacy disclosure in the new stack.
- No parity for the live AI assistant or AI document agent.
- No decision on whether the new stack should use Sarvam, another provider, or remain extractive-only.

### Technical dependencies

- Approved Sarvam account, API key and commercial/data-processing terms.
- Server-side secret storage for the chosen deployment model.
- FastAPI route or serverless proxy with request validation, body limits, timeout and rate limiting.
- Browser text extraction for PDF/DOCX/TXT (partly present in the new summary tool).
- Frontend AI tool pages and explicit processing-mode disclosures.
- Network/privacy audit proving only intended text leaves the browser.

### License implications

- Sarvam is a service, not a code license; its API terms, data-retention/training terms and commercial terms apply.
- Do not copy the live Worker code until provenance/license review is complete, even though the live project is MIT.
- Avoid adding a provider SDK unless necessary; a small HTTP client reduces dependency surface.

### Security requirements

- API key never reaches the browser or logs.
- Same-origin or explicit allowlist only; no wildcard CORS.
- Request-size, character-count, instruction-count and timeout caps.
- Per-IP and global abuse controls; do not rely on per-isolate memory for a hard quota.
- No document upload; send only the text the user chooses to process.
- Redact secrets and document content from logs.
- Disclose provider, data sent, retention uncertainty and free/account status.
- Treat document text as untrusted input; prompt injection cannot be fully prevented, so do not grant the model tool/action authority.
- Add an explicit “AI may be unavailable” error path.

### Complexity

**L** — 2–4 engineering weeks for a production-quality AI foundation and three tool integrations, including tests and privacy review.

### Recommended priority

**P0 decision, P1 implementation.** Decide the provider/privacy model before any replacement plan. Implement only after ownership/license review.

---

## 5. Workstream 2 — Live-only tools and parity gaps

### 5.1 Parity table

| Feature | Live implementation | New status | Missing functionality | Technical dependencies | License implications | Security requirements | Complexity | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fill PDF form | Browser AcroForm fill/flatten | **Absent** | Field detection, fill, flatten, validation | pdf-lib form APIs or PDF.js; browser | MIT/Apache only | No upload; validate field values; flatten correctly; no hidden data | M | **P1** |
| Delete PDF pages | Browser page removal | **Absent** | Page selection and safe removal | pdf-lib | MIT | Preserve remaining pages; reject encrypted files or handle explicitly | S | **P1** |
| Duplicate PDF pages | Browser page duplication | **Absent** | Copy selected pages in order | pdf-lib | MIT | Preserve page resources; output validation | S | **P1** |
| Add blank PDF pages | Browser blank-page insertion | **Absent** | Page size matching, insertion positions | pdf-lib | MIT | Correct page geometry; no corruption | S | **P1** |
| Redact PDF | Browser boxes burned into page | **Absent** | Box selection, true content removal/flatten, verification | pdf-lib + canvas/PDF.js | MIT/Apache | **High** — overlay-only is not redaction; verify text/objects removed; warn about metadata | M–L | **P1** |
| PDF to HTML | Browser reading/layout HTML + ZIP | **Absent** | Text/layout extraction, image/table handling, safe HTML | PDF.js, fflate | Apache/MIT | Sanitize HTML; no scripts; safe links; no external image fetches | M–L | **P2** |
| PDF to Markdown | Browser Markdown + pictures | **Absent** | Headings, tables, paragraphs, page ranges | PDF.js, markdown renderer | Apache/MIT | Escape content; no raw HTML; no external images | M | **P2** |
| Image OCR | Browser Tesseract OCR | **Absent** (OCR PDF exists) | Image input, language selection, text output | Tesseract.js + language data | Apache-2.0; data terms | Local-only; no image upload; memory limits | S–M | **P2** |
| Document editor | Lexical rich-text editor + PDF export | **Absent** | Rich text, import, formatting, PDF export | Lexical (MIT) or original editor; pdf-lib/pdfmake | MIT | Sanitize pasted HTML; local-only; export validation | L | **P2** |
| Spreadsheet editor | Browser formulas + CSV export | **Absent** | Grid, formulas, CSV import/export | Original grid + formula engine | MIT/BSD | Formula injection prevention on export; local-only | L | **P3** |
| Presentation editor | Browser slides + PDF export | **Absent** | Slide editing, present mode, PDF export | Original editor + pdf-lib/pdfmake | MIT | Local-only; export validation | L | **P3** |
| AI assistant | Sarvam text assistant | **Absent** | Provider, UI, tasks, limits | AI foundation (Workstream 1) | Sarvam terms | Text-only egress; no key in browser; abuse controls | M | **P1** after AI foundation |
| AI document agent | Sarvam document-to-Word transform | **Absent** | File text extraction, instructions, DOCX generation | AI foundation + DOCX generator | Sarvam terms + MIT/BSD libs | Text egress disclosure; output validation; no macros | L | **P1** after AI foundation |
| Convert anything | Browser routing to supported converters | **Absent** | Format detection and converter routing | Existing/new converters | MIT/Apache | No unsupported/fake conversions; clear errors | M | **P2** |
| Document Passport | Browser fingerprint/metadata/attachments/forms/risks/clean copy | **Absent** | Fingerprint, metadata, attachments, forms, scripts, hidden objects, clean copy | PDF.js, pdf-lib, fflate | MIT/Apache | No upload; accurate risk reporting; clean-copy validation | L | **P1–P2** |
| Compress PDF | Browser structural rewrite + measured result | **Planned** | Structural compression, size report, limits | pdf-lib/PDF.js | MIT/Apache | No lossy claims without measurement; output validation | M | **P1** |

### 5.2 Parity sequencing

1. **P1 page operations** — delete, duplicate, add blank, compress. Fast, low-risk, closes obvious gaps.
2. **P1 forms and redaction** — higher security and validation effort.
3. **P1 AI tools** — after the AI/privacy decision.
4. **P1 Document Passport** — high-value differentiator; requires careful risk reporting.
5. **P2 converters/OCR/editor** — larger surface, more UI and validation work.
6. **P3 spreadsheet/presentation editors** — product-scope decision; expensive to match live quality.

### 5.3 Do not

- Do not copy the live components into the new repository.
- Do not mark a ported tool “available” until its output is reopened and validated.
- Do not implement redaction as a black rectangle overlay.
- Do not add an editor without sanitization and export tests.

---

## 6. Workstream 3 — PDF editing and redaction

| Capability | Live | New | Gap | Recommended approach |
| --- | --- | --- | --- | --- |
| Annotate/cover/replace text | `edit-pdf` | `edit-pdf-text` (different focus) | Live supports visual annotation/cover; new focuses on text editing | Define the target editing model before porting; do not merge UIs blindly |
| True redaction | `redact-pdf` | Absent | Box selection and permanent content removal | Build with pdf-lib + canvas; verify text extraction no longer returns redacted content |
| Form filling/flattening | `pdf-forms` | Absent | AcroForm support | pdf-lib form APIs; flatten and validate |
| Text editing | Live visual edit | New text editing | Different capability and risk | Decide whether text editing is a separate tool/product line |

**Security:** redaction must remove content, not just visually cover it. Test text extraction, object inspection and screenshots after redaction. Warn that metadata/attachments may still contain sensitive data unless cleaned.

**License:** pdf-lib MIT, PDF.js Apache-2.0. No AGPL engine needed.

**Complexity:** M–L. **Priority:** P1 for forms/redaction; P2 for editor convergence.

---

## 7. Workstream 4 — Document Passport and forms

### Document Passport

| Dimension | Detail |
| --- | --- |
| Live behavior | Fingerprint; metadata; attachments; forms; hidden objects; sharing risks; clean PDF copy |
| New equivalent | None |
| Missing | All of the above, plus risk-report accuracy and clean-copy verification |
| Dependencies | PDF.js, pdf-lib, fflate; optional metadata libraries |
| License | MIT/Apache-2.0 |
| Security | No upload; do not overstate “clean” guarantees; validate output; no execution of embedded scripts |
| Complexity | L |
| Priority | P1–P2 |

### Forms

| Dimension | Detail |
| --- | --- |
| Live behavior | AcroForm field fill, optional flatten |
| New equivalent | None |
| Missing | Field discovery, fill, flatten, validation, encrypted-file handling |
| Dependencies | pdf-lib form APIs; PDF.js for preview |
| License | MIT/Apache-2.0 |
| Security | No upload; validate field values; flatten correctly; preserve appearance |
| Complexity | M |
| Priority | P1 |

---

## 8. Workstream 5 — Route compatibility and SEO

### Current mismatch

| Category | Count |
| --- | ---: |
| Same live route path in new app | 15 (14 available + `compress-pdf` planned) |
| Changed route/ID | 13 |
| No new equivalent | 15 |

### Required work

- Maintain a canonical route map (live → new) with owner approval.
- Implement 301 redirects at the serving edge (nginx/Cloudflare) for changed routes.
- Create a chooser page for one-to-many changes (`pdf-to-office`, `document-to-pdf`, `spreadsheet-to-pdf`).
- Decide the fate of 15 removed routes: port, redirect to a relevant studio, or return a clear “not available” page.
- Regenerate `sitemap.xml`, `robots.txt` and `llms.txt` from the new registry.
- Preserve canonical URLs and Open Graph metadata.
- Monitor 404s and search-console coverage after any future cutover.

**Dependencies:** approved route map, serving-layer redirect support, SEO owner.

**License:** none beyond app code.

**Security:** redirects must not become open redirects; validate target paths.

**Complexity:** M. **Priority:** **P0 before any replacement**, P2 for a separate deployment.

---

## 9. Workstream 6 — Cryptographic signing

| Dimension | Live | New |
| --- | --- | --- |
| Visual signature | Yes (`sign-pdf`) | Yes (plus certificate signing) |
| Certificate signing | No | FastAPI/pyHanko `/api/security/sign` |
| Signature verification | No | `/api/security/verify-signature` |
| Certificate inspection | No | `certificate-info` |
| Key handling | N/A | User-supplied certificate/password; server memory |

### Missing/decisions

- UI/UX for certificate selection, password handling and trust explanation.
- Trust-store behavior: “cryptographically intact” vs “trusted” must be clearly separated.
- Timestamping/OCSP/CRL behavior and offline validation limits.
- Whether signing runs locally, server-side, or both.
- Certificate/privacy policy and retention (no key persistence).

### License

pyHanko MIT, cryptography Apache-2.0/BSD. No AGPL.

### Security

- Never log certificates, passwords or document contents.
- Keep keys in memory only; wipe references where practical.
- Validate certificate chains and explain untrusted/self-signed results.
- Do not claim legal signature validity beyond cryptographic verification.
- Rate-limit and size-limit signing requests.

### Complexity

M–L. **Priority:** P2 for live convergence; already a new-stack differentiator.

---

## 10. Workstream 7 — PDF processing engines

| Engine area | Live | New | Convergence decision |
| --- | --- | --- | --- |
| Browser PDF creation/manipulation | pdf-lib / `@cantoo/pdf-lib` | pdf-lib | Standardize on MIT pdf-lib; validate feature parity |
| Browser rendering/text | PDF.js | PDF.js | Standardize; retain Apache NOTICE |
| Browser OCR | Tesseract.js | Tesseract.js | Standardize; review language data terms |
| Office generation | Browser DOCX/XLSX/PPTX helpers | python-docx/openpyxl/python-pptx + reportlab | Keep permissive; validate output structurally |
| Office-to-PDF | Optional LibreOffice server | LibreOffice conditional | Keep disabled until installed/licensed/tested |
| High-fidelity PDF-to-Word/Excel/PPTX | pdf2docx/PyMuPDF optional backend | Native permissive implementations | **Do not port AGPL**; improve native engines or buy a commercial license |
| OCR PDF | Browser Tesseract | Server/client Tesseract | Keep permissive; verify searchable text layer |
| Repair/optimize | Browser structural rewrite | pypdf/server + browser | Validate with damaged fixtures; no data loss |
| Signing | Visual only | pyHanko | Keep pyHanko (MIT); do not add AGPL |
| Compression | Browser structural | Planned | Implement measured structural compression; no fake ratios |

### Guardrails

- No PyMuPDF, MuPDF, Ghostscript or Poppler in default images.
- If an AGPL engine is ever required, isolate it behind a separately distributed service with a recorded legal decision.
- Record engine/version/license for every adapter.
- Re-run dependency and image license audits at release time.

**Complexity:** L (architecture and validation). **Priority:** P1.

---

## 11. Workstream 8 — User data and migration

| Item | Finding | Required action |
| --- | --- | --- |
| Accounts | None | No migration |
| Database | None identified | Confirm runtime; no DB backup exists |
| Server documents | None claimed | Confirm no hidden persistence |
| Browser preferences | LocalStorage | Document reset/export behavior if origin changes |
| AI history | None found | Do not introduce silent history |
| Job metadata | New stack in-memory only | Document restart loss |
| Temp files | New private volume; TTL | Verify cleanup and no cross-deployment mount |
| Logs | No document contents | Audit logging before launch |

**Security/privacy:** if the new stack ever stores preferences, jobs or AI history, define retention and deletion before launch.

**Complexity:** S (validation/documentation), potentially M if hidden state is found. **Priority:** P0 confirmation before replacement.

---

## 12. Convergence phases

### R0 — Decisions and guardrails (no code)

- Ownership/license decision.
- AI provider/privacy decision.
- Route map approval.
- Remote backup/rollback access plan.
- Engine/license guardrails.
- Public deployment authorization model.

**Exit:** written decisions recorded; no code copied.

### R1 — Critical parity

- AI foundation + AI assistant/document summary/AI document agent (if approved).
- PDF forms.
- Delete/duplicate/add blank pages.
- Compress PDF.
- Redaction.
- Document Passport (or explicit deferral).

**Exit:** live-only critical tools either ported with tests or formally accepted as removed.

### R2 — Editors and converters

- Document editor.
- Spreadsheet editor (if product scope approves).
- Presentation editor (if product scope approves).
- PDF-to-HTML, PDF-to-Markdown.
- Image OCR.
- Universal converter.

**Exit:** each tool has real processing, output validation, limits and truthful status.

### R3 — Compatibility and hardening

- 301 redirects and SEO metadata.
- Certificate signing UX/trust if converging into live.
- Full dependency/license/SBOM audit.
- Remote restore test.
- Cross-browser/responsive/a11y/security regression.

**Exit:** replacement readiness review passes; still no deployment without approval.

### R4 — Optional future deployment

- Option B (separate public deployment) or Option A (replacement) only after explicit approval.
- No work in this phase is authorized now.

---

## 13. Effort summary

| Workstream | Complexity | Indicative effort |
| --- | --- | --- |
| R0 decisions/guardrails | S–M | 1–2 weeks |
| AI foundation + 3 AI tools | L | 2–4 weeks |
| Page operations + compress | S–M | 1–2 weeks |
| Forms + redaction | M–L | 2–4 weeks |
| Document Passport | L | 2–4 weeks |
| PDF-to-HTML/Markdown + image OCR | M–L | 2–4 weeks |
| Document editor | L | 3–5 weeks |
| Spreadsheet/presentation editors | XL | 6–12 weeks |
| Route/SEO compatibility | M | 1–2 weeks |
| Engine hardening + audits | L | 2–4 weeks |

A realistic convergence program is **several months of part-time engineering**, not a short migration. Editors and high-fidelity conversion are the largest cost centers.

---

## 14. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| AI provider decision delayed | Blocks parity and replacement | Decide provider/privacy before R1 |
| AGPL engine accidentally shipped | Legal/distribution risk | Enforce dependency allowlist; image scans; legal review |
| Route/SEO breakage | Traffic/bookmark loss | Approved redirect map; post-cutover monitoring |
| “Available” status overstated | Trust damage | Output validation and honest limitations |
| Redaction implemented as overlay | Security incident | Content-removal tests and verification |
| Editors consume the roadmap | Delays parity | Defer P3 editors unless product-critical |
| Code copied without provenance | Ownership/license risk | Written attestation; no copy until review |
| Remote rollback unavailable | Failed cutover becomes outage | Cloudflare access + tested restore before Option A |

---

## 15. Recommendation

1. Complete **R0 decisions** first: ownership/license and AI/privacy.
2. Build **R1 critical parity** before considering replacement.
3. Keep editors and high-fidelity conversion as later, explicitly funded work.
4. Do not implement, merge, copy or deploy anything in this roadmap yet.
5. Revisit Option A only after R3 exit criteria and a tested remote rollback.
