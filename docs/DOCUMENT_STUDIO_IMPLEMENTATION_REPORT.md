# Document Studio Implementation Report

**Phase:** 7
**Date:** 22 November 2026
**Tools:** Word to PDF, Extract Text
**Modes:** Local APOS service; browser-local

---

## 1. Tools and routes

| Tool | ID | Route | Mode | Status |
| --- | --- | --- | --- | --- |
| Word to PDF | `word-to-pdf` | `/tools/word-to-pdf` | Local APOS service | **Available** |
| Extract Text | `extract-text` | `/tools/extract-text` | Browser-local | **Available** |

---

## 2. Source map

```text
apps/apos-api/app/conversion/word_to_pdf.py
apps/apos-api/app/conversion/pdf_render_common.py
apps/apos-api/app/conversion/router.py
apps/apos-api/app/conversion/validation.py
apps/apos-web/src/core/office/office-client.ts
apps/apos-web/src/core/office/office-types.ts
apps/apos-web/src/core/document/extract-text.ts
apps/apos-web/src/features/document-studio/WordToPdfTool.tsx
apps/apos-web/src/features/document-studio/ExtractTextTool.tsx
apps/apos-web/src/features/document-studio/DocumentStudioWorkspace.tsx
apps/apos-web/src/features/document-studio/ids.ts
```

---

## 3. Word to PDF

### Engine

- `python-docx` 1.2.0 parses the DOCX package.
- ReportLab 5.1.0 lays out the PDF with bundled Bitstream Vera fonts.
- pypdf 7.1.1 reopens the output and validates page count/text.

This is an **APOS content renderer**, not LibreOffice. Office to PDF remains
Conditional and LibreOffice is still absent.

### Preserved

- Heading levels and paragraph text.
- Basic run formatting: bold, italic, underline.
- Simple bullet and numbered lists.
- Tables with grid lines, basic widths and horizontal `grid_span` merges.
- Inline images extracted from the DOCX package.
- Page breaks.
- Paragraph alignment.
- Document title/author metadata where present.

### Not preserved

- Exact Word pagination and columns.
- Headers and footers (warned).
- Footnotes/endnotes, comments and fields.
- Text boxes and shapes (warned).
- Tracked changes as change markup (visible text is rendered; warned).
- Advanced numbering, SmartArt, macros and embedded OLE objects.
- Theme fonts and exact line breaking.

### Safety

- `.docx` only; `.doc`, `.docm`, `.odt`, `.rtf` rejected.
- OOXML ZIP signature/manifest validation and archive bomb checks.
- Inline images are read from the package, never fetched from external
  relationships.
- ReportLab paragraph markup is escaped to prevent XML/markup injection.
- 50 MB upload, 120-second timeout, 2 concurrent jobs, single-use download.
- Temporary files cleaned after download/failure/TTL.
- No shell commands.

---

## 4. Extract Text

### Engine

PDF.js 6.5.438 runs in the browser. The tool iterates pages, reads
`getTextContent()` items, preserves page order and writes a UTF-8 TXT or
Markdown file.

### Behavior

- PDF signature checked before opening.
- 50 MB and 300 page limits.
- Page markers (`--- Page N ---` or `## Page N`).
- Empty pages are counted and reported.
- Encrypted PDFs return a clear “unlock first” error; no text is fabricated.
- Image-only/scanned PDFs are directed to OCR.
- Source file unchanged.
- No upload or external request.

### Extraction limitation

PDF.js text items are not a layout reconstruction. Multi-column pages, tables
and vector outlines may not match visual reading order. The UI states this.

---

## 5. Real output evidence

- `word-to-pdf.pdf` - 2 pages; extracted text includes:
  - `APOS Phase 7 Report`
  - `Bold introduction with italic detail.`
  - bullet and numbered lists
  - `Table 1`, `North`, `1240.5`
  - `Appendix` after a page break
- `extract-text.txt` - 988 characters, three page markers, includes
  `APOS Quarterly Report`.

---

## 6. Tests

| Check | Result |
| --- | --- |
| DOCX text/headings/table/image | Pass |
| DOCX output page count | Pass (2 pages) |
| DOCX pypdf reopen | Pass |
| DOCX source unchanged | Pass |
| DOCX wrong extension | Pass (422) |
| DOCX malformed container | Pass (422) |
| DOCX/OOXML wrong content prefix | Pass (422) |
| Path-traversal filename neutralized | Pass |
| Extract PDF text | Pass |
| Page markers | Pass (3 pages) |
| Encrypted PDF rejection | Pass |
| Source unchanged | Pass |
| Browser-local extract | Pass |
| No external requests | Pass |
| Responsive 2 tools × 9 viewports | Pass |
| Themes | Pass |

---

## 7. Limitations

- No DOC/ODT/RTF or macro-enabled DOCM input.
- No Word-identical pagination or full formatting.
- No headers/footers, footnotes, comments, fields, text boxes, SmartArt or
  tracked-change markup.
- No embedded object execution; unsupported content is skipped or warned.
- Extract Text cannot recover text from scanned pages without OCR.
- No manual text-order correction UI.
