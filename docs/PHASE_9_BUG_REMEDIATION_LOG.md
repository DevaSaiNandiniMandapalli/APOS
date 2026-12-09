# APOS Phase 9 — Bug Remediation Log

**Date:** 22–23 November 2026  
**Rule applied:** every confirmed defect was documented, root-caused, corrected with the smallest safe change, and covered by a regression check. No working module was redesigned without a demonstrated reason.

---

## 1. Remediation summary

| ID | Severity | Issue | Status |
| --- | --- | --- | --- |
| P9-01 | Medium | Orphan output directories survived API restarts | Fixed |
| P9-02 | Medium | PDF Inspector had no page/resource caps | Fixed |
| P9-03 | Low | Inspector page-limit error was mislabeled `invalid-pdf` | Fixed |
| P9-04 | Low/Medium | Batch cancellation left processing items non-retryable | Fixed |
| P9-05 | Low | OptionField accessible labels were missing/ambiguous | Fixed |
| P9-06 | Low | Faint text failed WCAG AA contrast | Fixed |
| P9-07 | Low | Light accent on accent-soft failed contrast | Fixed |
| P9-08 | Low | Dark primary button text failed contrast | Fixed |
| P9-09 | Low | Dark theme flashed light before hydration | Fixed |
| P9-10 | Low | Mobile navigation modal had no keyboard containment | Fixed |
| P9-11 | Low | Search modal had no focus trap/restoration | Fixed |
| P9-12 | Medium | API accepted a spoofed Host header | Fixed |
| P9-13 | Test-only | Accessibility group labels made two existing test locators ambiguous | Fixed |

No Critical or High defect was confirmed. No data-loss or document-corruption
defect was confirmed.

---

## 2. Detailed records

### P9-01 — Orphan output directories survived API restarts

- **Observed:** 28 `apos-conv-out-*` and `apos-sec-out-*` directories were left
  in the OS temp root after earlier runs. The job registry is in memory, so a
  restart lost all references and the files could remain indefinitely.
- **Root cause:** No startup or periodic sweep for output directories not
  referenced by the current process.
- **Impact:** Temporary generated documents could remain on disk and consume
  storage. This is a privacy and reliability issue, not a remote file-read
  path.
- **Change:** Added `JobStore.cleanup_orphan_directories(root,
  older_than_seconds=3600)`. It removes only APOS output-prefix directories,
  skips directories referenced by active jobs, and skips directories newer than
  the cutoff. Called at API startup and in the 60-second cleanup loop.
- **Files:** `apps/apos-api/app/conversion/jobs.py`,
  `apps/apos-api/app/main.py`.
- **Regression:** `test_orphan_output_directories_are_reaped` — verifies old
  directories are removed, recent/unrelated/active directories are preserved.
- **Verification:** API suite 44/44; restart removed 12 directories older than
  the cutoff and preserved 16 newer directories.

### P9-02 — PDF Inspector had no page/resource caps

- **Observed:** The Inspector walked every page, font, image and metadata value
  without a product cap.
- **Root cause:** The inspector parsed the whole document before any bounded
  output policy.
- **Impact:** A large or hostile PDF could cause excessive CPU/memory use and a
  very large JSON response.
- **Change:** Added caps: 300 pages, 500 fonts, 1,000 images, 2,000-character
  metadata values. Truncation warnings are returned where output is capped.
- **Files:** `apps/apos-api/app/inspect/pdf_inspector.py`.
- **Regression:** `test_inspector_enforces_page_limit` and the Phase 8 Inspector
  checks.
- **Verification:** 301-page PDF returns `page-limit`; normal form PDF still
  reports forms/structure without document text.

### P9-03 — Inspector page-limit error was mislabeled

- **Observed:** `ConversionError("page-limit")` was caught by a broad
  `except Exception` and re-labeled `invalid-pdf`.
- **Root cause:** The broad exception handler did not re-raise
  `ConversionError`.
- **Change:** Added `except ConversionError: raise` before the generic handler.
- **File:** `apps/apos-api/app/inspect/pdf_inspector.py`.
- **Regression:** `test_inspector_enforces_page_limit` asserts the exact code
  `page-limit`.
- **Verification:** API suite 44/44.

### P9-04 — Batch cancellation left processing items non-retryable

- **Observed:** After cancel, items marked `processing` stayed in that state.
  The Convert button requires a `pending` item, so a cancelled queue could not
  be re-run. Adding files during a run was also still possible.
- **Root cause:** Cancel only aborted the controller and set `running=false`; it
  did not normalize queue status. The dropzone/label was not disabled while
  running.
- **Change:** Cancelled/processing items return to `pending`; the catch path also
  normalizes interrupted items; "Add files" is visually disabled and its handler
  refuses new files while running.
- **File:** `apps/apos-web/src/features/automation-studio/BatchConvertTool.tsx`.
- **Regression:** Phase 8 now includes a 20-file cancellation scenario:
  cancellation yields 20 pending / 0 processing, the Convert button is enabled,
  and re-running converts all 20. Phase 8 is now 123/123.
- **Verification:** `npm run test:phase8` 123/123.

### P9-05 — OptionField accessible labels were missing/ambiguous

