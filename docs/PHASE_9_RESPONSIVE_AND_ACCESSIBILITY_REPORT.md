# APOS Phase 9 — Responsive and Accessibility Report

**Date:** 22–23 November 2026  
**Result:** 0 failures across 708 layout/theme checks, 118 contrast pages and 2 keyboard-modal checks after remediation.

---

## 1. Coverage

Evidence: `docs/verification/phase9-responsive-a11y.json`  
Script: `scripts/verification/phase9-responsive-a11y.mjs`

Pages audited: **59**

- Overview.
- All Tools.
- All Studios.
- 41 Available/Conditional tool routes.
- 15 studio routes.

Viewports:

| Width | Height |
| ---: | ---: |
| 360 | 800 |
| 375 | 812 |
| 390 | 844 |
| 430 | 932 |
| 768 | 1024 |
| 1024 | 768 |
| 1280 | 800 |
| 1440 | 1000 |
| 1920 | 1080 |

Themes:

- Light.
- Dark.
- System, with a dark operating-system preference.

Browser: Microsoft Edge (Chromium), Playwright headless.

---

## 2. Results

| Check | Result |
| --- | ---: |
| Base viewport layout checks (59 pages × 9 viewports) | 531/531 |
| Theme-page layout rechecks (59 pages × 3 themes) | 177/177 |
| Total layout/theme layout checks | 708/708 |
| Theme mode/resolution checks | 177/177 |
| Actual rendered contrast pages (59 × light/dark) | 118/118 |
| Keyboard modal checks | 2/2 |
| Failures | 0 |

Per viewport:

| Viewport | Pages passed |
| --- | ---: |
| 360×800 | 59/59 |
| 375×812 | 59/59 |
| 390×844 | 59/59 |
| 430×932 | 59/59 |
| 768×1024 | 59/59 |
| 1024×768 | 59/59 |
| 1280×800 | 59/59 |
| 1440×1000 | 59/59 |
| 1920×1080 | 59/59 |

Checks included:

- HTTP 200 and a visible `h1`.
- No horizontal overflow beyond one pixel.
- No visible interactive control clipped outside the viewport, excluding
  intentional scroll containers and hidden off-canvas navigation.
- Visible file inputs, selects and textareas have accessible labels.
- Visible buttons have accessible names.
- Visible buttons meet a 24×24 CSS-pixel minimum target.
- No unexpected visible modal dialog on page load.
- No page errors.

---

## 3. Accessibility defects found and fixed

### A11Y-01 — Faint text contrast below WCAG AA

- **Measured:** Light `text-faint` was `#85858f` on white (3.65:1) and on
  `surface-2` (3.50:1). Dark `text-faint` was `#74747e` on background
  (4.33:1) and surface (4.08:1).
- **Requirement:** 4.5:1 for normal-size text.
- **Fix:** Light faint changed to `#6c6c76`; dark faint changed to `#868690`.
- **Verification:** All 118 rendered contrast pages passed.

### A11Y-02 — Light accent on accent-soft background was 4.43:1

- **Measured:** Active navigation/badges used `#d81f2a` text on `#fdecec`.
- **Fix:** Light accent changed to `#cf1c27`, preserving the brand red while
  raising contrast on white, surface and accent-soft.
- **Verification:** Active navigation, filter pills and badges passed across all
  pages.

### A11Y-03 — Dark-theme primary button text was 3.90:1

- **Measured:** White text on `#ef3b45` in dark mode.
- **Fix:** Dark `--accent-contrast` changed to `#0a0a0b`, giving approximately
  5.07:1 on the dark accent.
- **Verification:** Primary buttons, selected states and accent surfaces passed.

### A11Y-04 — Theme flash before React hydration

- **Issue:** The document initially loaded with light tokens and no `dark`
  class; the stored dark preference was applied after React mounted, producing
  a visible light flash.
- **Fix:** Added `apps/apos-web/public/theme-init.js`, loaded synchronously
  before the app module. It validates the stored mode, applies the `dark` class
  and sets color-scheme before first paint.
- **Verification:** Theme checks resolve to the requested mode; contrast checks
  were stable after correcting the audit timing.

### A11Y-05 — Mobile navigation drawer had no keyboard containment

- **Issue:** The drawer used `role="dialog" aria-modal="true"` but did not trap
  focus, handle Escape, move focus into the dialog or restore focus to the
  trigger.
- **Fix:** Focus moves to the close button; Tab/Shift+Tab cycle within the
  drawer; Escape closes it and restores focus to the "Open navigation" button.
- **Verification:** Keyboard check passed, including focus-in-dialog and
  focus-return assertions.

### A11Y-06 — Search dialog had no focus trap or focus restoration

- **Fix:** Added Tab/Shift+Tab containment, Escape handling, initial input focus
  and restoration of the previously focused element when the dialog closes.
- **Verification:** Keyboard check passed.

### A11Y-07 — OptionField labels were duplicated for single controls

- **Issue:** The first accessibility fix gave every OptionField a labeled
  `role="group"`. For a single native input, both the wrapper and the input had
  the same accessible name, making `getByLabel` ambiguous and producing
  redundant screen-reader announcements.
- **Fix:** The group role is now used only when an OptionField contains more
  than one control. Single native controls receive one `aria-label`; nested
  labelled components keep their own semantics.
- **Verification:** Phase 4 and Phase 7 suites returned to full pass after the
  selector ambiguity was removed.

---

## 4. Remaining accessibility observations

- Focus-visible styling is defined globally with a 2 px accent outline and
  offset.
- The mobile bottom navigation and desktop sidebar expose accessible labels.
- File dropzones use an invisible native file input with an aria-label; the
  input remains keyboard-focusable.
- The product uses semantic headings and native form controls where practical.
- No automated axe-core scan was available without adding a dependency. Checks
  were purpose-built and are not a substitute for a full WCAG audit.

Unverified:

- Real screen readers (NVDA, JAWS, VoiceOver, TalkBack).
- Firefox and WebKit engines.
- Real iOS/Android devices.
- 200% and 400% browser zoom.
- Windows High Contrast / forced-colors mode.
- Cognitive-load and reading-order review by disabled users.

These are reported as unverified, not passed.

---

## 5. Conclusion

The APOS interface is responsive from 360 px through 1920 px without horizontal
overflow, has working light/dark/system themes, and passed measured contrast and
keyboard-modal checks after remediation. Real assistive-technology and mobile
hardware testing remains a Phase 10 activity.
