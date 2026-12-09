# APOS P3.2 — PDF to Markdown Technical Design

**Date:** 25 November 2026  
**Status:** Implemented and verified as P3.2A. See `docs/APOS_P3_2A_IMPLEMENTATION_REPORT.md`.  
**Proposed tool ID:** `pdf-to-markdown`  
**Proposed route:** `/tools/pdf-to-markdown`  
**Proposed studio:** PDF Conversion (`pdf-conversion`)  
**Default mode:** Browser-local  
**Implementation authorization:** Not granted. See `docs/APOS_P3_2_IMPLEMENTATION_PLAN.md`.

> This design does not claim OCR, native layout reconstruction, perfect table extraction, equation conversion, or code-block detection. Those are explicitly scoped or marked unsupported below.

---

## 1. Objective

Convert a selectable-text PDF into clean, structured Markdown while preserving document meaning and reading order as accurately as the available browser-local tools allow.

The tool must:

- Extract paragraphs and headings.
- Preserve heading hierarchy where confidently detected.
- Detect and preserve ordered and unordered lists.
- Convert simple tables into Markdown tables where practical; otherwise preserve table text with a warning.
- Preserve external hyperlinks with safe URL handling.
- Preserve page boundaries and optional page numbering.
- Emit image references; optional binary image export is deferred.
- Preserve reading order with conservative multi-column handling.
- Support multi-page PDFs within bounded limits.
- Provide a safe Markdown preview.
- Download a UTF-8 `.md` file.
- Report conversion quality and limitations honestly.

### Non-goals for P3.2A

- OCR of scanned PDFs.
- Reconstructing exact visual layout.
- Converting mathematical equations to LaTeX/MathML.
- Editing the source PDF.
- Extracting attachments, form values, comments or hidden layers.
- Reproducing fonts, colors or absolute positioning in Markdown.
- Claiming that black rectangles in a PDF are secure redaction.
- External AI or cloud conversion.

---

## 2. Current architecture findings

| Area | Existing implementation | Implication for P3.2 |
| --- | --- | --- |
| Browser PDF parsing | PDF.js 6.5.438 through `core/pdf/pdfjs.ts` | Reuse the existing worker, document loader and error handling. |
| Existing text export | `core/document/extract-text.ts` + `ExtractTextTool.tsx` | Reuse file validation, progress, download and warning patterns; do not replace the simple Extract Text tool. |
| Text item richness | PDF.js exposes `str`, `transform`, `width`, `height`, `fontName`, `dir`, `hasEOL` and a `styles` map | Enough for line grouping, size-based headings, lists, tables and page mapping; **not** enough for reliable bold detection or semantic tags. |
| Links | `page.getAnnotations({ intent: "display" })` exposes `Link` annotations with `url`/`rect` | External links can be mapped to text rectangles; internal destinations need special handling and are deferred. |
| Images | `page.getOperatorList()` exposes `paintImageXObject`; `page.objs.get(id, callback)` returned raw RGB data in a local probe | Image references are feasible; safe binary export needs format/mask/placement work and is deferred. |
| Existing Markdown preview | `features/conversion/MarkdownPreview.tsx` with `react-markdown`, `remark-gfm`, `skipHtml` and URL transform | Reuse for safe preview. |
| Existing conversion UI | `ToolShell`, `ConversionDropzone`, `ToolStep`, progress, warnings, summary and download components | Reuse; keep the new tool visually consistent. |
| Existing backend layout extraction | `apps/apos-api/app/conversion/pdf_common.py` with pdfplumber/pypdf for paragraphs, headings, tables and images | Strong fallback for a future enhanced-layout mode, but not the default because it requires a local-service upload and a second renderer. |
| Limits | `CONVERSION_LIMITS` 50 MB / 300 pages; `PROCESSING_LIMITS` 100 MB browser PDF operations | Use the stricter conversion limits for P3.2A to keep memory bounded. |
| Registry at design | 54 tools / 49 Available / 1 Conditional / 4 Planned; no `pdf-to-markdown` entry | P3.2A now registers `pdf-to-markdown` as Available. |

### Conflict review