- **Observed:** Several option fields rendered a visible label but no programmatic
  label for the native control. The first fix added a labeled group to every
  field; this duplicated the label for single controls and broke two existing
  test locators.
- **Change:** Direct native `input`, `select` and `textarea` children receive an
  `aria-label`. A `role="group"` wrapper is used only when a field contains more
  than one control. Single controls retain one unambiguous label.
- **File:** `apps/apos-web/src/components/conversion/ConversionOptions.tsx`.
- **Regression:** Phase 9 route audit checks visible inputs/selects/textareas
  for accessible labels; Phase 4 and Phase 7 full suites pass.
- **Verification:** Route audit 58/58; Phase 4 175/175; Phase 7 139/139.

### P9-06 — Faint text failed contrast

- **Measured:** Light `#85858f` on white 3.65:1 and on surface-2 3.50:1; dark
  `#74747e` on dark backgrounds 4.08–4.33:1.
- **Change:** Light `--text-faint` to `#6c6c76`; dark to `#868690`.
- **File:** `apps/apos-web/src/styles/index.css`.
- **Regression:** `phase9-responsive-a11y.mjs` measures actual rendered text
  contrast on every audited page in light and dark themes.
- **Verification:** 118/118 contrast pages passed.

### P9-07 — Light accent on accent-soft failed contrast

- **Measured:** `#d81f2a` on `#fdecec` = 4.43:1.
- **Change:** Light `--accent` to `#cf1c27`.
- **Verification:** Active navigation, filter pills and badges pass; 118/118
  contrast pages passed.

### P9-08 — Dark primary button text failed contrast

- **Measured:** White on dark accent `#ef3b45` = 3.90:1.
- **Change:** Dark `--accent-contrast` to `#0a0a0b` (approximately 5.07:1 on the
  dark accent).
- **Verification:** Primary buttons and selected states pass contrast checks.

### P9-09 — Dark theme flashed light before hydration

- **Observed:** `data-theme="system"` and no `dark` class were present in the
  initial HTML; the stored theme was applied only after React mounted.
- **Change:** Added `apps/apos-web/public/theme-init.js`, loaded synchronously
  in `index.html` before the app module. It validates the stored mode and applies
  the dark class and color-scheme before first paint.
- **Verification:** Theme checks 177/177; contrast checks stable.

### P9-10 — Mobile navigation modal had no keyboard containment

- **Observed:** `role="dialog"` and `aria-modal="true"` were present, but focus
  did not move into the drawer, Tab could leave it, Escape did nothing, and
  focus was not restored.
- **Change:** Focus moves to the close button; Tab/Shift+Tab cycle within the
  drawer; Escape closes and restores focus to the menu trigger. The close button
  also restores focus.
- **File:** `apps/apos-web/src/components/layout/AppShell.tsx`.
- **Regression:** `phase9-responsive-a11y.mjs` opens the drawer with the
  keyboard and asserts focus-in-dialog, focusable content and focus return.
- **Verification:** Keyboard checks 2/2.

### P9-11 — Search modal had no focus trap/restoration

- **Change:** Added focus trap, Escape handling, previous-focus restoration and
  existing arrow/Enter navigation.
- **File:** `apps/apos-web/src/components/layout/SearchDialog.tsx`.
- **Regression:** Search-dialog keyboard check in the Phase 9 audit.
- **Verification:** Keyboard checks 2/2.

### P9-12 — API accepted a spoofed Host header

- **Observed:** `Host: evil.example` returned HTTP 200 from
  `/api/health`.
- **Impact:** DNS-rebinding requests could reach the loopback API with an
  attacker-controlled host. The API remains loopback-only, but the host boundary
  should still be validated.
- **Change:** Added `TrustedHostMiddleware` with loopback/test hosts and an
  optional `APOS_ALLOWED_HOSTS` environment override for a future reverse proxy.
- **File:** `apps/apos-api/app/main.py`.
- **Regression:** `test_spoofed_host_header_is_rejected` — normal host 200;
  `evil.example` 400.
- **Verification:** Security probes pass; curl confirms 400.

### P9-13 — Test locator ambiguity after accessibility change

- **Observed:** Phase 4 Markdown to PDF and Phase 7 Image Resize failed because
  `getByLabel("Header text")` / `getByLabel("Scale percentage")` matched both the
  new group and the input.
- **Root cause:** The initial OptionField group wrapper duplicated the label for
  single controls.
- **Change:** P9-05 fixed the component; no test was removed or weakened.
- **Verification:** Phase 4 175/175, Phase 7 139/139.

---

## 3. Changes not made

The following were deliberately not changed:

- `compress-pdf`: no implementation was added; Phase 9 is not a feature phase.
- `translate-document`: no fake translation or unapproved provider was added.
- `office-to-pdf`: LibreOffice was not installed and the tool was not promoted.
- Production hosting, DNS, TLS, certificates and deployment configuration were
  not changed.
- Dependency versions were not upgraded without a demonstrated need.
- Product limits were not raised to make stress tests pass.

---

## 4. Final state

All confirmed defects in Phase 9 scope have remediation records and regression
coverage. No critical or high security issue remains open. Production-only gaps
(browser security headers, dev endpoint gating, authenticated public exposure)
are recorded in the production-readiness report rather than hidden.
