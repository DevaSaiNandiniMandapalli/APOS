# APOS Phase 5 Responsive Report

**Phase:** 5
**Tools:** Edit PDF Text, Watermark PDF, Add Page Numbers, Reorder Pages, N-up
Layout, Crop PDF.
**Result:** all responsive/theme/mobile checks passed.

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

Each tool has two checks per width:

1. No horizontal page overflow (≤1 px).
2. A file input is present and reachable.

**6 tools × 9 widths × 2 = 108 checks**, all passed.

---

## 2. Themes

All six tools loaded with `apos.theme=light` and `apos.theme=dark`:

- `html.dark=false` for light.
- `html.dark=true` for dark.
- **12/12 passed.**

Editor toolbars, warning cards, crop shading and preview panels remain usable in
both themes.

---

## 3. Desktop layout

- Text editor: pages sidebar + main canvas + properties panel (3 columns at XL).
- Watermark: pages + canvas + options panel.
- Page numbers: pages + canvas + numbering panel.
- Reorder: full-width thumbnail grid with toolbar.
- N-up: sheet preview + layout panel.
- Crop: pages + canvas + margin panel.

At 1024 px the side panels move into the single-column flow; no horizontal
overflow.

---

## 4. Mobile layout

- Single column order: main canvas/preview first, then options, then page
  selection.
- Text editor remains usable with a compact toolbar and property panel below.
- Reorder uses explicit Move up/down, To start/end, Rotate, Duplicate and Delete
  controls; it does not depend on HTML5 drag.
- N-up preview scales to the viewport; options stack.
- Crop margin inputs are 2 columns; crop boundary scales with the page.
- Watermark/page-number option panels stack; inputs remain 32 px high.
- File selection uses the native mobile file picker via full-area file inputs.
- No hover-only actions are required.
- No clipped dialogs were observed.

### Mobile generation

At **390 × 844** with touch emulation:

- Uploaded a 3-page PDF.
- Added “Mobile overlay” in the text editor.
- Exported and downloaded.
- Reopened output: 3 pages with overlay text.

---

## 5. Touch interaction

- Thumbnails are large tap targets.
- Multi-selection uses tap toggles, not modifier keys.
- Drag is an enhancement; arrows/buttons are the required path.
- Zoom controls and page navigation are 32 px+ controls.
- Primary actions are 40–44 px high.
- PDF canvas supports horizontal scroll when zoomed rather than forcing the page
  to shrink below readability.

---

## 6. Screenshots

- `docs/verification/screenshots/phase5-text-editor.png`
- `docs/verification/screenshots/phase5-watermark.png`
- `docs/verification/screenshots/phase5-nup.png`
- `docs/verification/screenshots/phase5-page-numbers-rotated.png`
- `docs/verification/screenshots/phase5-text-rotated.png`

---

## 7. Regression

Existing global responsive suite: **84/84 APOS + 7/7 Parchment** in the final
Phase 5 run. Phase 3 six-tool E2E remains 138/138, including widths 360–1920.
Phase 4 conversion E2E remains 175/175.

---

## 8. Limitations

- Headless Edge is not a physical iOS/Android device.
- Memory behavior with 200 overlays or 500 pages on low-end phones is not
  benchmarked.
- Drag-and-drop on touch is intentionally replaced by controls.
- Overflow checks do not replace a full WCAG audit.
- Full-resolution page canvases at high zoom require scrolling; that is expected.

---

## 9. Verdict

All six Phase 5 tools fit 360–1920 px without horizontal page overflow, work in
light/dark themes, provide touch-friendly controls and generate a real PDF on a
390 px mobile viewport. Physical-device profiling remains a documented gap.
