# APOS P3 - PDF Engine Roadmap

**Date:** 25 November 2026  
**Status:** Roadmap only. No advanced PDF-editing claim is added by this document.

---

## 1. Current PDF engine

| Area | Current implementation | Honest status |
| --- | --- | --- |
| Page operations | pdf-lib copy/reorder/delete/duplicate/blank | Available |
| Crop/N-up | pdf-lib page boxes/vector embedding | Available |
| Text overlay | New text drawn on page | Overlay, not native text editing |
| Watermark/page numbers | pdf-lib drawing | Available |
| Forms | pdf-lib AcroForm fill/create/edit | Available; AcroForm only |
| Redaction | Full-page raster + image-only PDF | Available; image-only |
| Compression | Structural rewrite + safe JPEG | Available; measured |
| Security | pypdf/pyHanko/pikepdf? current security engine | Available for tested flows |
| Conversion | PDF.js/pypdf/pdfplumber/python-docx/openpyxl/pptx | Available with fidelity limits |

---

## 2. P3.2 - PDF to Markdown

### Goal

Export selectable PDF text into structured Markdown without uploading the document.

### Scope

- Heading detection from font size/weight heuristics.
- Paragraph ordering.
- Lists where confidently detected.
- Tables only where extraction is reliable.
- Page markers optional.
- Images optional and clearly limited.
- Source coverage report (pages with no text).
- No raster-only claim.

### Acceptance criteria

- Real text PDFs produce deterministic Markdown.
- Empty/scanned pages are reported, not invented.
- Original PDF unchanged.
- Tables/images limitations disclosed.
- Unit + E2E + independent text comparison.

### Risk

Medium: structure inference is approximate. Do not claim layout fidelity.

---

## 3. P3.3 - PDF to HTML

### Goal

Export a self-contained HTML package with text and embedded images, clearly labelled as approximate layout.

### Scope

- Paragraph/heading/list reconstruction.
- Positioned text mode as an optional approximation.
- Embedded images extracted with size limits.
- CSS sanitized/self-contained.
- ZIP package with `index.html` and assets.
- No scripts from the PDF.

### Acceptance criteria

- HTML opens offline with no external requests.
- Text content matches extraction within declared tolerances.
- Images are optional and bounded.
- Malicious HTML/Strings are escaped.
- Independent open/parse test.

---

## 4. P3.4 - Header/footer, background and metadata editing

### Header/footer

- Text templates with page numbers/date.
- Margins, alignment, fonts, first-page skip.
- Non-destructive overlay; original content preserved.

### Background

- Solid colour, image or subtle pattern.
- Opacity/z-order controls.
- No claim of removing existing background.

### Metadata editing

- Edit title/author/subject/keywords/creator.
- Preserve unknown metadata unless explicitly sanitized.
- No XMP merge claim without independent validation.
- No hidden metadata sanitization without disclosure.

Acceptance criteria: reopen output, verify fields, preserve pages, source unchanged, tests.

---

## 5. P3.5 - Annotation/object editing feasibility

### Constraints

- Annotation dictionaries vary by producer.
- Appearance streams may be absent or malformed.
- Forms, links, comments and markup need distinct handling.
- Arbitrary object editing can corrupt content.

### Proposed bounded phases

1. Read-only annotation inspector.
2. Add/edit free-text and highlight annotations with generated appearances.
3. Delete selected annotations only.
4. Preserve unsupported annotations and report them.
5. Object selection/editing remains a separate research phase.

Do not advertise native text editing until a whitelist is independently validated.

---

## 6. P3.6 - Conversion fidelity

- Build layout/table/text-order regression fixtures.
- Add OCR-assisted PDF→Office paths with explicit confidence.
- Compare output rendered pages, not only extracted strings.
- Report unsupported layout, fonts and images.
- Keep Office→PDF Conditional until the engine is installed and tested.
- No claim of pixel-perfect conversion.

---

## 7. P3.7 - Offline/PWA

Deferred. Requirements before implementation:

- Explicit user opt-in for any document cache.
- Bounded cache size and expiry.
- Clear deletion UI.
- No silent caching of sensitive documents.
- No service worker serving stale security-critical assets.

---

## 8. Test strategy

Every P3 engine feature requires:

- Real fixtures with known text/images/tables.
- Independent reopen/extraction/render verification.
- Source hash unchanged.
- Malformed/encrypted input handling.
- Limits and cancellation.
- Browser E2E desktop/mobile.
- Security/privacy review.
- No regression in P1.1–P1.5 and Phase 3–8.

---

## 9. Status

No P3.2–P3.7 feature is marked Available by this roadmap. The current editor remains overlay-based; current spreadsheet/presentation tools remain renderers; AI remains Planned.
