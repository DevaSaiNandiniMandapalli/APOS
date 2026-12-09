# APOS P3.2 — Implementation Plan

**Date:** 25 November 2026  
**Status:** P3.2A implemented and verified. See `docs/APOS_P3_2A_IMPLEMENTATION_REPORT.md`.  
**Tool:** `pdf-to-markdown` (proposed) — browser-local PDF to structured Markdown  
**Registry:** Design-time baseline was 54 tools: 49 Available, 1 Conditional, 4 Planned. After P3.2A: 55 tools, 50 Available, 1 Conditional, 4 Planned.  
**Approval required:** Explicit owner authorization of P3.2A before any application code, dependency or registry change.

---

## 1. Preconditions

Before implementation starts:

- [ ] Owner explicitly authorizes **P3.2A** (browser-local only).
- [ ] The P3.2 design, feasibility, security and test plans are accepted.
- [ ] P3.2B (local-service enhanced layout) remains **out of scope**.
- [ ] No change to D1–D8 governance decisions is implied.
- [ ] No root license, notice, SBOM, Git, AI provider or public deployment change is made.
- [ ] Implementation remains local and uncommitted unless D6 is separately approved.
- [ ] Existing tools and registry counts remain intact until the new tool passes its gates.

P3.2A does not require D5 (AI), D8 (public release) or D6 (Git) for local development. It does require D7 authorization and the existing engineering rules.

---

## 2. Scope

### In scope (P3.2A)

- Browser-local PDF.js text extraction.
- Paragraph and page reconstruction.
- Size-based H1–H3 heading detection.
- Ordered/unordered list detection.
- Conservative simple-table detection with text fallback.
- External safe-link preservation.
- Image references (no binary export).
- Page markers and source page mapping.
- Safe Markdown preview and `.md` download.
- Warnings for scanned pages, ambiguous columns, table fallback, hidden text and unsupported features.
- Unit, browser E2E, independent verification and security tests.
- Documentation and registry promotion only after all gates.

### Out of scope

- OCR.
- Binary image export.
- Local-service enhanced layout (P3.2B).
- Internal link destinations.
- Math/LaTeX, code-block detection, attachments, forms, comments, annotations.
- Batch conversion in this subphase.
- AI, cloud conversion or external services.
- Public deployment, Git, license/notices, infrastructure changes.

---

## 3. Implementation subphases

### P3.2A.0 — Preflight and fixtures

**Deliverables**

- Pre-implementation source backup with checksum.
- New deterministic fixtures under `.apos/fixtures/` (or a documented fixture directory).
- Baseline capture: current registry counts, unit/API/E2E results, source hashes.
- Test harness skeleton.
- Confirm no external network dependency.

**Acceptance**

- Fixtures cover headings, lists, links, simple/complex tables, columns, Unicode, scanned, rotated, images, headers/footers, injection strings, large text, encrypted and malformed PDFs.
- Baseline tests pass before code changes.
- No application code changed.

**Estimate:** 1–2 days.

---

### P3.2A.1 — Text model and PDF.js extraction

**Deliverables**

- `core/markdown/pdf-markdown-types.ts`
- `core/markdown/pdf-text-model.ts`
- PDF.js page loading, text item extraction, viewport normalization.
- Page range parsing/validation.
- Encrypted/malformed/size/page-limit handling.
- Per-page abort/yield and cleanup.
- Unit tests for coordinate normalization, line grouping and page mapping.

**Acceptance**

- Existing fixtures extract expected text and page counts.
- Rotated fixture normalizes coordinates.
- Encrypted/malformed/oversized files fail safely.
- Source hash unchanged.
- No full-page canvas rendering.

**Estimate:** 2–3 days.

---

### P3.2A.2 — Structure detection

**Deliverables**

- `core/markdown/pdf-structure.ts`
- Line/paragraph grouping.
- Clear-gutter column detection and fallback warning.
- Heading level detection (H1–H3).
- List detection and continuation merging.
- Header/footer detection (preserve + warn).
- Conservative table candidate detection with fallback.
- Link rectangle mapping and safe URL filtering.
- Image reference counting via operator list.

**Acceptance**

- `phase4-report.pdf` page 2 does not interleave columns.
- `phase4-table.pdf` produces a valid table or an explicit fallback warning.
- Heading/list fixtures match expected structure.
- Ambiguous layouts produce warnings, not false confidence.
- No document text in logs.

