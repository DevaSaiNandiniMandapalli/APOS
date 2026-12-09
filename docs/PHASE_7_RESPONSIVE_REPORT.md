# APOS Phase 7 Responsive Report

**Date:** 22 November 2026
**Browser:** Microsoft Edge via Playwright.
**Tools:** 8 Phase 7 tools.
**Evidence:** `docs/verification/phase7-tools-results.json`.

---

## 1. Viewports

| Width × height | Class |
| --- | --- |
| 360 × 800 | Mobile |
| 375 × 812 | Mobile |
| 390 × 844 | Mobile |
| 430 × 932 | Mobile |
| 768 × 1024 | Tablet |
| 1024 × 768 | Desktop |
| 1280 × 800 | Desktop |
| 1440 × 900 | Desktop |
| 1920 × 1080 | Desktop |

Each of the eight tools was opened at all nine widths.

Checks:

- No horizontal page overflow (`scrollWidth - clientWidth <= 1`).
- Workspace content and Available badge present.
- Native file input present at 360–430 px.

Result: **72/72 responsive checks passed**.

---

## 2. Theme matrix

Light and dark themes were set through `apos.theme`; `html.dark` was checked on
each tool.

| Tool | Light | Dark |
| --- | --- | --- |
| Image Converter | Pass | Pass |
| Image Compressor | Pass | Pass |
| Image Resize | Pass | Pass |
| Word to PDF | Pass | Pass |
| Extract Text | Pass | Pass |
| Excel to PDF | Pass | Pass |
| CSV to PDF | Pass | Pass |
| PowerPoint to PDF | Pass | Pass |

Result: **16/16 theme checks passed**.

---

## 3. UX behavior verified

- Shared drag-and-drop upload component.
- Image batch cards show thumbnail, dimensions, format and size.
- CSV preview table scrolls horizontally inside its card instead of expanding
  the page.
- Long warnings and summaries wrap.
- ToolShell stacks content and aside at narrow widths.
- Local-service and browser-local badges remain visible.
- Download/reset controls wrap.
- Native inputs are used for touch.
- No hover-only operation is required.

---

## 4. Operation vs. layout coverage

Full processing was executed at 1440 px. Responsive checks cover every tool at
all nine widths, including mobile file pickers.

Not separately executed at every viewport:

- 20-image batch ZIP.
- 5,000-row Excel workbook.
- 50 MB office upload.
- Real iOS/Android virtual keyboard and memory behavior.

These remain disclosed test gaps; no horizontal overflow was observed at any
required width.
