# APOS Phase 6 Responsive Report

**Date:** 22 November 2026
**Browser:** Microsoft Edge via Playwright.
**Tools:** Protect, Unlock, Sign, Repair, Optimize, Flatten, OCR.
**Evidence:** `docs/verification/phase6-tools-results.json`.

---

## 1. Viewports tested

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

Each tool was opened at all nine widths. The check verified:

- No horizontal page overflow (`scrollWidth - clientWidth <= 1`).
- Workspace content and Available badge present.
- At 360-430 px, a native file input is present.

Result: **63/63 responsive checks passed**.

---

## 2. Theme checks

Light and dark theme were applied through `apos.theme` and the `html.dark`
class was verified on each tool page.

| Tool | Light | Dark |
| --- | --- | --- |
| Protect PDF | Pass | Pass |
| Unlock PDF | Pass | Pass |
| Sign PDF | Pass | Pass |
| Repair PDF | Pass | Pass |
| Optimize PDF | Pass | Pass |
| Flatten PDF | Pass | Pass |
| OCR PDF | Pass | Pass |

Result: **14/14 theme checks passed**.

---

## 3. UI behavior

- Upload areas use the shared drag/drop component and native file input.
- ToolShell stacks content and aside on narrow screens (`lg` breakpoint).
- Security forms use one-column layouts at mobile widths.
- Signature preview uses the existing PDF editor toolbar/viewer, which is
  horizontally scrollable rather than expanding the page.
- Long certificate subjects, warnings and result rows wrap instead of forcing
  overflow.
- Download and reset controls wrap at mobile widths.
- Buttons are at least 32 px high in compact layouts and use native controls
  for touch.
- No hover-only operation is required; controls are buttons, selects, inputs or
  links.

---

## 4. Operation coverage vs. layout coverage

Full document operations were executed at 1440 px. Responsive checks cover the
initial upload state at all nine widths, plus mobile file-picker presence.

Not separately executed at every viewport:

- Complete OCR on a 25-page document.
- PKCS#12 signing with a large certificate chain.
- 300-page security jobs.
- Real iOS/Android hardware and virtual keyboards.

These remain explicit test gaps; the responsive layout itself was verified
without overflow at every required width.
