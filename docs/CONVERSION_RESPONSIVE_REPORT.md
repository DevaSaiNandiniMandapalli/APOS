# APOS Conversion Responsive Report

**Phase:** 4
**Tools verified:** PDF to Word, PDF to Excel, PDF to PowerPoint, PDF to Images,
Images to PDF, Office to PDF, Markdown to PDF.
**Result:** all responsive, theme and mobile checks passed.

---

## 1. Widths tested

| Width | Device class | Result |
| ---: | --- | --- |
| 360 × 844 | Small Android/phone | Pass |
| 375 × 812 | iPhone | Pass |
| 390 × 844 | iPhone | Pass |
| 430 × 932 | Large phone | Pass |
| 768 × 1024 | Tablet | Pass |
| 1024 × 768 | Small laptop | Pass |
| 1280 × 800 | Laptop | Pass |
| 1440 × 900/1000 | Desktop | Pass |
| 1920 × 1080/1000 | Large desktop | Pass |

Each tool gets two checks per width:

1. No horizontal overflow (`scrollWidth` and `body.scrollWidth` within 1 px).
2. A file input is present and reachable.

**7 tools × 9 widths × 2 = 126 checks**, all passed.

---

## 2. Themes

All seven tools were loaded with `apos.theme=light` and `apos.theme=dark`.

- `html.dark=false` for light.
- `html.dark=true` for dark.
- **14/14 theme checks passed.**

The conversion-specific warning cards use the existing APOS warning tokens; they
remain legible in both themes.

---

## 3. Mobile interaction checks

- **Markdown to PDF at 390 px:** Editor/Preview toggle works; generated and
  downloaded a valid PDF on the mobile viewport.
- **PDF to Images:** responsive summary/options; mobile file picker via native
  file input; output ZIP button and individual downloads.
- **Images to PDF:** touch-friendly rotate/remove/up/down controls; drag is a
  desktop enhancement, with arrows as the touch-safe alternative.
- **PDF to Word/Excel/PowerPoint:** single-column steps, full-width dropzone,
  disclosure checkbox, progress panel and download.
- **Office to PDF:** Conditional explanation and disabled control fit at 360 px.
- **Markdown:** mobile tabs switch between editor and preview; tables scroll
  horizontally inside their own container, not the page.

No horizontal page overflow was observed.

---

## 4. Layout behavior

- Tool workspace remains `max-w-6xl`.
- At large widths the rules/engine card sits in a 280 px sidebar.
- Below `lg`, the sidebar moves below the main workflow in one column.
- Inputs and buttons are at least 28–40 px high; primary actions are 40–44 px.
- Download lists truncate long filenames and wrap actions.
- `ConversionSummary` becomes a single column below `sm`.
- Warning text wraps rather than overflowing.
- The fixed APOS mobile navigation does not clip the tool content.

---

## 5. Screenshots

Generated during E2E:

- `docs/verification/screenshots/phase4-pdf-to-word.png`
- `docs/verification/screenshots/phase4-pdf-to-powerpoint.png`
- `docs/verification/screenshots/phase4-pdf-to-images.png`
- `docs/verification/screenshots/phase4-images-to-pdf.png`
- `docs/verification/screenshots/phase4-markdown-to-pdf.png`

Existing Phase 3 screenshots remain.

---

## 6. Limitations

- Headless Edge is not a physical iOS/Android device.
- Low-memory mobile behavior with 40 large images or a 300-page PDF was not
  benchmarked on hardware.
- Drag-and-drop reordering is a desktop interaction; arrows are the mobile
  fallback.
- Responsive overflow checks do not replace a full accessibility audit.
- Tables inside the Markdown preview scroll within their container by design.

---

## 7. Regression

Phase 3 tool E2E suite:

- **138/138 passed**, including the same nine widths for the six original tools.
- Phase 3 security: **3/3 passed**.

The global APOS responsive suite remains part of `npm run verify:browser`:
**84/84 APOS checks + 7/7 Parchment checks** in the final run. See
`docs/verification/responsive-results.json` for details.

---

## 8. Verdict

All seven Phase 4 tool pages are usable at 360–1920 px, support light/dark themes,
avoid horizontal overflow, and provide touch-compatible controls. Mobile
generation was demonstrated with Markdown to PDF at 390 px. Real-device memory
testing remains a documented gap.
