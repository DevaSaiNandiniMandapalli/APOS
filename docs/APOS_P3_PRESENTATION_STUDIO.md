# APOS P3 - Presentation Studio Roadmap

**Date:** 25 November 2026  
**Status:** Audit/roadmap only. Current tool is a PPTX renderer, not a slide editor.

---

## 1. Current state

| Tool | What it really does | Limitation |
| --- | --- | --- |
| PowerPoint to PDF | python-pptx reads slides, text, tables and pictures; ReportLab renders them | No slide editing; animations/transitions/SmartArt/charts/media/notes not preserved |

No presentation viewer, slide editor, shape/text editing, theme editor, duplication/deletion or PPTX round-trip is implemented.

---

## 2. Gap

Live APOS has presentation editing expectations. New APOS only renders PPTX to PDF.

Future capabilities:

- Slide thumbnails/navigation.
- Read-only slide viewer.
- Text/shape inspection.
- Image placement.
- Theme handling.
- Duplicate/delete slides.
- Bounded PPTX export.
- PDF handout export.

---

## 3. Phased roadmap

### P3.6A Read-only slide viewer

- Parse slide size/order and visible text/images.
- Render bounded previews.
- Report unsupported objects.
- No claim of exact PowerPoint layout.
- Mobile/keyboard navigation.

### P3.6B Slide organization

- Reorder, duplicate and delete slides in a derived deck.
- Preserve original deck.
- Validate page/slide count and source.
- Export PPTX or PDF.

### P3.6C Limited text editing

- Edit existing text boxes with validation.
- Preserve unsupported shapes.
- No animation/theme engine claim.
- Reopen with python-pptx and compare text.

### P3.6D Advanced authoring

- Shape/image insertion.
- Theme support.
- Charts/media/SmartArt require separate feasibility and licensing review.
- Do not flatten an entire deck when editable output is expected.

---

## 4. Fidelity and security

- No macro execution.
- No external links fetched.
- ZIP/XML bounds.
- No full-page screenshots disguised as editable slides.
- Unsupported content clearly reported.
- Source unchanged.
- Export validation and independent reopen.

## 5. Status

P3.6A–P3.6D are roadmapped, not implemented. `powerpoint-to-pdf` remains a renderer with explicit limitations.
