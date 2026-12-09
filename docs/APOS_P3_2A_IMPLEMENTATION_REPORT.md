# APOS P3.2A — Implementation Report

**Date:** 25 November 2026  
**Status:** **COMPLETE AND VERIFIED**  
**Scope:** P3.2A browser-local PDF to Markdown only  
**Tool ID:** `pdf-to-markdown`  
**Route:** `/tools/pdf-to-markdown`  
**Studio:** PDF Conversion  
**Registry:** 55 tools — 50 Available, 1 Conditional, 4 Planned  
**Live APOS:** Unchanged

---

## 1. Summary

P3.2A is implemented as a genuine browser-local PDF to Markdown converter. It loads the PDF with the existing PDF.js worker, reconstructs lines, paragraphs, headings, lists, columns, simple tables, safe links, image references and page markers, renders escaped Markdown, and downloads a UTF-8 `.md` file.

No document bytes are uploaded. No backend conversion mode, OCR, AI, binary image export, ZIP packaging or new dependency was added.

The implementation passed:

- 148/148 unit tests (18 new P3.2A tests).
- 75/75 API tests.
- 33/33 P3.2A browser E2E checks on the production Docker image.
- Independent pdfplumber/pypdf verification with 1.0 token recall on tested fixtures.
- P1.1–P1.5 and Phase 3–8 regression suites.
- 3-page / 20-page / 300-page performance targets.

---

## 2. Architecture implemented

```text
PDF upload
  -> extension/MIME/size/%PDF- validation
  -> PDF.js document load
  -> per-page text items + link annotations + image operator references
  -> viewport coordinate normalization
  -> line fragment grouping
  -> table detection from item geometry
  -> column detection and reading-order reconstruction
  -> paragraph, H1–H3 heading and list reconstruction
  -> safe Markdown rendering
  -> output validation
  -> Markdown preview
  -> .md download
```

### 2.1 Validation and limits

- PDF extension, MIME, signature and non-empty validation.
- 50 MB maximum.
- 300 pages maximum.
- 200,000 text-item and 8,000,000-character extraction caps.
- 5 MB / 2,000,000-character output caps.
- 5,000 table-row / 50,000 table-cell caps.
- 150 image-reference cap.
- Encrypted, malformed and image-only PDFs fail safely with clear errors.
- Cancellation aborts PDF.js work and reports the cancelled state.

### 2.2 Reading order

- Text items are normalized through the PDF page viewport, including rotated pages.
- Lines are grouped by baseline and split at large horizontal gaps.
- A clear single-gutter two-column layout is read column by column.
- Headings above and notes below the column region remain in normal flow.
- Three-or-more-column-like layouts produce an ambiguity warning instead of false confidence.
- Rotated pages produce a normalization warning.
- No perfect reading-order claim is made.

### 2.3 Headings and paragraphs

- Heading sizes are clustered relative to the document body size.
- Largest heading cluster maps to H1, then H2, then H3.
- Page numbers and repeated edge text are rejected as headings.
- Paragraphs merge lines by vertical gap, indentation and column.
- Uncertain large text remains a paragraph.

### 2.4 Lists

- Unordered markers: `-`, `*`, `+`, bullets and common symbols.
- Ordered markers: numeric, lettered and roman-style.
- Nested depth is derived from indentation relative to the current list base.
- Continuation lines are joined to the current item.
- Ordered numbers are preserved.
- Negative numbers are not treated as bullets.

### 2.5 Tables

- Geometry-only detection: consistent rows, stable column count, non-empty header.
- Two-column text pages are rejected as tables.
- Long text-only layouts are rejected unless a numeric-like cell supports the table.
- Cell text is preserved and Markdown pipes are escaped.
- Complex, merged, borderless or multi-page tables fall back to text with warnings.
- No advanced table engine was added.

### 2.6 Links and images

- PDF.js `Link` annotations are mapped to overlapping lines.
- Only `http:`, `https:` and `mailto:` are preserved.
- `javascript:`, `data:`, `file:` and `vbscript:` are never generated as links.
- Image presence is reported through `getOperatorList` as page-level references with dimensions when available.
- Image binaries are not exported.
- No external image request is made.

### 2.7 Markdown safety

- HTML characters in document text are escaped.
- Markdown structural characters are escaped in plain text.
- Table cells escape pipes and newlines.
- Output is UTF-8 with LF endings and deterministic for the same input/settings.
- `validateMarkdownOutput` rejects raw script/iframe/object/embed markup and unescaped unsafe link syntax.
- Preview uses the existing `MarkdownPreview` with `skipHtml` and safe URL transformation.

---

## 3. UI implemented

- Route and tool title: **PDF to Markdown**.
- Browser-local badge and privacy disclosure.
- Drag/drop and file picker with PDF validation.
- File card with name, size, page count and PDF version.
- Page range input, heading detection, page-marker mode, simple-table detection, safe-link preservation, image references and header/footer flagging.
- Genuine per-page progress; no fabricated percentage.
- Cancel and reset/replace actions.
- Safe Markdown preview with truncation notice.
- Download `.md` via `ConversionDownload`.
- Conversion summary and warnings.
- Source page map showing blocks, characters, tables, images, columns and empty pages.
- Required hidden-text/secure-redaction warning.
- Responsive layout, labelled controls, keyboard focus and mobile support.

No OCR, AI, backend conversion, image export or ZIP controls were added.

---

## 4. Files created

### Core

