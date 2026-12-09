# APOS P3.2 — Test and Acceptance Plan

**Date:** 25 November 2026  
**Status:** Plan executed for P3.2A; see `docs/APOS_P3_2A_TEST_REPORT.md`.  
**Scope:** Browser-local PDF to Markdown (P3.2A)  
**Related:** `docs/APOS_P3_2_PDF_TO_MARKDOWN_DESIGN.md`, `docs/APOS_P3_2_TECHNICAL_FEASIBILITY.md`, `docs/APOS_P3_2_SECURITY_AND_PRIVACY_REVIEW.md`

> This document defines the evidence required before the tool can be marked Available. It does not invent passing results.

---

## 1. Test strategy

| Layer | Purpose | Tooling |
| --- | --- | --- |
| Unit | Pure text/line/block/table/escaping logic | Vitest |
| Integration | PDF.js text extraction and model building on real fixtures | Vitest + PDF.js legacy/browser-compatible environment |
| Browser E2E | Upload, settings, progress, preview, download, errors, responsive | Playwright against local Docker/Vite |
| Independent verification | Compare output with a different PDF parser | Python `pdfplumber` + `pypdf` |
| Security | Limits, malformed/encrypted input, escaping, network privacy | Playwright + static checks |
| Accessibility | Keyboard, labels, focus, contrast, mobile | Playwright + manual review |
| Regression | Existing APOS suites | Existing npm/Pytest suites |

No tool is marked Available until every required layer passes and the evidence is recorded.

---

## 2. Fixtures

### 2.1 Existing fixtures to reuse

| Fixture | Contents | P3.2 use |
| --- | --- | --- |
| `.apos/fixtures/p1_4-text.pdf` | 2 pages, headings/body text, metadata | Basic text, headings, page markers |
| `.apos/fixtures/phase4-report.pdf` | 3 pages; title, headings, body, image, table, two-column page, landscape page | Headings, columns, table, image reference, rotated/mixed page sizes |
| `.apos/fixtures/phase4-table.pdf` | 2 pages, ruled tables | Simple table detection and multi-page warning |
| `.apos/fixtures/phase4-unicode.pdf` | Accented Latin, Greek, Cyrillic, currency, punctuation | Unicode preservation |
| `.apos/fixtures/phase4-scanned.pdf` | 1 image-only page | Scanned/no-text path |
| `.apos/fixtures/phase5-long.pdf` | 20 pages, simple text | Multi-page and performance smoke |
| `.apos/fixtures/phase9-json-300.pdf` | 300 pages, simple text | Page-limit boundary and performance |
| `.apos/fixtures/sample-3page.pdf` | 3 pages, simple text | Basic smoke |
| `.apos/fixtures/sample-protected.pdf` | Password-protected PDF | Encrypted rejection |
| `.apos/fixtures/phase7-encrypted.pdf` | Encrypted PDF | Encrypted rejection |
| `.apos/fixtures/phase4-malformed.pdf` | Malformed PDF | Fail-closed handling |
| `.apos/fixtures/phase6-damaged-xref.pdf` | Damaged xref | Malformed/repair behavior |
| `.apos/fixtures/p1_4-rotated.pdf` | Rotated page | Viewport normalization |

### 2.2 Proposed new fixtures for implementation

Create during implementation, not during design preparation.