- **Extract Text** remains the simple raw-text/TXT tool. P3.2 is a structured Markdown converter and does not replace it.
- **PDF to Word/Excel/PowerPoint** use the local service and reconstruct editable Office documents. P3.2A is browser-local and outputs Markdown only.
- **PDF to Images** renders pages; P3.2 does not rasterize pages in its default mode.
- **OCR PDF** remains the required path for scanned documents; P3.2 must not imply OCR.
- **Secure Redact PDF** is the required path for removing sensitive content; P3.2 must warn that extracting text from a visually redacted PDF can expose an underlying text layer.

---

## 3. Recommended architecture

### 3.1 Recommendation

**Browser-local PDF.js structured extraction for P3.2A**, with a documented but separately authorized **optional local-service enhanced-layout mode (P3.2B)** for higher-fidelity tables and binary image export.

P3.2A is the recommended first implementation:

```text
PDF file
  -> browser validation (extension, MIME, size, %PDF- signature)
  -> PDF.js document load (bundled same-origin worker)
  -> per-page text items + link annotations
  -> coordinate normalization
  -> line and block reconstruction
  -> conservative column/heading/list/table detection
  -> safe Markdown renderer
  -> Markdown validation and coverage report
  -> preview + .md download
```

No document bytes leave the browser. No server job, temp file, token or external request is needed.

### 3.2 Why this architecture

| Criterion | Browser-local PDF.js | Backend pdfplumber | Hybrid |
| --- | --- | --- | --- |
| Privacy | **Best** — no upload | Local-only upload, but still a service hop | Browser default with optional local service |
| Reading order | Good for single-column; partial for columns | Good line/paragraph heuristics; still heuristic | Best, but two implementations |
| Headings | Size/position heuristics | Size/font/bold heuristics | Best |
| Tables | Conservative geometry only | **Best available** (pdfplumber tables) | Best |
| Images | References feasible; export complex | Raw image extraction already exists | Best |
| Multi-column | Partial; clear gutter only | Partial; line clustering | Partial–good |
| Performance | Fast text extraction; no upload | Upload + parse + job lifecycle | More complex |
| Maintenance | One engine, existing worker | Second engine + job lifecycle + tests | Two engines, highest maintenance |
| Licensing | Existing Apache-2.0 PDF.js | Existing MIT/BSD/HPND stack | Existing stack |
| New dependency | None | None | None |

**Decision:** Start browser-local. It is the strongest privacy default, reuses the existing PDF.js worker and UI patterns, and is sufficient for a useful v1 that is honest about table/column limits. The backend already has better table/image extraction, but adding it now would require a second conversion path, local-service disclosure, upload/job lifecycle and duplicate test matrices. That is deferred to a separately approved P3.2B.

### 3.3 Optional P3.2B (not authorized)

A later enhanced mode could:

- Send the PDF only to the existing APOS service on `127.0.0.1`.
- Reuse `pdf_common.iterate_structures` for table/image extraction.
- Use the same Markdown renderer.
- Add explicit local-service disclosure, single-use token, TTL and cleanup.
- Require separate owner approval, security review and E2E evidence.

It must not be presented as part of P3.2A.

---

## 4. Conversion pipeline

### 4.1 Stage 1 — File validation

Reuse existing patterns:

- Require `.pdf` extension and PDF MIME type (browser type is advisory).
- Read the first bytes and require `%PDF-` within the header.
- Reject empty files.
- Enforce 50 MB and 300 pages for P3.2A.
- Reject encrypted PDFs with an unlock-first message.
- Reject files PDF.js cannot open as malformed.
- Do not trust the filename for output paths; use `sanitizeBaseName`.

### 4.2 Stage 2 — Document load

- Use `getDocument` from `core/pdf/pdfjs.ts`.
- Keep the PDF.js worker same-origin and bundled.
- Do not call `getJSActions`, attachment APIs or embedded-file APIs.
- Process pages sequentially; yield to the event loop between pages so the UI remains responsive.
- Abort checks before and after each page; destroy the loading task in `finally`.

### 4.3 Stage 3 — Text item extraction

For each page:

