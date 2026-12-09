# APOS P3.2 — Technical Feasibility

**Date:** 25 November 2026  
**Status:** Feasibility confirmed by the implemented P3.2A tool. See `docs/APOS_P3_2A_TEST_REPORT.md`.  
**Related:** `docs/APOS_P3_2_PDF_TO_MARKDOWN_DESIGN.md`, `docs/APOS_P3_FEATURE_GAP_AUDIT.md`, `docs/APOS_P3_PDF_ENGINE_ROADMAP.md`

---

## 1. Purpose

Determine whether APOS can deliver a production-quality, browser-local PDF to Markdown converter using the existing stack, what it can honestly support, and what must remain partial or unsupported.

This assessment is based on:

- Inspection of the current frontend, PDF.js, conversion, worker and backend extraction code.
- Review of existing fixtures and dependencies.
- Local, non-destructive feasibility probes against existing fixtures.
- The P3.1 gap audit and P3 roadmap.

It is **not** a test report for an implemented feature. No conversion tool exists yet.

---

## 2. Repository findings

### 2.1 Existing browser path

`apps/apos-web/src/core/document/extract-text.ts` already:

- Loads a PDF with the shared PDF.js worker.
- Rejects encrypted PDFs with a clear message.
- Enforces 50 MB / 300 pages.
- Extracts `TextItem.str` page by page.
- Adds spaces/newlines based on `hasEOL`.
- Emits TXT or a Markdown file with page headings.
- Warns that multi-column order and vector outlines may differ.

It does **not** build a layout model, headings, lists, tables, links or image references. That is the gap P3.2 fills.

### 2.2 Existing Markdown path

`apps/apos-web/src/features/conversion/MarkdownPreview.tsx` already provides:

- `react-markdown` + `remark-gfm`.
- `skipHtml` so raw HTML is not rendered.
- URL transform allowing only `http:`, `https:`, `mailto:` and `#`.
- Image placeholders instead of external image loads.
- Table, list, heading and code styling.

This is directly reusable for the P3.2 preview.

### 2.3 Existing backend path

`apps/apos-api/app/conversion/pdf_common.py` already provides:

- `pdfplumber` text/table extraction.
- `pypdf` page structure and images.
- Font size, font name, bold detection and heading heuristics.
- Table detection and row extraction.
- Embedded image extraction with limits.
- Paragraph grouping and line clustering.
- 50 MB / 300 page validation and conversion jobs.

This is a strong fallback for a future local-service enhanced mode, but it requires uploading the PDF to the local API and a job/token lifecycle.

### 2.4 Existing UI and lifecycle

Reusable components:

- `ToolShell`, `ToolStep`
- `ConversionDropzone`
- `ConversionProgressPanel`
- `ConversionWarnings`, `ConversionSummary`, `ConversionErrorPanel`
- `ConversionDownload`
- `MarkdownPreview`
- `downloadBytes` / `sanitizeBaseName`
- `CONVERSION_LIMITS`

No new UI framework or state library is needed.

---

## 3. Architecture comparison

| Criterion | Browser-local PDF.js | Backend pdfplumber | Hybrid | Layout-aware engine |
| --- | --- | --- | --- | --- |
| Reading order | Moderate; needs column logic | Moderate; line clustering | Good | Potentially best |
| Heading detection | Size/position only | Size + font name + bold | Good | Best |
| Table extraction | Conservative geometry | **Strong existing** | Strong | Strongest |
| Image handling | References feasible; export complex | Existing raw image extraction | Strong | Strong |
| Multi-column | Partial, clear gutter | Partial | Partial–good | Better |
| Scanned PDFs | No text; detect and warn | No text; detect and warn | Same | Requires OCR |
| Performance | Fast text extraction; no upload | Upload + parse + job | More moving parts | Heavy |
| Privacy | **Best** | Local-only upload | Browser default with optional local service | Depends |
| Memory | Text items only; bounded | Server process memory | Both | High |
| Maintenance | One engine | Second engine + jobs | Two engines | Highest |
| Licensing | Existing Apache-2.0 | Existing MIT/BSD/HPND | Existing | Risk of AGPL/commercial |
| New dependencies | None | None | None | Likely new |

### Assessment

- **Browser-local** is the best privacy and maintenance fit for P3.2A. It can deliver paragraphs, headings, lists, links, page markers, simple tables and image references with honest warnings.
- **Backend-only** would provide better tables/images sooner, but adds a local-service upload, job lifecycle and disclosure to a text-only conversion. It is not justified for the first slice.
- **Hybrid** is the best long-term fidelity path but doubles the implementation and test surface. Defer to P3.2B.
- **Layout-aware engines** (commercial or AGPL) are unnecessary and would require licensing review. No new engine is proposed.

