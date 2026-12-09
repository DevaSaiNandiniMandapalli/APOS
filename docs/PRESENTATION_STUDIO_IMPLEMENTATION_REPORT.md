# Presentation Studio Implementation Report

**Phase:** 7
**Date:** 22 November 2026
**Tool:** PowerPoint to PDF
**Mode:** Local APOS service

---

## 1. Tool and route

| Tool | ID | Route | Status |
| --- | --- | --- | --- |
| PowerPoint to PDF | `powerpoint-to-pdf` | `/tools/powerpoint-to-pdf` | **Available** |

---

## 2. Source map

```text
apps/apos-api/app/conversion/powerpoint_to_pdf.py
apps/apos-api/app/conversion/pdf_render_common.py
apps/apos-api/app/conversion/router.py
apps/apos-api/app/conversion/validation.py
apps/apos-web/src/core/office/office-client.ts
apps/apos-web/src/features/presentation-studio/PowerPointToPdfTool.tsx
apps/apos-web/src/features/presentation-studio/PresentationStudioWorkspace.tsx
apps/apos-web/src/features/presentation-studio/ids.ts
```

---

## 3. Engine

- `python-pptx` 1.0.2 reads slide size, order, text frames, pictures, tables
  and shape geometry.
- ReportLab 5.1.0 canvas draws each slide at its native point size.
- pypdf 7.1.1 reopens the PDF and verifies the page count.

No LibreOffice process, shell command or external conversion API is used.

---

## 4. Rendering behavior

For each slide:

1. Create a PDF page of `slide_width/12700 × slide_height/12700` points.
2. Draw a white background.
3. Iterate shapes in document order.
4. Draw text frames with wrapped lines, using font size, bold, italic,
   alignment and best-effort colour.
5. Draw tables with cell borders and wrapped cell text.
6. Draw pictures with aspect-ratio preservation from the PPTX image part.
7. Count unsupported shapes and report warnings.

Preserved:

- Slide order.
- Native slide dimensions and aspect ratio.
- Text boxes and basic run styling.
- Pictures.
- Simple tables.
- Section of basic shape geometry (text content).

Not preserved:

- Animations and transitions.
- SmartArt, charts and embedded media.
- Speaker notes.
- Theme fonts/master/layout fidelity.
- Exact PowerPoint line breaking and typography.
- Action buttons and hyperlinks.

Unsupported shapes are counted. Charts and notes produce explicit warnings,
not silent success.

---

## 5. Safety

- `.pptx` only; `.ppt`, `.pptm`, `.odp` rejected.
- OOXML ZIP signature/manifest and archive-bomb checks.
- No external relationships are fetched.
- Embedded image parts only; Pillow decompression limit applies.
- 50 MB upload, 120-second timeout, concurrency limit, single-use download.
- Output page count must equal slide count before download.
- No document text in logs.

---

## 6. Real output evidence

`powerpoint-to-pdf.pdf`:

- 2 pages / 2 slides.
- Page size approximately 959.98 × 540 pt (16:9).
- Extracted text includes `APOS Phase 7 Deck`,
  `Presentation renderer verification`, `Slide Two`, `Region`, `North`.
- One picture and one table reported by the renderer summary.
- Speaker-notes warning emitted because the fixture contains notes.

---

## 7. Tests

| Check | Result |
| --- | --- |
| Multiple slides | Pass (2) |
| Slide order and text | Pass |
| Table content | Pass |
| Picture present | Pass (renderer summary) |
| Slide dimensions | Pass (960×540 pt) |
| pypdf reopen | Pass |
| Notes warning | Pass |
| Wrong extension / malformed PPTX | Pass (422) |
| Source unchanged | Pass |
| Local-service disclosure | Pass |
| No external requests | Pass |
| Responsive 1 tool × 9 viewports | Pass |
| Themes | Pass |

---

## 8. Limitations

- No animation/transition playback in PDF.
- No SmartArt, charts or media rendering.
- No notes/handout layout.
- No exact PowerPoint typography or master/layout fidelity.
- No legacy PPT or ODP input.
- Non-text decorative shapes are not filled because theme colour resolution is
  incomplete; the renderer reports unsupported shapes.
- Output is a PDF, not an editable presentation. Phase 7 does not claim to
  create or edit PPTX files.