1. `page.getTextContent()`.
2. Keep `TextItem` objects with non-empty `str`.
3. Read `transform`, `width`, `height`, `fontName`, `dir`, `hasEOL`.
4. Normalize coordinates through the page viewport so rotated pages use displayed coordinates.
5. Read `page.getAnnotations({ intent: "display" })` and keep only `Link` annotations with safe external URLs.
6. Do not render the page in P3.2A; text extraction should not allocate full-page canvases.

### 4.4 Stage 4 — Line reconstruction

- Group items by baseline `y` within a tolerance derived from font height (for example `max(2, height * 0.25)`).
- Sort each line by `x`.
- Join adjacent items with a space only when the horizontal gap exceeds a small threshold; preserve word boundaries.
- Drop empty items and control characters.
- Detect line direction (`ltr`, `rtl`, `ttb`); RTL runs are preserved but bidi layout is partial.

### 4.5 Stage 5 — Column analysis

**Problem found in feasibility:** `phase4-report.pdf` page 2 is a clear two-column page, but PDF.js emits left and right column lines at the same `y`; naive `y`/`x` concatenation interleaves the columns.

P3.2A uses a conservative column detector:

1. Build line x-intervals for body lines.
2. Detect a vertical gutter by finding a page-wide x range with no body-line coverage across a run of lines.
3. If exactly one strong gutter is found, split lines into left/right columns.
4. Read the left column blocks first, then the right column, preserving headings that span the gutter.
5. If no clear gutter or more than one ambiguous gutter is found, fall back to top-to-bottom, left-to-right order and emit a warning.

This supports clear single-gutter two-column layouts. It does **not** claim support for three-column magazines, overlapping text boxes, sidebars, or complex desktop-publishing layouts.

### 4.6 Stage 6 — Block reconstruction

- Merge consecutive lines into paragraphs using line spacing, indentation and font-size continuity.
- Start a new block on a large vertical gap, indentation break, heading, list item, table or page boundary.
- Preserve explicit page boundaries.
- Detect repeated page headers/footers by normalized text at the top/bottom of multiple pages; default is **preserve with a warning**, not silent removal.
- Keep a `page` and `order` field on every block for source references.

### 4.7 Stage 7 — Heading detection

- Compute body font size as the character-weighted median of body text heights.
- Candidate heading if:
  - line length ≤ 120 characters;
  - font size ratio ≥ 1.14, 1.32 or 1.55 for H3/H2/H1;
  - line is short and isolated by vertical spacing.
- Map only H1–H3. Lower-priority emphasis remains a paragraph or bold text; do not invent H4–H6.
- `fontName` from PDF.js is an internal ID and not reliable for bold detection. Bold is **not** claimed unless a future implementation gets trustworthy font metadata.
- If heading detection is uncertain, keep the line as a paragraph and add a low-confidence warning rather than producing a false heading.

### 4.8 Stage 8 — List detection

- Bullet patterns: `•`, `●`, `◦`, `▪`, `▫`, `‣`, `·`, `-`, `*`, `+` followed by whitespace.
- Ordered patterns: `1.`, `1)`, `a)`, `A.`, `i.`, `I.` followed by whitespace.
- Indentation relative to the current block determines nesting depth; cap at 4 levels.
- Join continuation lines into the list item until the next list marker or block break.
- Do not convert a hyphenated word or a negative number into a list item.
- Preserve explicit ordered-list numbers; use `1.`-style Markdown numbering.

### 4.9 Stage 9 — Table detection

P3.2A uses **geometry-only, conservative** detection:

1. Group text into rows by `y`.
2. Within each row, split cells at stable x-gaps.
3. Candidate table requires at least 3 rows, at least 2 columns, and a consistent column count/boundary across rows.
4. Require a plausible header row; if no header is confident, do not emit a Markdown table. Preserve the text as paragraphs and warn.
5. Escape pipes and newlines in cells.
6. Cap table rows/cells and warn on truncation.
7. Do not merge tables across pages in P3.2A; detect a likely continuation and warn.

Ruled-line detection through PDF.js operator lists is not part of P3.2A. Complex, merged-cell, borderless or multi-page tables are **partial/unsupported** and must fall back to readable text, not a broken table.

### 4.10 Stage 10 — Link handling