**Recommended:** Browser-local PDF.js for P3.2A. Optional local-service enhanced layout for P3.2B, separately authorized.

---

## 4. Feasibility evidence

These probes were run locally on 25 November 2026. They are **feasibility checks, not production benchmarks or acceptance tests**.

### 4.1 PDF.js text item shape

The legacy PDF.js build in `node_modules/pdfjs-dist` exposed:

- `str`, `dir`, `transform`, `width`, `height`, `fontName`, `hasEOL`.
- `styles` with `fontFamily`, `ascent`, `descent`, `vertical`.

`fontName` is an internal identifier such as `g_d1_f1`; the styles map does not expose a reliable bold flag. Heading detection can use font height and line geometry, but **bold detection must not be claimed**.

### 4.2 Headings

`phase4-report.pdf` page 1 contains:

- Title at 25 pt.
- Section heading at 16 pt.
- Subheading at 13 pt.
- Body text at 10–10.5 pt.

A size-ratio heuristic can distinguish these levels. This supports H1–H3 detection with a confidence warning, not semantic heading detection.

### 4.3 Multi-column reading order

`phase4-report.pdf` page 2 is a clear two-column page. PDF.js emitted left and right column lines at the **same y coordinate**:

```text
745  Left column@48 | Right column@310
728  Local processing keeps@48 | Editable outputs preserve@310
711  documents inside the@48 | text and table cells.@310
694  browser or the local@48 | Scanned pages require@310
677  APOS service. No cloud@48 | OCR and are reported as@310
660  conversion API is used.@48 | a limitation, not hidden.@310
```

A naive `y`/`x` sort interleaves the columns. A gutter detector is required. The fixture supports a **partial** claim for clear single-gutter two-column pages; complex layouts must warn.

### 4.4 Tables

`phase4-table.pdf` has two pages, each with a ruled table. `pdfplumber` detected one table per page. PDF.js text items expose row `y` positions and cell `x` positions, including headers and values.

This supports a conservative geometry-based table detector. It does **not** prove support for merged cells, borderless tables, nested tables or tables spanning pages. Those remain partial/unsupported and must fall back to text.

### 4.5 Links

A temporary local link fixture was created and removed. PDF.js `getAnnotations({ intent: "display" })` returned:

```json
{
  "subtype": "Link",
  "url": "https://example.com/apos-docs",
  "rect": [72, 695, 220, 712]
}
```

This supports mapping link rectangles to text lines and preserving safe external links. Internal destinations were not proven and are deferred.

### 4.6 Images

`phase4-report.pdf` page 1 contains one image. PDF.js `getOperatorList()` returned a `paintImageXObject` operation:

```text
image op [ 'img_p0_1', 800, 600 ]
object width=800 height=600 kind=2 data=1440000 bytes
```

`kind=2` is RGB data. It can be encoded through a canvas in the browser, but correct placement, masks, inline images, JPEG variants and optional export packaging still need implementation and tests. P3.2A therefore uses **image references only**; binary export is deferred.

### 4.7 Unicode

`phase4-unicode.pdf` contains accented Latin text, Greek, Cyrillic, currency symbols and punctuation. PDF.js preserved the characters in the text items. This supports Unicode text output, with a partial limitation for RTL/bidi layout.

### 4.8 Scanned PDFs

`phase4-scanned.pdf` produced **zero** text items and one image. The tool can detect this and direct the user to OCR PDF. It cannot extract text without OCR, and must not claim otherwise.

### 4.9 Performance probes

Using the PDF.js legacy build and existing fixtures, text extraction only:

| Fixture | Pages | PDF.js time | PDF.js ms/page | pdfplumber time |
| --- | ---: | ---: | ---: | ---: |
| `phase5-long.pdf` | 20 | 122 ms | 6 ms | 47 ms |
| `phase9-json-300.pdf` | 300 | 230 ms | 1 ms | 828 ms |

These are local Node/Python probes, not browser measurements. They indicate that PDF.js text extraction is fast enough for the 300-page limit; structure detection, preview and browser UI will add time. No production performance claim is made.

### 4.10 Encrypted and malformed PDFs

The existing extractor already catches PDF.js password/encryption errors and rejects malformed files. The same patterns can be reused. `sample-protected.pdf` and malformed fixtures exist for testing.

---

## 5. Dependency and licensing assessment

### P3.2A — browser-local