**Estimate:** 4–6 days.

---

### P3.2A.3 — Markdown renderer and output validation

**Deliverables**

- `core/markdown/pdf-markdown.ts`
- Safe escaping for text, tables, links and HTML characters.
- Page markers (comments / visible / off).
- Markdown table rendering and fallback.
- Output size/character caps.
- Deterministic output.
- Unit tests for escaping, links, tables, determinism and page markers.

**Acceptance**

- Raw HTML/script strings are escaped.
- Unsafe URL schemes never become links.
- Table cells with pipes/newlines remain valid Markdown.
- Same input/options produce identical output bytes.
- Output is UTF-8 with LF endings.

**Estimate:** 2–3 days.

---

### P3.2A.4 — UI and integration

**Deliverables**

- `features/conversion/PdfToMarkdownTool.tsx`
- Lazy route in `ConversionWorkspace.tsx` (implementation phase only).
- `features/conversion/ids.ts` entry (implementation phase only).
- Registry entry as Planned, then verified only after gates.
- Settings: page range, headings, page markers, tables, links, images references, header/footer preserve.
- Progress, cancel, error, result, summary, warnings, page map, preview and download.
- Reuse `ToolShell`, `ConversionDropzone`, `ConversionProgressPanel`, `ConversionWarnings`, `ConversionSummary`, `ConversionDownload`, `MarkdownPreview`.
- Responsive and keyboard behavior.

**Acceptance**

- Full workflow works in desktop and mobile.
- Preview is safe and truncated at the existing cap.
- Download is `.md` and does not modify the source.
- Cancel stops work and clears state.
- No fake controls for unsupported image export or OCR.

**Estimate:** 3–5 days.

---

### P3.2A.5 — Verification, security and regression

**Deliverables**

- `scripts/verification/p3_2-markdown-check.mjs`
- `scripts/verification/p3_2-independent-verify.py`
- `docs/APOS_P3_2_TEST_REPORT.md`
- Updated `docs/APOS_P3_2_SECURITY_AND_PRIVACY_REVIEW.md` with actual evidence.
- Browser E2E results JSON and screenshots.
- Regression results for P1.1–P1.5 and Phase 3–8.

**Acceptance**

- All functional/security/accessibility tests pass.
- Independent text/table verification meets tolerances.
- Zero external requests; no document text in console.
- Existing suites remain green.
- Test report contains real evidence, not placeholders.

**Estimate:** 4–7 days.

---

### P3.2A.6 — Documentation and registry promotion

**Deliverables**

- Final P3.2 documentation with exact limitations.
- Registry entry `pdf-to-markdown` with honest status and `testStatus: "verified"` only after evidence.
- Master roadmap/task register update.
- README/tool counts update only if the tool is promoted.

**Acceptance**

- No claim of OCR, perfect tables, native layout or image export.
- Tool counts update from actual registry, not by assumption.
- All prior tools remain functional.
- No public deployment.

**Estimate:** 1–2 days.

---

## 4. Proposed file changes

These are **future** changes; none are made in this preparation phase.