- Use PDF.js `getAnnotations` and map `Link` rectangles to overlapping line/text ranges.
- Preserve only `http:`, `https:` and `mailto:` URLs.
- Reject `javascript:`, `data:`, `file:`, `vbscript:` and unknown schemes.
- Escape link text and URL parentheses/spaces.
- Internal document destinations are not converted to anchors in P3.2A; keep the text and warn that the internal link was not preserved.
- Links open only on user action in the preview; no automatic fetch.

### 4.11 Stage 11 — Image references

- P3.2A defaults to **image references only**.
- Use `page.getOperatorList()` to count image paint operations and `page.objs.get` to read dimensions when available.
- Emit a reference such as:

```markdown
> [Image: page 1, 800 × 600 px, not exported]
```

- Do not fetch or render external images.
- Binary image export, masks, inline images and exact placement are deferred to P3.2B. If image extraction fails, emit a warning and continue; do not fail the whole conversion for an optional image.

### 4.12 Stage 12 — Markdown rendering

Output rules:

- UTF-8, LF line endings, one trailing newline.
- Preserve text characters; normalize only line endings and unsafe control characters.
- Escape Markdown-significant characters in paragraph/link/table text where they are not intentional structure.
- Escape raw HTML (`<`, `>`) so a downloaded Markdown file cannot inject HTML into permissive renderers.
- Escape table pipes and convert cell newlines to spaces or `<br>`.
- Use `-` for unordered lists and explicit numbers for ordered lists.
- Use page markers as HTML comments by default:

```markdown
<!-- apos:page 1 -->
```

- Optional visible page headings use `## Page N` only when the user selects that mode.
- Do not synthesize a document title. Use detected source headings; if none exist, start with the first paragraph.
- Do not add YAML front matter in P3.2A.
- Cap output characters and warn if truncated. A truncated download must be labelled as truncated; prefer failing over silently truncating the whole document.

### 4.13 Stage 13 — Output validation

Before offering the download:

- Markdown is valid UTF-8.
- Output is non-empty when at least one page has text.
- Every rendered page marker maps to a real page.
- No raw HTML tags from document text remain unescaped.
- No unsafe links remain.
- Table rows have consistent column counts; otherwise fall back to text.
- Source file SHA-256 is unchanged.
- The same input and options produce the same Markdown (no timestamps, random IDs or environment-dependent values).

---

## 5. Proposed data model

These contracts are implemented in the files listed in `docs/APOS_P3_2A_IMPLEMENTATION_REPORT.md`.

```ts
type PdfMarkdownBlockKind =
  | "heading"
  | "paragraph"
  | "list"
  | "table"
  | "image-reference"
  | "page-break";

interface PdfTextItem {
  page: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  direction: "ltr" | "rtl" | "ttb" | "unknown";
  hasEOL: boolean;
}

interface PdfLine {
  page: number;
  y: number;
  x0: number;
  x1: number;
  text: string;
  items: PdfTextItem[];
  fontSize: number;
}

interface PdfMarkdownBlock {
  kind: PdfMarkdownBlockKind;
  page: number;
  order: number;
  text?: string;
  level?: 1 | 2 | 3;
  list?: { ordered: boolean; depth: number; marker?: string };
  table?: { rows: string[][]; header: boolean; confidence: "high" | "medium" };
  image?: { index: number; width?: number; height?: number };
  confidence: "high" | "medium" | "low";
}
```

The renderer consumes blocks, not raw text strings, so page references, warnings and preview truncation remain consistent.

---

## 6. Output contract

### 6.1 Example

```markdown
<!-- apos:page 1 -->

# APOS Quarterly Report

Prepared for conversion testing · 22 November 2026

## Summary

APOS converts documents locally.

<!-- apos:page 2 -->

## Two-column notes

Local processing keeps documents inside the browser.

<!-- apos:page 3 -->

Landscape appendix text.
```

### 6.2 Page-number options

| Option | Output | Use |
| --- | --- | --- |
| **HTML comments (default)** | `<!-- apos:page N -->` | Invisible in most renderers; preserves source mapping. |
| Visible headings | `## Page N` | Human navigation; adds headings not present in the source. |
| Off | No page markers | Cleanest prose; page mapping is lost. |

### 6.3 Summary metadata

The UI shows, not necessarily in the file:

- Pages processed / total.
- Pages with no extractable text.
- Characters, words, headings, paragraphs, lists, tables and links.
- Image references.
- Detected columns and confidence.
- Warnings and fallback counts.
- Output bytes and preview truncation.

---

## 7. UI/UX specification

### 7.1 Page and layout

- Route: `/tools/pdf-to-markdown`.
- `ToolShell` title: **PDF to Markdown**.
- Mode badge: **Browser-local**.
- Status: **Planned** until implementation and verification; never show Available in design/preparation.
- Limits: 50 MB, 300 pages; UTF-8 Markdown output.
- Desktop: main column + 280 px aside; preview below settings.
- Tablet/mobile: single column; settings stack; preview scrolls horizontally for wide tables.

### 7.2 Step 1 — Upload

- `ConversionDropzone` with `.pdf,application/pdf`.
- Copy: "Drop a PDF to convert to structured Markdown" / "PDF only · browser-local".
- On selection: validate extension, MIME, signature, size and page count; show file card with name, size and page count.
- Replace/reset action.
- Errors: invalid signature, empty, too large, page limit, encrypted, malformed.
- No upload progress; parsing progress begins only after the user starts conversion.

### 7.3 Step 2 — Settings

| Setting | Default | Options | Notes |
| --- | --- | --- | --- |
| Page range | All pages | All / Custom `1-5,8` | Validate against page count. |
| Heading detection | Automatic | Automatic / Off | Auto uses size/position heuristics. |
| Page markers | HTML comments | HTML comments / Visible headings / Off | Comments preserve source mapping without visual noise. |
| Tables | Detect simple tables | Detect simple tables / Preserve as text | Complex tables fall back with a warning. |
| Links | Preserve safe links | On / Off | Only `http`, `https`, `mailto`. |
| Images | Reference only | Reference only / Ignore | Binary export is not part of P3.2A. |
| Headers/footers | Preserve | Preserve / Detect only | Removal is deferred; no silent deletion. |

- Include a `ConversionNote`: "Markdown is a flow format. Headings, columns and tables are reconstructed heuristically; exact layout is not preserved."
- Include a privacy disclosure: browser-local, no upload, no AI.

### 7.4 Step 3 — Convert

- Primary button: **Convert to Markdown**.
- While running: `ConversionProgressPanel` with actual page progress, phase and cancel.
- Cancel aborts the PDF.js loading task and stops further page work.
- No fake percentage; progress is pages processed / pages selected.
- Disable settings and upload while running.

### 7.5 Result state

1. `ConversionDownload` card with `.md` file name, size and "Download Markdown".
2. `ConversionSummary` with pages, characters, words, headings, paragraphs, lists, tables, links, images, empty pages.
3. `ConversionWarnings` with explicit limitations.
4. Preview card using `MarkdownPreview`:
   - Cap at `CONVERSION_LIMITS.markdownPreviewCharacters` (120,000) with a visible truncation notice.
   - Raw HTML is skipped; images are placeholders; links are transformed to safe schemes.
   - Provide a character count and "Preview truncated" badge.
5. Page map card: page number, block count, empty/no-text status, column confidence.
6. Reset button.

### 7.6 Error and empty states

| State | Behavior |
| --- | --- |
| Invalid file type/signature | Inline error; no processing. |
| Encrypted PDF | "Unlock the PDF first"; no processing. |
| Over limits | Show exact limit; no partial output. |
| Malformed PDF | Fail closed; no output. |
| No text on any page | Error: "No selectable text found. Use OCR PDF." Do not offer an empty `.md`. |
| Some pages empty | Generate output; warn with page numbers. |
| No tables detected | Normal paragraphs; no fake table. |
| Table fallback | Preserve text; warning identifies page. |
| Cancelled | Cancelled state; source unchanged; reset available. |
| Preview truncated | Download remains full; preview badge explains truncation. |

### 7.7 Accessibility

- Labels for all controls; `aria-live` for progress and result changes.
- Keyboard-operable dropzone, settings, preview scroll and download.
- Focus moves to the result heading after completion.
- Color is not the only warning indicator.
- Dark/light theme and mobile layouts use the existing design system.

---

