# Markdown to PDF Engine

**Tool ID:** `markdown-to-pdf`
**Route:** `/tools/markdown-to-pdf`
**Mode:** Browser-local
**Status:** Available
**Output:** Real, reopened `.pdf`

---

## 1. Overview

APOS parses Markdown with a bundled parser and renders a PDF with bundled fonts.
There is no HTML-to-PDF service, iframe, external renderer or CDN request.

Libraries:

| Library | Version | Licence | Role |
| --- | --- | --- | --- |
| markdown-it | 15.0.3 | MIT | Tokenization |
| pdfmake | 0.3.15 | MIT | PDF layout and rendering |
| react-markdown | 10.1.0 | MIT | Live preview |
| remark-gfm | 4.0.1 | MIT | GFM tables/task lists |
| pdf-lib | 1.17.1 | MIT | Reopen/validate output |

Fonts:

- Roboto Regular/Medium/Italic/MediumItalic from `pdfmake/build/vfs_fonts`.
- Courier standard font container from `pdfmake/build/standard-fonts/Courier`.

All assets are bundled locally.

---

## 2. Supported Markdown

- Headings 1–6 (styled, red H1).
- Paragraphs.
- **Bold**, *italic*, ~~strikethrough~~, `inline code`.
- Ordered and unordered lists, including nesting.
- GFM tables with header rows.
- Links (`http`, `https`, `mailto` only).
- Fenced and indented code blocks (Courier, preserved spacing).
- Blockquotes (red left bar).
- Horizontal rules.
- Task-list checkboxes are rendered by the preview; PDF lists remain textual.
- File upload: `.md`, `.markdown`, `.txt` (2 MB).
- Live preview with editor/preview toggle on mobile.
- Page size: A4, Letter, Legal.
- Orientation: portrait, landscape.
- Margins: narrow/normal/wide.
- Header text, footer text, page numbers (`current / total`).
- Document title metadata.

Not supported:

- Raw HTML is displayed as plain text, never rendered or executed.
- External images are replaced by `[Image: alt]` text.
- Remote resource loading is disabled.
- Some emoji and CJK glyphs are not in bundled Roboto; a warning is returned.

---

## 3. Pipeline

```text
Markdown text / uploaded .md
  → size/character limits
  → markdown-it parse (html: false, linkify: false)
  → token tree → pdfmake document definition
      headings, paragraphs, lists, tables, code, quotes, rules
  → pdfmake createPdf().getBlob() with bundled fonts
  → reopen with pdf-lib
  → page count and summary
  → download
```

No document bytes leave the tab.

---

## 4. Security model

- markdown-it is configured with `html: false`; raw HTML is not parsed as markup.
- Unsafe link schemes (`javascript:`, `data:`, `file:`, `vbscript:`) are not
  converted to clickable links and produce a warning.
- Remote images are never loaded. The preview renders alt text, and the PDF
  builder inserts alt text rather than an image.
- No `dangerouslySetInnerHTML` is used.
- pdfmake receives a local document definition only; no URL access policy is
  needed because no images/URLs are loaded.
- Script-containing Markdown cannot execute: the browser security test submits
  `<script>alert('xss')</script>` and observes no dialog.
- Generated PDFs are reopened by pdf-lib before download.

---

## 5. Validation

E2E:

- Uploaded `phase4-markdown.md`.
- Rendered with header “APOS Phase 4” and page numbers.
- Downloaded PDF reopened with pypdf.
- Extracted text includes:
  - “APOS Phase 4 Markdown Fixture”
  - Table header and cells
  - `const result = await renderMarkdownToPdf`
  - Blockquote text
  - “First item”
  - “End of document”
  - Header/footer text.
- Security test with raw HTML/remote image confirmed no external request and no
  script execution.

Unit tests:

- Headings, paragraphs, lists, tables, code.
- Safe links retained; unsafe scheme not linked.
- External image not embedded.
- Raw HTML never creates a script node.
- Summary counters.

---

## 6. Limits

| Limit | Value |
| --- | ---: |
| File size | 2 MB |
| Characters | 400,000 |
| Preview characters | 120,000 |
| Pages | Determined by pdfmake; bounded by content limits |

The preview cap does not truncate the PDF; the full document is rendered.

---

## 7. Known limitations

- No raw HTML rendering.
- No remote/local image embedding.
- Emoji/CJK glyph coverage depends on bundled Roboto.
- pdfmake layout differs from a browser CSS renderer.
- Tables are auto-width and may wrap long cells.
- Cancellation is checked between stages; pdfmake itself does not expose a
  per-page abort API.
- The generated PDF is text-based, not a screenshot.

---

## 8. Source

- UI: `apps/apos-web/src/features/conversion/MarkdownToPdfTool.tsx`
- Preview: `apps/apos-web/src/features/conversion/MarkdownPreview.tsx`
- Token → pdfmake builder: `apps/apos-web/src/core/conversion/markdown-document.ts`
- Renderer/validator: `apps/apos-web/src/core/conversion/markdown-to-pdf.ts`
- Unit tests: `apps/apos-web/src/core/conversion/markdown-document.test.ts`
- E2E: `scripts/verification/phase4-tools-check.mjs`
- Security: `scripts/verification/phase4-security-check.mjs`
