# APOS — Responsive Test Report

**Date:** 22 November 2026
**Browser:** Microsoft Edge via Playwright 1.65.1 (`channel: msedge`, headless)
**Target:** APOS workspace at http://127.0.0.1:5173
**Result:** **84/84 APOS checks passed, 0 failed.**

Raw evidence: `docs/verification/responsive-results.json`
Screenshots: `docs/verification/screenshots/apos-light-1440.png`,
`docs/verification/screenshots/apos-dark-1440.png`,
`docs/verification/screenshots/apos-mobile-390-viewport.png`

---

## 1. Viewports tested

| Viewport | Category | Navigation mode checked |
| --- | --- | --- |
| 360 × 800 | Android phone | Drawer + bottom nav |
| 375 × 812 | iPhone | Drawer + bottom nav |
| 390 × 844 | iPhone | Drawer + bottom nav |
| 430 × 932 | Large phone | Drawer + bottom nav |
| 768 × 1024 | Tablet | Drawer + bottom nav |
| 1024 × 768 | Small laptop | Desktop sidebar |
| 1280 × 800 | Laptop | Desktop sidebar |
| 1440 × 900 | Desktop | Desktop sidebar |
| 1920 × 1080 | Large desktop | Desktop sidebar |

## 2. Routes tested at every width

- `/` — overview, hero, stats, studios, featured tools
- `/tools` — 43-card directory with search/filter strip
- `/studios` — 15 studio cards
- `/tools/merge-pdf` — tool specification page
- `/development/projects` — acquired project cards
- `/development/dashboard` — live process table

For every route and width:

- No horizontal overflow: `max(documentElement.scrollWidth,
  body.scrollWidth) <= innerWidth + 1`.
- `main` rendered and visible.
- No page errors or console errors.

## 3. Navigation results

| Width group | Result |
| --- | --- |
| 360–768 | "Open navigation" button visible; drawer opens; no overflow while open; close control works |
| 1024–1920 | Desktop sidebar visible; mobile drawer hidden |

The mobile layout uses a compact top bar, a drawer for full navigation, and a
fixed bottom navigation bar with safe-area padding. Content reserves bottom space
so the bottom bar does not cover the last card.

## 4. Themes

| Theme | Result | Computed background |
| --- | --- | --- |
| Light | Pass; `html.dark=false`, `data-theme=light` | `rgb(255, 255, 255)` |
| Dark | Pass; `html.dark=true`, `data-theme=dark` | `rgb(8, 8, 10)` |
| System | Implemented via `prefers-color-scheme`; preference persisted in LocalStorage | verified by code path; not separately screenshotted |

The theme toggle exposes Light, Dark, and System. The preference key is
`apos.theme`.

## 5. Product counts

| Check | Result |
| --- | --- |
| 43-tool directory preserved | Pass — 43 tool links rendered on `/tools` |
| 15 studios preserved | Pass — 15 studio links rendered on `/studios` |
| Overview shows 43 tools / 15 studios | Pass |
| No APOS tool falsely marked available | Pass (source check: all `status: "planned"`) |

## 6. Search and accessibility surfaces

| Check | Result |
| --- | --- |
| `Ctrl+K` opens the search dialog | Pass |
| Typing "merge" returns Merge PDF | Pass |
| Dialog has `role="dialog"`, search input has an accessible label | Pass by DOM assertions |
| Skip-to-content link present in shell | Pass by source/DOM |
| Keyboard Escape closes the search dialog | Pass |
| Mobile drawer has an accessible close button | Pass |
| Focus-visible outline and reduced-motion CSS present | Pass by source |

## 7. Development dashboard

At every viewport with development mode enabled, `/development/projects` and
`/development/dashboard` have no horizontal overflow. At 1440 × 1000:

- "Launcher active" badge visible.
- Process table renders **9 rows**.
- All **9** processes report `running`.
- All nine rows come from the live APOS API, not hard-coded UI state.
- Acquired Projects, Repository Inventory, License Audit, and Build Status pages
  load with the expected headings.

## 8. Parchment browser checks (separate)

Parchment is not an APOS layout, but it was exercised in the same browser run:

| Operation | Result |
| --- | --- |
| Libraries load (pdf-lib) | Pass |
| Merge 2 PDFs → 5-page PDF | Pass |
| Extract pages 1,3 → 2-page PDF | Pass |
| Rotate all → PDF | Pass |
| Password protect → PDF | Pass |
| No successful third-party analytics contact | Pass — 4 GoatCounter script attempts blocked by CSP, 0 successful responses |

**Parchment final: 7/7 checks passed.** The browser still emits a request event
for the blocked script, so the test distinguishes a blocked attempt from a
successful response. See `docs/verification/parchment-browser-results.json`.

## 9. Limitations

- Tests use headless Edge, not real iOS Safari or Android Chrome. CSS uses
  standard responsive primitives and safe-area padding, but real-device testing
  remains a Phase 2 task.
- Touch interactions for future page thumbnails/reordering cannot be tested yet
  because APOS has no document workspace in Phase 1.
- The tests assert layout overflow and key interactive surfaces, not pixel-perfect
  visual regression.
- Dark theme screenshots exist at 1440 px; a full screenshot matrix for every
  width would add large artifacts and is deferred.