### New files

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/markdown/pdf-markdown-types.ts` | Shared types |
| `apps/apos-web/src/core/markdown/pdf-text-model.ts` | PDF.js extraction and line model |
| `apps/apos-web/src/core/markdown/pdf-structure.ts` | Heading/list/column/table/link/image detection |
| `apps/apos-web/src/core/markdown/pdf-markdown.ts` | Safe Markdown renderer and validation |
| `apps/apos-web/src/core/markdown/pdf-markdown.test.ts` | Unit tests |
| `apps/apos-web/src/features/conversion/PdfToMarkdownTool.tsx` | UI workspace |
| `scripts/verification/p3_2-markdown-check.mjs` | Browser E2E |
| `scripts/verification/p3_2-independent-verify.py` | Independent verification |
| `docs/APOS_P3_2_TEST_REPORT.md` | Final evidence |
| `docs/verification/p3_2-markdown-results.json` | E2E report |

### Modified files (implementation only)

| File | Change |
| --- | --- |
| `apps/apos-web/src/features/conversion/ids.ts` | Add `pdf-to-markdown` |
| `apps/apos-web/src/features/conversion/ConversionWorkspace.tsx` | Lazy route |
| `apps/apos-web/src/lib/tools.ts` | Planned entry, then verified only after gates |
| `apps/apos-web/src/core/conversion/conversion-limits.ts` | Add P3.2 limits if not reusing existing constants |
| `package.json` | Add `test:pdf-to-markdown` |
| `docs/APOS_MASTER_TASK_REGISTER.md` | Update status after implementation |
| `docs/APOS_MASTER_COMPLETION_ROADMAP.md` | Update status after implementation |
| `README.md` | Counts/status only after promotion |

No backend file is required for P3.2A.

---

## 5. Dependencies

### P3.2A

No new dependency.

- PDF.js (existing, Apache-2.0)
- React (existing, MIT)
- react-markdown (existing, MIT)
- remark-gfm (existing, MIT)
- Existing APOS UI/validation/download helpers

### P3.2B (deferred)

- Existing pdfplumber/pypdf/Pillow backend stack.
- No new engine.

No AGPL/GPL or commercial engine is approved.

---

## 6. Estimate

| Work | Estimate |
| --- | ---: |
| P3.2A.0 Preflight/fixtures | 1–2 days |
| P3.2A.1 Text model | 2–3 days |
| P3.2A.2 Structure detection | 4–6 days |
| P3.2A.3 Markdown renderer | 2–3 days |
| P3.2A.4 UI/integration | 3–5 days |
| P3.2A.5 Verification/security/regression | 4–7 days |
| P3.2A.6 Documentation/promotion | 1–2 days |
| **Total P3.2A** | **16–28 engineering days** |

Complexity: **M–L**. Layout heuristics, independent verification and security hardening carry the most uncertainty.

Optional extensions:

- Binary image export: 3–6 days.
- P3.2B local-service enhanced layout: 5–9 days plus review.

---

## 7. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Column interleaving | Clear-gutter-only detection; fallback; fixture tests. |
| False headings | Conservative thresholds; warning; no bold claim. |
| Broken tables | Require consistent geometry/header; fallback to text. |
| Markdown injection | Escape HTML/Markdown; safe URL allowlist; safe preview. |
| Hidden text/redaction confusion | Prominent warning; Secure Redact PDF link. |
| Memory/CPU on large PDFs | 50 MB/300 pages; item/char caps; per-page yield; abort. |
| Parser vulnerability | Browser sandbox; updated PDF.js; no PDF JS execution. |
| Scope creep into P3.2B | Separate authorization; no backend code in P3.2A. |
| Registry inflation | Planned until all gates; `testStatus: verified` only after evidence. |
| Preview performance | Existing 120k-char cap; full download. |

---

## 8. Acceptance and promotion gates

P3.2A can move from Planned to Available only after:

1. Genuine implementation with real input/output.
2. Unit tests pass.
3. Browser E2E passes.
4. Independent pypdf/pdfplumber verification passes.
5. Security/privacy review passes with zero external requests.
6. Accessibility/responsive checks pass.
7. P1.1–P1.5 and Phase 3–8 regressions pass.
8. Documentation states exact limitations.
9. No fake controls or simulated results.
10. Owner accepts the final evidence.

If a capability fails, narrow the claim or keep the tool Conditional/Planned. Do not weaken tests.

---

## 9. Rollback and recovery

- Implementation is local and additive; no database or migration.
- Source backup before code changes.
- If the tool fails acceptance, remove the route/registry entry or keep it Planned; do not leave a fake Available tool.
- Existing Extract Text, PDF to Word/Excel/PowerPoint and other tools remain unchanged.
- No live APOS, DNS, Cloudflare, TLS or hosting change is part of this plan.
- No Git operation unless D6 is separately approved.

---

## 10. Definition of done

- Browser-local PDF to Markdown works end to end.
- Supported/partial/unsupported scenarios match the design.
- Safe preview and `.md` download work.
- Source PDF unchanged.
- No external requests, AI, uploads or logging.
- Tests and evidence are recorded.
- Docs and registry status are honest.
- Existing suites remain green.
- Owner has approved promotion.

---

## 11. Approval request

**Requested authorization:** Implement **P3.2A only** — browser-local PDF.js PDF to Markdown with:

- paragraphs, size-based headings, lists, page markers;
- conservative simple-table detection with text fallback;
- safe external links and image references;
- safe preview and `.md` download;
- no OCR, no binary image export, no local-service mode, no AI, no new dependency.

**Not requested:** P3.2B, public deployment, Git, license/notices, AI provider, infrastructure changes.

**Decision needed:** Approve, reject, defer or approve with conditions.

**Until approval:** No application code, dependency, route or registry change will be made.