| Fixture | Contents | Purpose |
| --- | --- | --- |
| `p3_2-headings.pdf` | H1/H2/H3 + body + false-heading candidates | Heading thresholds and confidence |
| `p3_2-lists.pdf` | Unordered, ordered, nested, continuation lines | List detection/merging |
| `p3_2-links.pdf` | External https/mailto, unsafe `javascript:`, internal destination | Link allowlist and mapping |
| `p3_2-table-simple.pdf` | Ruled table with header | Exact Markdown table |
| `p3_2-table-merged.pdf` | Merged cells | Fallback/warning |
| `p3_2-table-borderless.pdf` | Borderless columns | Conservative detection |
| `p3_2-table-multipage.pdf` | Table continuation across pages | No silent merge; warning |
| `p3_2-columns-clear.pdf` | Two columns with one gutter | Column order |
| `p3_2-columns-complex.pdf` | Three columns/sidebar | Best-effort + warning |
| `p3_2-code.pdf` | Monospace block | Code-block limitation |
| `p3_2-footnotes.pdf` | Footnotes/references | Reading order |
| `p3_2-rtl.pdf` | Arabic/Hebrew mixed with LTR | Bidi limitation |
| `p3_2-images.pdf` | Multiple images/inline image | Image references |
| `p3_2-header-footer.pdf` | Repeated headers/footers/page numbers | Detection warning |
| `p3_2-injection.pdf` | `<script>`, raw HTML, pipes, backticks, Markdown markers | Escaping |
| `p3_2-large-text.pdf` | Large but valid text layer | Output/character caps |
| `p3_2-empty.pdf` | No text, no images | No-text error |
| `p3_2-corrupt.pdf` | Truncated/invalid PDF | Fail closed |

Fixtures must be generated deterministically and stored without sensitive data.

---

## 3. Functional test cases

### 3.1 Upload and validation

| ID | Case | Expected |
| --- | --- | --- |
| U1 | Valid PDF | Accepted; file card shows name/size/pages. |
| U2 | `.pdf` extension but non-PDF signature | Rejected with `invalid-signature`. |
| U3 | Empty file | Rejected. |
| U4 | Over 50 MB | Rejected with limit message. |
| U5 | Over 300 pages | Rejected after page count is known. |
| U6 | Encrypted PDF | Rejected with unlock-first guidance. |
| U7 | Malformed PDF | Rejected; no output. |
| U8 | Cancelled selection/replace | No stale state; previous result cleared. |

### 3.2 Structure and text

| ID | Case | Expected |
| --- | --- | --- |
| T1 | Single-column body | Paragraphs in reading order; no invented headings. |
| T2 | H1/H2/H3 fixture | Correct levels; body not promoted. |
| T3 | Ambiguous large text | Either paragraph or heading with warning; no silent false claim. |
| T4 | Ordered list | Numbering/order preserved. |
| T5 | Unordered list | Bullets converted to `-`. |
| T6 | Nested list | Up to 4 levels; deeper warned. |
| T7 | Continuation line | Joined to the same list item/paragraph. |
| T8 | Unicode fixture | Accents, Greek, Cyrillic, currency preserved. |
| T9 | Rotated page | Text order/size normalized through viewport. |
| T10 | Empty pages mixed with text | Output includes page marker; warning lists empty pages. |
| T11 | All pages empty | Error/no-text; no empty `.md` download. |
| T12 | Hidden/occluded text | Extracted if in text layer; warning shown. |

### 3.3 Columns and reading order

| ID | Case | Expected |
| --- | --- | --- |
| C1 | Clear two-column fixture | Left column blocks then right column; no row interleaving. |
| C2 | Complex three-column/sidebar | Best-effort order; warning. |
| C3 | Full-width heading above columns | Heading emitted before columns. |
| C4 | No clear gutter | Fallback order; warning. |
| C5 | Page with table + columns | Blocks ordered without duplicating table text. |

### 3.4 Tables

| ID | Case | Expected |
| --- | --- | --- |
| TB1 | Simple ruled table | Markdown table; header + rows; cell text exact. |
| TB2 | Merged cells | Fallback to text or table with warning; no silent cell loss. |
| TB3 | Borderless table | Only emitted if geometry is confident; otherwise text. |
| TB4 | Multi-page table | Warning; no silent merge. |
| TB5 | Pipe/newline in cell | Escaped correctly; valid Markdown. |
| TB6 | Very large table | Row/cell cap; warning/fallback. |
| TB7 | No table | No fake table; paragraphs. |

### 3.5 Links and images