- `apps/apos-web/src/core/markdown/pdf-coordinates.ts`
- `apps/apos-web/src/core/markdown/pdf-markdown-types.ts`
- `apps/apos-web/src/core/markdown/pdf-text-model.ts`
- `apps/apos-web/src/core/markdown/pdf-structure.ts`
- `apps/apos-web/src/core/markdown/pdf-markdown.ts`
- `apps/apos-web/src/core/markdown/pdf-markdown.test.ts`

### UI

- `apps/apos-web/src/features/conversion/PdfToMarkdownTool.tsx`

### Verification

- `scripts/verification/p3_2-markdown-check.mjs`
- `scripts/verification/p3_2-independent-verify.py`

### Documentation

- `docs/APOS_P3_2A_IMPLEMENTATION_REPORT.md`
- `docs/APOS_P3_2A_TEST_REPORT.md`
- `docs/APOS_P3_2A_SECURITY_REVIEW.md`
- `docs/APOS_P3_2A_LIMITATIONS.md`

### Fixtures (local, `.apos` ignored)

- `p3_2-lists.pdf`
- `p3_2-links.pdf`
- `p3_2-injection.pdf`
- `p3_2-empty-page.pdf`
- `p3_2-header-footer.pdf`
- `p3_2-columns-complex.pdf`

---

## 5. Files modified

- `apps/apos-web/src/features/conversion/ids.ts` — registered the route ID.
- `apps/apos-web/src/features/conversion/ConversionWorkspace.tsx` — lazy workspace case.
- `apps/apos-web/src/lib/tools.ts` — registered `pdf-to-markdown` as Available/verified.
- `apps/apos-web/src/core/conversion/conversion-limits.ts` — P3.2A limits.
- `package.json` — `test:pdf-to-markdown` script.
- `README.md` — tool counts, status and route listing.
- `docs/APOS_MASTER_COMPLETION_ROADMAP.md` — P3.2A completion/counts.
- `docs/APOS_MASTER_TASK_REGISTER.md` — P3.2A completion.
- `docs/APOS_P3_2_*.md` — design documents marked implemented/verified.
- `docs/verification/p3_2-markdown-results.json` — actual E2E report.
- `docs/verification/screenshots/p3_2-*.png` — actual screenshots.

No backend/API code was changed for P3.2A.

---

## 6. Registry and navigation

| Item | Before | After |
| --- | ---: | ---: |
| Registered tools | 54 | **55** |
| Available | 49 | **50** |
| Conditional | 1 | **1** |
| Planned | 4 | **4** |
| Studios | 15 | **15** |

`pdf-to-markdown` is registered as `available` with `testStatus: "verified"` only after the tests recorded in `APOS_P3_2A_TEST_REPORT.md`.

No unrelated tool status changed.

---

## 7. Verification summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests | **148/148** |
| P3.2A unit tests | **18/18** |
| API tests | **75/75** |
| P3.2A Docker E2E | **33/33** |
| P1.1 page operations | **23/23** |
| P1.2 Compress PDF | **24/24** |
| P1.3 PDF Forms | **64/64** |
| P1.4 Secure Redact PDF | **57/57** |
| P1.5 Document Passport | **18/18** |
| Phase 3 | **138/138** |
| Phase 4 | **175/175** |
| Phase 5 | **152/152** |
| Phase 6 | **121/121** |
| Phase 7 | **139/139** |
| Phase 8 | **123/123** final run |
| Live APOS | **HTTP 200, unchanged** |
| Authoritative backup | **PASS — 79 artifacts / 184 checks** |

---

## 8. Performance

Measured on the production Docker image (`http://127.0.0.1:8080`) with Playwright Chromium/Edge:

| Fixture | Pages | Measured | Target |
| --- | ---: | ---: | ---: |
| `phase4-report.pdf` | 3 | **388 ms** | ≤ 2,000 ms |
| `phase5-long.pdf` | 20 | **402 ms** | ≤ 5,000 ms |
| `phase9-json-300.pdf` | 300 | **1,283 ms** | ≤ 30,000 ms |

The 300-page result includes PDF.js text extraction, image operator inspection, structure reconstruction, Markdown rendering and preview setup. It is not a general benchmark for every device or PDF.

---

## 9. Preserved boundaries

- Existing live APOS unchanged.
- No public deployment.
- No DNS, Cloudflare, TLS or hosting change.
- No Git initialization or remote.
- No root license, notices or SBOM publication.
- No acquired-repository modification.
- No external AI/provider/model/key.
- No new dependency.
- No backend conversion mode.
- No image binary export or ZIP.
- No unrelated tool or application functionality intentionally changed.

---

## 10. Preflight backup

```text
backups/2026-11-25_p3_2a-preflight/source-preflight.tar.gz
SHA-256: 4abcaa793b72196c5ccf3564eacd431eb24e092ea87a0fd9ae075ca97428b559
Bytes: 4,813,145
```

Documentation-only pre-update backup:

```text
backups/2026-11-25_p3_2a-docs-preflight/docs.tar.gz
SHA-256: a73e433dab94f785d9aaf0e33c0b2cec9bf4ed1449e853cf5d86bdad93c68012
```

---

## 11. Limitations

See `docs/APOS_P3_2A_LIMITATIONS.md`. The main limitations are:

- No OCR.
- No binary image export.
- No internal-link destinations.
- No forms/comments/attachments.
- No math/LaTeX or reliable code-block detection.
- Complex columns and tables are heuristic and may fall back.
- Hidden/occluded text can be extracted; visual overlays are not secure redaction.
- 50 MB / 300 pages maximum.

---

## 12. Completion statement

**P3.2A is COMPLETE AND VERIFIED** within the approved scope. The tool performs real browser-local PDF to Markdown conversion and is registered as Available only after unit, E2E, independent, security, performance and regression evidence passed.
