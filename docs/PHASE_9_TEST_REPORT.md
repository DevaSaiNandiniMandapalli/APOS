# APOS Phase 9 — Test Report

**Date:** 22–23 November 2026  
**Result:** All APOS-owned suites passed after remediation. The only remaining skip is the Parchment static-file dependency check; deployment and hardware-specific checks remain unverified as documented.

---

## 1. Exact test totals

| Suite | Command | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| Unit tests | `npm run test:unit` | 68 | 0 | 0 | 10 test files |
| API/pytest | `npm run test:api` | 44 | 0 | 0 | Includes new Phase 9 tests |
| Phase 3 tools | `npm run test:tools` | 138 | 0 | 0 | PDF essentials + utility |
| Phase 3 security | `npm run test:security` | 3 | 0 | 0 | Browser-local network isolation |
| Phase 4 tools | `npm run test:conversion` | 175 | 0 | 0 | Conversion, images, Markdown, responsive |
| Phase 4 security | `npm run test:conversion:security` | 13 | 0 | 0 | Local-service disclosure and no external upload |
| Phase 5 tools | `npm run test:editor` | 152 | 0 | 0 | Editor/organizer |
| Phase 5 security | `npm run test:editor:security` | 24 | 0 | 0 | Browser-local disclosure/network |
| Phase 6 tools | `npm run test:phase6` | 121 | 0 | 0 | Security, repair, OCR |
| Phase 7 tools | `npm run test:phase7` | 139 | 0 | 0 | Image/document/spreadsheet/presentation |
| Phase 8 tools | `npm run test:phase8` | 123 | 0 | 0 | Includes new cancellation regression |
| Phase 9 route/accessibility | `npm run test:phase9:routes` | 58 | 0 | 0 | 41 tools, 2 planned specs, 15 studios |
| Phase 9 responsive/accessibility | `npm run test:phase9:a11y` | 708 layout, 177 theme, 118 contrast, 2 keyboard | 0 | 0 | 59 pages × 9 viewports; themes/contrast |
| Phase 9 network | `npm run test:phase9:network` | 41 routes + 8 operations | 0 | 0 | 0 external requests |
| Phase 9 security probes | `npm run test:phase9:security` | 16 | 0 | 0 | 1 production header gap documented |
| Phase 9 performance/stress | `npm run test:phase9:performance` | 9 | 0 | 0 | 20 batch, 100 compare, 300 JSON, 25 OCR, office, concurrency |
| Browser regression | `npm run verify:browser` | 84 APOS + 7 Parchment | 0 | 0 | Responsive, dashboard, themes, Parchment |
| Main verification | `npm run verify` | 292 | 0 | 1 | Parchment static dependency check |
| TypeScript | `npm run typecheck` | Pass | 0 | 0 | No diagnostics |
| Production build | `npm run build` | Pass | 0 | 0 | Vite build succeeded; chunk-size warning only |

### Dependency checks

| Command | Result |
| --- | --- |
| `npm audit` | 0 vulnerabilities |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `pip check` | No broken requirements |
| `pip-audit -r apps/apos-api/requirements.txt` | No known vulnerabilities |

---

## 2. Test evidence files

| Evidence | Path |
| --- | --- |
| Main verification | `docs/verification/verify-results.json` (292/293; 1 intentional Parchment skip) |
| Phase 3 tools | `docs/verification/phase3-tools-results.json` |
| Phase 3 security | `docs/verification/phase3-security-results.json` |
| Phase 4 tools | `docs/verification/phase4-tools-results.json` |
| Phase 4 security | `docs/verification/phase4-security-results.json` |
| Phase 5 tools | `docs/verification/phase5-tools-results.json` |
| Phase 5 security | `docs/verification/phase5-security-results.json` |
| Phase 6 | `docs/verification/phase6-tools-results.json` |
| Phase 7 | `docs/verification/phase7-tools-results.json` |
| Phase 8 | `docs/verification/phase8-tools-results.json` |
| Route audit | `docs/verification/phase9-route-audit.json` |
| Responsive/accessibility | `docs/verification/phase9-responsive-a11y.json` |
| Network/privacy | `docs/verification/phase9-network-audit.json` |
| Security probes | `docs/verification/phase9-security-probes.json` |
| Performance/stress | `docs/verification/phase9-performance.json` |
| Browser regression | `docs/verification/responsive-results.json`, `docs/verification/parchment-browser-results.json` |
| npm SBOM | `docs/verification/apos-sbom.cdx.json` |
| Python licenses | `docs/verification/phase9-python-licenses.json` |

---

## 3. Warnings observed

| Warning | Context | Assessment |
| --- | --- | --- |
| Starlette TestClient `httpx` deprecation | pytest startup | Test-only; no runtime failure |
| pyHanko OS trust-list deprecation | Signing tests | Trust-root configuration review needed before production signing |
| `oscrypto` `datetime.utcnow()` deprecation | Certificate tests | Upstream maintenance warning; signing tests pass |
| Vite chunk >500 kB | Production build | `markdown-to-pdf` ~1.83 MB and PDF.js worker ~1.27 MB; lazy tool assets |
| PDF to Excel expected 422 | No-tables test | Recorded as a console network error but intentionally handled by the test |

Warnings were not suppressed or removed.

---

## 4. Test failures fixed during Phase 9

| Failure | Cause | Resolution |
| --- | --- | --- |
| `test_inspector_enforces_page_limit` expected `page-limit`, got `invalid-pdf` | Broad exception handler swallowed `ConversionError` | Re-raised `ConversionError`; API 44/44 |
| Phase 4 Markdown to PDF `getByLabel("Header text")` matched two elements | New OptionField group duplicated single-control label | Group only for multi-control fields; Phase 4 175/175 |
| Phase 7 Image Resize `getByLabel("Scale percentage")` matched two elements | Same OptionField issue | Phase 7 139/139 |
| Phase 8 cancellation regression initially waited for wrong copy | UI surfaces "Batch conversion was cancelled." from the error panel | Test waits for both copy variants; Phase 8 123/123 |

No failure was hidden, skipped or deleted.

---

## 5. Skipped and blocked

- Main `verify` skip: `Parchment: dependencies installed` — static files, no
  package manager.
- Six upstream mobile home-page file-input checks are intentionally skipped
  because the acquired home pages have no file input.
- Office to PDF is Conditional, not skipped.
- Compress PDF and Translate Document are Planned, not passed.
- Real iOS/Android, Firefox/WebKit, screen readers, production TLS/DNS and long
  soak tests are unverified.

See `docs/PHASE_9_SKIPPED_TEST_REGISTER.md` for the full register.

---

## 6. Regression conclusion

All executed APOS-owned tests passed. The 43-tool/15-studio registry remains
unchanged. The product build and typecheck succeed. Remaining unverified areas
are environmental or deployment-specific and are not represented as passes.