| ID | Case | Expected |
| --- | --- | --- |
| L1 | `https://` link | Preserved as safe Markdown link. |
| L2 | `mailto:` link | Preserved. |
| L3 | `javascript:`/`data:` URL | Stripped or plain text; never emitted as a link. |
| L4 | Internal destination | Plain text + warning; no false anchor. |
| L5 | Link text with parentheses | Escaped; valid Markdown. |
| I1 | Image reference | Reference emitted with page/dimensions where available. |
| I2 | Image operator failure | Warning; conversion continues. |
| I3 | No external image fetch | Preview shows placeholder; network audit 0 external origins. |

### 3.6 Page markers and output

| ID | Case | Expected |
| --- | --- | --- |
| P1 | HTML comments (default) | `<!-- apos:page N -->` for each page. |
| P2 | Visible headings | `## Page N`; source mapping retained. |
| P3 | Markers off | No page markers; summary still reports pages. |
| P4 | Custom page range | Only selected pages converted; markers match source numbers. |
| P5 | Deterministic output | Same input/options produce identical Markdown bytes. |
| P6 | Preview truncation | Preview capped; full download available; badge shown. |
| P7 | Output cap exceeded | Clear error; no silently truncated download. |

### 3.7 UI, errors and accessibility

| ID | Case | Expected |
| --- | --- | --- |
| UI1 | Settings change resets result | No stale preview/download. |
| UI2 | Cancel during conversion | Stops; cancelled state; source unchanged. |
| UI3 | Error panel | Actionable message + code; no document text. |
| UI4 | Keyboard-only | Upload, settings, convert, download reachable. |
| UI5 | Mobile 390 px | No horizontal page overflow; table preview scrolls. |
| UI6 | Dark/light theme | Warning/error/success contrast acceptable. |
| UI7 | Screen reader | Labels, progress `aria-live`, result focus. |
| UI8 | Reduced motion | No unnecessary animation blocking. |

---

## 4. Independent verification

The browser output must be verified with a different engine, not only the same PDF.js code.

### 4.1 Method

1. Record source SHA-256 before conversion.
2. Run conversion in Playwright; download `.md`.
3. Reopen the source with Python `pdfplumber` and `pypdf`.
4. Normalize whitespace and line endings.
5. Compare:
   - Page count and page markers.
   - Text token recall against independent extraction.
   - Heading/paragraph sequence on known fixtures.
   - Table cell text for simple tables.
   - Link URL presence/absence.
   - Image reference count vs PDF.js operator count.
6. Confirm source SHA-256 unchanged.
7. Confirm no external network requests and no console errors.

### 4.2 Tolerances

- Deterministic generated fixtures: exact text after whitespace normalization.
- Complex/real-world fixtures: **≥ 98% token recall** for selectable text, with every missing page/block reported.
- Table cells: exact for simple ruled fixtures; fallback accepted for complex tables if explicitly warned.
- Reading order: exact expected block sequence for single-column and clear two-column fixtures; complex layouts are judged by warning presence, not a false exact claim.
- Unicode: exact code points for fixture text; bidi layout not required to be visually exact.

---

## 5. Acceptance criteria

### 5.1 Functional

| Criterion | Target |
| --- | --- |
| Text extraction | All selectable text on tested fixtures is represented; no silent page loss. |
| Reading order | Correct for single-column and clear two-column fixtures; warning for ambiguous layouts. |
| Headings | Correct H1–H3 on heading fixture; no body text promoted without warning. |
| Lists | Correct marker/order/nesting on list fixture; no false positives on hyphenated text. |
| Tables | Exact simple table; fallback/warning for complex tables; valid Markdown. |
| Links | Safe external links preserved; unsafe schemes removed. |
| Images | Reference count matches tested image fixture; no external fetch. |
| Page mapping | Every page marker matches a source page; custom range correct. |
| Empty/scanned pages | Detected and reported; no OCR claim. |
| Output | UTF-8 `.md`, deterministic, non-empty when text exists. |

### 5.2 Security