## 8. Integration plan (implemented for P3.2A)

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/markdown/pdf-markdown-types.ts` | Types for text items, lines, blocks, tables and warnings. |
| `apps/apos-web/src/core/markdown/pdf-text-model.ts` | PDF.js text item extraction, viewport normalization and line grouping. |
| `apps/apos-web/src/core/markdown/pdf-structure.ts` | Column, paragraph, heading, list and table detection. |
| `apps/apos-web/src/core/markdown/pdf-markdown.ts` | Safe Markdown rendering, escaping, page markers and output validation. |
| `apps/apos-web/src/core/markdown/pdf-markdown.test.ts` | Unit tests for grouping, headings, lists, tables, escaping and determinism. |
| `apps/apos-web/src/features/conversion/PdfToMarkdownTool.tsx` | Workspace UI. |
| `apps/apos-web/src/features/conversion/ids.ts` | Add `pdf-to-markdown` only during implementation. |
| `apps/apos-web/src/features/conversion/ConversionWorkspace.tsx` | Lazy route only during implementation. |
| `apps/apos-web/src/lib/tools.ts` | Register only during implementation; start as Planned. |
| `apps/apos-web/src/core/conversion/conversion-limits.ts` | Add P3.2 limits only during implementation. |
| `scripts/verification/p3_2-*.mjs` | Browser E2E and independent verification. |
| `docs/APOS_P3_2_TEST_REPORT.md` etc. | Created only after implementation evidence exists. |

No file in this table is created or modified by the design-preparation phase.

---

## 9. Supported, partial and unsupported scenarios

| Scenario | P3.2A status | Behavior |
| --- | --- | --- |
| Simple selectable text | **Supported** | Paragraphs and page markers. |
| Headings by size | **Supported (heuristic)** | H1–H3; uncertain lines stay paragraphs. |
| Ordered/unordered lists | **Supported (heuristic)** | Up to 4 levels; markers preserved. |
| Simple ruled/geometry tables | **Partial** | Markdown table only when consistent; otherwise text + warning. |
| Multi-page tables | **Partial/unsupported** | Warn; no silent merge. |
| Multi-column (one clear gutter) | **Partial** | Column order when confident; warning otherwise. |
| Complex multi-column/sidebars | **Unsupported** | Best-effort order with warning. |
| Scanned/image-only | **Unsupported without OCR** | No text; direct to OCR PDF. |
| Encrypted | **Unsupported** | Reject; unlock first. |
| Hyperlinks | **Partial** | External safe links; internal destinations deferred. |
| Images | **Partial** | References only; binary export deferred. |
| Headers/footers | **Partial** | Preserved; detection warning; removal deferred. |
| Mathematical equations | **Unsupported** | Plain text symbols only; no LaTeX. |
| Code blocks | **Partial/unsupported** | Preserve text; no reliable monospace detection. |
| Footnotes/references | **Partial** | Text preserved in reading order; no link graph. |
| Rotated pages | **Supported (normalized)** | Use viewport coordinates; test fixture required. |
| Malformed PDF | **Unsupported** | Fail closed. |
| Very large PDFs | **Bounded** | 50 MB / 300 pages; clear rejection beyond. |
| Mixed languages | **Partial** | Unicode preserved; RTL/bidi layout not guaranteed. |
| Visually redacted PDF | **Warning required** | Text layer may remain; use Secure Redact PDF. |

---

## 10. Known design limitations

- No OCR.
- No native PDF layout tree or tagged-structure guarantee.
- Bold detection is not reliable from PDF.js text items.
- Table detection is conservative and may fall back to text.
- Multi-column support is limited to clear gutters.
- Image export is not part of P3.2A.
- Internal links, attachments, annotations, forms and comments are not preserved.
- Markdown cannot represent absolute positioning, columns, headers/footers or page boxes exactly.
- The output is a new Markdown file; the source PDF is never modified.
- No claim of pixel-perfect or lossless conversion.

---

## 11. Stop point

This document defines the design only. Implementation requires explicit owner authorization of P3.2A. Until then:

- Do not add the tool to the registry.
- Do not add a route or UI.
- Do not add dependencies.
- Do not mark the tool Available.
- Do not begin P3.2B (local-service enhanced mode).
