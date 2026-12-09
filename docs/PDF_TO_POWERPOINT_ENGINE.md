# PDF to PowerPoint Engine

**Tool ID:** `pdf-to-powerpoint`
**Route:** `/tools/pdf-to-powerpoint`
**Mode:** Local APOS service (`127.0.0.1:8000`)
**Status:** Available
**Output:** Genuine editable `.pptx`

---

## 1. Why this is an editable presentation

Each PDF page becomes a PowerPoint slide. Extracted paragraphs become editable
text boxes, and extracted images become picture shapes. The deck is not a
collection of full-page screenshots.

The output is reopened with `python-pptx` before return. The E2E suite reopens
the downloaded PPTX, counts slides, text shapes and pictures, and checks text.

---

## 2. Libraries

| Library | Version | Licence | Role |
| --- | --- | --- | --- |
| pdfplumber | 0.11.11 | MIT | Text positions, font sizes, image bounding boxes |
| python-pptx | 1.0.2 | MIT | Slides, text boxes, pictures, slide size |
| pypdf | 7.1.1 | BSD-3-Clause | Page count and embedded images |
| Pillow | 13.0.0 | MIT-CMU | Image decoding and PNG normalization |

No screenshot renderer, PyMuPDF, Ghostscript or Poppler is used.

---

## 3. Pipeline

```text
Upload PDF
  → signature, size, 300-page limit, encryption check
  → pdfplumber paragraphs with x0/x1/top/font size/bold
  → embedded images with bounding boxes where detectable
  → create blank presentation and one slide per page
  → scale PDF points to EMU (1 pt = 12,700 EMU)
  → add editable text boxes at approximate positions
  → add pictures inside detected image regions
  → reopen PPTX with python-pptx
  → return one-time download token
```

---

## 4. Slide size

- Slide size is set from the first PDF page, clamped to PowerPoint's 1–56 inch
  limits.
- PowerPoint has one slide size per presentation. Pages with a different page
  size or orientation are scaled to fit the first page's slide and centered.
- A `mixed-page-sizes` warning is returned when this occurs.
- Standard A4 portrait fixture produced a 8.27 × 11.69 inch deck.
- Landscape fixtures are placed in a landscape deck if the first page is
  landscape.

---

## 5. Editable text

- Each reconstructed paragraph becomes a text box.
- `word_wrap` is enabled; auto-size is disabled.
- Font is Calibri with a scaled point size based on the source font size.
- Heading/bold paragraphs remain bold.
- Margins are zero to keep positioning close to the PDF.
- Up to 400 text blocks per page; later blocks are skipped with a warning.
- Text is not rasterized and remains editable in PowerPoint.

Positioning is approximate: PDF font metrics and PowerPoint line wrapping differ.

---

## 6. Images

- Embedded images are decoded with pypdf/Pillow and normalized to PNG.
- The detected image bbox from pdfplumber is used as the placement box when
  available.
- Aspect ratio is preserved inside the box (`contain`), centered.
- Images without a detectable bbox are placed in the lower-left content area with
  a bounded size.
- Duplicate/tiny images are skipped; total image count is bounded.
- Images remain separate editable picture objects, not part of a page screenshot.

---

## 7. Validation

- `Presentation(output_path)` must load.
- Slide count must equal source page count.
- Summary records editable text shapes and pictures.
- E2E fixture `phase4-report.pdf`:
  - 3 slides.
  - 12 text shapes.
  - 1 picture.
  - Text includes “APOS Quarterly Report” and “Two-column notes”.
- A scanned page with no text or image gets an editable text note explaining OCR
  is required, plus a warning.

---

## 8. Modes

Only **editable reconstruction** is enabled.

A visual-reference mode (full-page image background with editable text) is not
offered in this build. It would risk being mistaken for a real editable
conversion, and the required page rendering is not part of the server pipeline.

---

## 9. Limitations

- Object positioning is approximate.
- Font substitution can change wrapping and spacing.
- One slide size per deck; mixed page sizes are scaled.
- Scanned pages require OCR.
- Tables are reconstructed as text boxes, not native PowerPoint tables, in this
  first implementation.
- Complex z-order/overlap is approximate.
- Maximum 300 pages / 50 MB.
- Password-protected PDFs are rejected.

---

## 10. API contract

```http
POST /api/convert/pdf-to-powerpoint
Content-Type: multipart/form-data
file=<PDF>
options={"mode":"editable"}
```

Summary example:

```json
{
  "pagesProcessed": 3,
  "slidesGenerated": 3,
  "textBoxes": 12,
  "pictures": 1,
  "slideSizeInches": [8.27, 11.69],
  "editable": true
}
```

---

## 11. Source

- UI: `apps/apos-web/src/features/conversion/PdfToPowerPointTool.tsx`
- Endpoint: `apps/apos-api/app/conversion/router.py`
- Converter: `apps/apos-api/app/conversion/pdf_to_powerpoint.py`
- Shared parsing: `apps/apos-api/app/conversion/pdf_common.py`
- Tests: `apps/apos-api/tests/test_converters.py`, `test_api.py`
- E2E: `scripts/verification/phase4-tools-check.mjs`