| Dependency | Version | License | Use | New? |
| --- | --- | --- | --- | --- |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | Text extraction, annotations, image operator inspection | No |
| `react-markdown` | 10.1.0 | MIT | Safe preview | No |
| `remark-gfm` | 4.0.1 | MIT | Tables/strikethrough in preview | No |
| `fflate` | 0.8.3 | MIT | Optional ZIP only if image export is later approved | No |
| React / Vite / TypeScript | existing | MIT / MIT / Apache-2.0 | UI/build | No |

No new runtime dependency is required for P3.2A. No AGPL/GPL dependency is introduced.

### P3.2B — optional local service

| Dependency | Version | License | Use | New? |
| --- | --- | --- | --- | --- |
| `pdfplumber` | 0.11.11 | MIT | Enhanced tables/text | Existing |
| `pypdf` | 7.1.1 | BSD-3-Clause | Page structure/images | Existing |
| `Pillow` | 13.0.0 | HPND | Image handling | Existing |

P3.2B is not authorized and is not part of the recommended first implementation.

### Attribution

No new license file or third-party notice is created. If P3.2A is implemented, existing PDF.js/React-Markdown/remark-gfm notices remain part of the pending D3 notices/SBOM work.

---

## 6. Supported, partially supported and unsupported

### Supported for P3.2A

- Selectable text PDFs.
- Paragraphs and page boundaries.
- Size-based H1–H3 headings with confidence.
- Simple ordered/unordered lists.
- External `http`/`https`/`mailto` links.
- Page markers and source page references.
- Unicode text.
- Rotated pages through viewport normalization.
- Image references.
- Empty-page and scanned-page detection.

### Partially supported

- Tables with consistent geometry.
- Two-column layouts with one clear gutter.
- Header/footer detection (preserve + warn; no removal).
- Footnotes/references as plain text.
- RTL/bidi layouts.
- Very large documents within limits.
- Image export (deferred).

### Unsupported

- OCR.
- Complex multi-column/sidebar layouts.
- Mathematical equations to LaTeX.
- Reliable code-block detection.
- Internal link destinations.
- Attachments, forms, comments, annotations and hidden content.
- Exact visual layout or pixel fidelity.
- Visually redacted content extraction safety.
- PDFs beyond 50 MB / 300 pages.
- Signed/encrypted PDFs without unlocking.

---

## 7. Feasibility risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Column detector misorders text | High | Medium | Clear-gutter only; warning; fixture tests; fallback order. |
| Table detector produces malformed tables | High | Medium | Require consistent geometry/header; fallback to text. |
| Heading detector creates false headings | Medium | Medium | Conservative thresholds; confidence warnings. |
| Bold/style lost | High | Low | Do not claim bold; use size/position only. |
| Image extraction complexity | High | Medium | References only in P3.2A; defer export. |
| Markdown injection from PDF text | Medium | High | Escape HTML/Markdown; safe URL allowlist; safe preview. |
| Large file memory/UI freeze | Medium | High | 50 MB/300 pages; yield per page; abort; output caps. |
| Hidden text/redaction exposure | Medium | High | Warning; direct users to Secure Redact PDF. |
| Unicode/bidi spoofing | Low–medium | Medium | Preserve Unicode; warn on bidi controls; no authenticity claim. |
| Browser/PDF.js differences | Medium | Medium | Test in Chromium/Edge; independent extraction comparison. |

---

## 8. Complexity estimate

| Scope | Estimate | Confidence |
| --- | --- | --- |
| P3.2A core text model, line/block reconstruction, headings, lists, page markers | 5–8 engineering days | Medium |
| Markdown renderer, escaping, links, preview, UI | 3–5 days | Medium |
| Conservative table detection and fallbacks | 2–4 days | Medium |
| Tests, fixtures, independent verification, security review, regression | 4–7 days | Medium |
| **P3.2A core + tests** | **14–24 engineering days** | Medium |
| Optional binary image export | 3–6 days | Low–medium |
| Optional P3.2B local-service enhanced layout | 5–9 days plus review | Low–medium |

Overall complexity: **M–L**. The uncertain parts are layout heuristics and independent verification, not PDF.js loading or UI reuse.

---

## 9. Recommendation

1. Implement **P3.2A browser-local** first.
2. Keep the existing Extract Text tool unchanged.
3. Do not add a dependency.
4. Do not implement image export or the local-service mode in P3.2A.
5. Do not mark the tool Available until the test/acceptance plan passes.
6. Request separate owner authorization for P3.2B if higher table/image fidelity is required.

**Feasibility conclusion:** P3.2A is technically feasible with the existing stack and can deliver honest, useful Markdown for common selectable-text PDFs. It cannot deliver full layout fidelity, OCR, equation conversion or perfect tables. Those limits must be visible in the UI and documentation.
