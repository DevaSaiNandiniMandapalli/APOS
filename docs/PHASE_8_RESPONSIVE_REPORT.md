# APOS Phase 8 Responsive Report

**Date:** 22 November 2026
**Browser:** Microsoft Edge via Playwright.
**Tools:** 7 Phase 8 tools.
**Evidence:** `docs/verification/phase8-tools-results.json`.

---

## 1. Viewports

| Width × height |
| --- |
| 360 × 800 |
| 375 × 812 |
| 390 × 844 |
| 430 × 932 |
| 768 × 1024 |
| 1024 × 768 |
| 1280 × 800 |
| 1440 × 900 |
| 1920 × 1080 |

Checks at every width:

- No horizontal page overflow.
- Workspace content and Available badge present.
- Mobile file picker present for tools that accept files.
- API Playground has no file input by design; its selector, textarea and
  buttons remain usable.

Result: **63/63 responsive checks passed**.

---

## 2. Theme matrix

| Tool | Light | Dark |
| --- | --- | --- |
| Summarize Document | Pass | Pass |
| Batch Convert | Pass | Pass |
| Workflow Builder | Pass | Pass |
| Verify & Compare | Pass | Pass |
| PDF to JSON | Pass | Pass |
| PDF Inspector | Pass | Pass |
| API Playground | Pass | Pass |

Result: **14/14 theme checks passed**.

---

## 3. UX behavior

- Summarize Document shows source type/sections/characters and local label.
- Batch queue rows show status/mode/error/output and wrap on narrow screens.
- Workflow step cards stack their configuration fields on mobile.
- Compare has two stacked upload slots on mobile.
- JSON/Inspector previews scroll inside cards instead of widening the page.
- API Playground selector and JSON textarea fit within mobile width.
- Download/reset/copy controls wrap.
- No hover-only action is required.

---

## 4. Not tested at every viewport

- Full 20-file batch ZIP.
- 100-page comparison.
- 300-page JSON export.
- Real iOS/Android virtual keyboards and memory limits.

No horizontal overflow was observed at any required width.