| Criterion | Target |
| --- | --- |
| External requests | **0** external origins during conversion/preview. |
| Raw HTML | No unescaped document HTML in output or preview. |
| Unsafe URLs | No `javascript:`, `data:`, `file:`, `vbscript:` links. |
| Sensitive logging | No document text/URLs in console or error details. |
| Limits | File/page/item/char/table caps enforced with clear errors. |
| Malformed/encrypted | Rejected; no output. |
| Cancellation | Stops work; no leaked object URLs. |
| Source integrity | SHA-256 unchanged. |

### 5.3 Performance targets

These are acceptance targets for a reference desktop browser, not measured results:

| Case | Target |
| --- | --- |
| 3-page text PDF | ≤ 2 s end-to-end |
| 20-page text PDF | ≤ 5 s |
| 300-page text PDF | ≤ 30 s |
| 50 MB PDF within page limit | ≤ 60 s or clear timeout |
| UI responsiveness | No main-thread block > 200 ms without a yield |
| Preview | ≤ 120,000 characters; truncation notice |

If a target cannot be met safely, reduce limits or document the limitation; do not fake performance.

### 5.4 Accessibility and responsive

- Keyboard reachability for all controls.
- Visible focus.
- Labels and descriptions for settings.
- `aria-live` progress/status.
- No horizontal overflow at 390 px (except table preview's intentional scroll container).
- Light/dark contrast verified.
- Reduced-motion behavior acceptable.

### 5.5 Regression

All existing suites must remain green:

| Suite | Current baseline |
| --- | ---: |
| Unit tests | 130/130 |
| API tests | 75/75 |
| P1.1–P1.5 Docker E2E | 23/23, 24/24, 64/64, 57/57, 18/18 |
| Phase 3–8 | 138/138, 175/175, 152/152, 121/121, 139/139, 123/123 |
| Live APOS | HTTP 200; unchanged |
| Authoritative backup | PASS — 79 artifacts / 184 checks |

These are current baselines, not P3.2 results.

---

## 6. Browser E2E plan

Script (to be created during implementation):

```text
scripts/verification/p3_2-markdown-check.mjs
```

Scenarios:

1. Route and title.
2. Valid upload and page count.
3. Convert simple PDF; download `.md`.
4. Parse Markdown; check headings/paragraphs/page markers.
5. Convert heading/list fixture; check structure.
6. Convert table fixture; check table or fallback warning.
7. Convert two-column fixture; check column order.
8. Convert Unicode fixture; check exact characters.
9. Convert scanned fixture; check no-text error and OCR guidance.
10. Encrypted/malformed/oversized rejection.
11. Cancel mid-run.
12. Preview truncation and safe HTML/URL behavior.
13. Network audit: 0 external origins.
14. Console audit: no document text.
15. Mobile 390 px and keyboard checks.
16. Source SHA-256 unchanged.

Results file:

```text
docs/verification/p3_2-markdown-results.json
```

Screenshots:

```text
docs/verification/screenshots/p3_2-*.png
```

---

## 7. Planned commands

These commands are for the implementation phase, not this design phase:

```powershell
npm run typecheck
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -q

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:page-ops
npm run test:compress-pdf
npm run test:pdf-forms
npm run test:redact-pdf
npm run test:document-passport

# New in implementation:
npm run test:pdf-to-markdown
```

No command above was run for P3.2 during this preparation phase except the existing baseline checks previously recorded.

---

## 8. Exit criteria

P3.2A may be marked **Available** only when:

- All functional tests pass.
- Independent text/table comparison meets tolerances.
- Security acceptance passes with zero external requests and no unsafe output.
- Accessibility/responsive checks pass.
- Full regression suite passes.
- Test report and security review are updated with real evidence.
- Registry entry is changed only after the evidence exists.
- Known limitations are visible in the UI and docs.

If tables, columns or links cannot meet the criteria, keep the tool **Planned/Conditional** or narrow its claims. Do not weaken assertions to make the build pass.
