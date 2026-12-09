# APOS Master Test and Regression Report

**Date:** 25 November 2026  
**Scope:** Current automated verification of the 55-tool local build  
**Build:** `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Rule:** Current results are separated from historical results. No test result was fabricated or upgraded.

> **Release-stabilization revalidation (25 November 2026):** the Phase 4 and Phase 10 harnesses have since been repaired test-only. Current official results are Phase 4 **13/13** and Phase 10 **27/27**. See `docs/APOS_RELEASE_REGRESSION_REPORT.md` and `docs/APOS_RELEASE_STABILIZATION_FINAL_REPORT.md`.

---

## 1. Executive summary

| Suite | Current result | Status |
| --- | ---: | --- |
| TypeScript typecheck | PASS | PASS |
| Production build | PASS (chunk warnings) | PASS with performance warning |
| Unit tests | **148/148** | PASS |
| API tests | **75/75** | PASS |
| P3.2A Docker E2E | **33/33** | PASS |
| P3.2A independent audit | **36/36 VERIFIED** | PASS |
| P1.1 page operations | **23/23** | PASS |
| P1.2 Compress PDF | **24/24** | PASS |
| P1.3 PDF Forms | **64/64** | PASS |
| P1.4 Secure Redact | **57/57** | PASS |
| P1.5 Document Passport | **18/18** | PASS |
| Phase 3 PDF tools | **138/138** | PASS |
| Phase 4 conversion | **175/175** | PASS |
| Phase 5 editor/organizer | **152/152** | PASS |
| Phase 6 security/repair/OCR | **121/121** | PASS |
| Phase 7 image/document/Office | **139/139** | PASS |
| Phase 8 AI/automation/utility/developer | **123/123** | PASS |
| Phase 9 routes | **70/70** | PASS |
| Phase 9 responsive/accessibility | **828/828 layout, 207/207 theme, 138/138 contrast, 2/2 keyboard** | PASS |
| Phase 9 network privacy | **51/51 routes, 8/8 operations, 0 external** | PASS |
| Phase 3 security | **3/3** | PASS |
| Phase 4 security | Official **10/11** (stale port); audit copy **13/13** | PASS on audit copy; harness defect |
| Phase 5 security | **24/24** | PASS |
| Phase 9 API security probes | **16/17 pass, 1 dev-header gap, 0 fail** | PASS with expected dev gap |
| Phase 10 production smoke | Official **26/27** (stale 40-tool assertion); audit copy **27/27** | PASS on audit copy; harness defect |
| Phase 10 production performance | PASS | See performance report |
| npm audit (production) | 0 known vulnerabilities | PASS |
| pip-audit (local) | No known vulnerabilities | PASS |

**Overall:** All product-functional suites pass. Two official harnesses produce false failures because they encode pre-P3.2A expectations. No product regression was found.

---

## 2. Commands run

```powershell
npm run typecheck
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -o addopts="" -q

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:pdf-to-markdown
npm run test:page-ops
npm run test:compress-pdf
npm run test:pdf-forms
npm run test:redact-pdf
npm run test:document-passport
npm run test:tools
npm run test:conversion
npm run test:editor
npm run test:phase6
npm run test:phase7
npm run test:phase8           # development environment, see §6
npm run test:phase9:routes
npm run test:phase9:a11y
npm run test:phase9:network
npm run test:security
npm run test:conversion:security
npm run test:editor:security
npm run test:phase10:production
npm run test:phase10:performance
npm run build
npm audit --omit=dev
.\apps\apos-api\.venv\Scripts\python.exe -m pip_audit --local
```

---

## 3. Current results detail

### 3.1 Typecheck and build

| Check | Result |
| --- | --- |
| `tsc -b --noEmit` | **PASS** |
| Production Vite build | **PASS in 17.85 s** |
| Chunk warnings | `markdown-to-pdf` 1,831.26 kB; `pdfjs` 500.17 kB; `index` 446.29 kB |

Chunk warnings are a performance concern, not a build failure. No bundler change was made.

### 3.2 Unit tests

- **148/148 tests passed**, 17 files.
- Includes 18 P3.2A tests and the dormant AI provider-contract tests.
- No skipped/failed tests in the current run.

### 3.3 API tests

- **75/75 passed in 19.61 s.**
- Coverage includes:
  - health/capabilities/readiness;
  - conversion lifecycle and download single-use;
  - PDF-to-Word/Excel/PowerPoint/Office conditional;
  - filename traversal sanitization;
  - CORS;
  - page operations (delete/duplicate/add blank/compress);
  - forms inspect/fill and unsupported fields;
  - passport match/mismatch/tampered schema;
  - security protect/unlock/repair/optimize/flatten/sign/verify;
  - redaction image-only/forms/annotations/rotated/metadata;
  - inspector structure/forms/encryption/page limits;
  - production dev-route/docs disablement;
  - spoofed Host rejection;
  - orphan output cleanup.

### 3.4 P3.2A

| Check | Current result |
| --- | --- |
| Docker E2E | **33/33** |
| Independent audit | **36/36 VERIFIED** |
| Unit tests | 18/18 within the 148 |
| Independent recall | 1.0 on tested fixtures |
| Table cells | 28/28 report; 37/37 table fixture |
| 300-page conversion | 891 ms official; 707 ms audit |
| Network | 0 external origins; no document API request |
| Source preservation | 18 audited files unchanged |

The independent audit is an automated/read-only acceptance audit, **not** owner manual acceptance.

### 3.5 P1.1–P1.5

| Suite | Current | Key evidence |
| --- | ---: | --- |
| P1.1 page operations | 23/23 | delete/duplicate/blank/compress; source hashes; mobile |
| P1.2 Compress PDF | 24/24 | measured sizes; content integrity; encrypted rejection |
| P1.3 PDF Forms | 64/64 | all field types; fill/create/edit; XFA/unsupported; mobile |
| P1.4 Secure Redact | 57/57 | image-only; text/forms/annotations removed; rotated; metadata |
| P1.5 Document Passport | 18/18 | match/mismatch/tampered schema; no upload |

### 3.6 Phase 3–8

| Suite | Current | Notes |
| --- | ---: | --- |
| Phase 3 | 138/138 | 6 browser-local PDF tools; reopen/source checks; mobile |
| Phase 4 | 175/175 | conversion tools; outputs reopened; security separately |
| Phase 5 | 152/152 | editor/organizer; undo/redo; reopen |
| Phase 6 | 121/121 | security/repair/OCR; local service and browser |
| Phase 7 | 139/139 | image/document/spreadsheet/presentation |
| Phase 8 | 123/123 | AI summary/automation/utility/developer; dev environment |

Phase 8 was run in the documented development environment (`Vite 5178`, API `8002`) because the API Playground assertions require development-only endpoints. The production build correctly hides those endpoints. The temporary config was removed after the run.

### 3.7 Phase 9

| Check | Current |
| --- | ---: |
| Routes | **70/70** |
| Layout | **828/828** |
| Themes | **207/207** |
| Contrast | **138/138 pages** |
| Keyboard | **2/2** |
| Network routes | **51/51** |
| Network operations | **8/8** |
| External requests | **0** |
| Static suspicious findings | **0** |

### 3.8 Phase 10

| Check | Current |
| --- | ---: |
| Production smoke (official) | **26/27** |
| Production smoke (corrected audit copy) | **27/27** |
| First byte | 150 ms |
| Health p50/p95 | 5/7 ms |
| Sequential conversion | 321/114/103 ms |
| 4 concurrent | 568 ms wall; all valid |

### 3.9 Security suites

| Suite | Current | Notes |
| --- | ---: | --- |
| Phase 3 security | 3/3 | browser-local no-upload; no external; no script execution |
| Phase 4 security (official) | 10/11 | hardcoded `:5173`; audit copy 13/13 on `:8080` |
| Phase 5 security | 24/24 | editor/organizer no-script/no-upload checks |
| Phase 9 API probes | 16 pass / 1 gap / 0 fail | Gap is Vite dev headers; production headers verified separately |

---

## 4. Failures and root causes

### 4.1 Official Phase 10: “production overview copy accurate” (1 failure)

- **Observed:** 26/27; failure detail “40-tool status and no stale Phase 5 claim”.
- **Root cause:** The script hardcodes `homeCopy.includes("40 tools available")`. The product correctly displays **“50 tools available”** after P3.2A.
- **Product defect?** No. The rendered copy is accurate for the current registry.
- **Resolution:** Audit copy `.apos/phase10-production-check-audit.mjs` replaces only the count expectation; **27/27 pass**.
- **Action:** Test maintenance is recommended, but the official script was not modified during this mission.

### 4.2 Official Phase 4 security: 10/11

- **Observed:** 10/11 with a timeout/disabled-button failure.
- **Root cause:** `phase4-security-check.mjs` hardcodes `http://127.0.0.1:5173`, which is not the Docker production target. The failed check is a harness target/configuration issue, not a product security failure.
- **Resolution:** Audit copy `.apos/phase4-security-8080.mjs` targets `:8080`; **13/13 pass**, including local-service disclosure, local-only conversion endpoints, no external origins and path-scoped download token.
- **Action:** Test maintenance recommended; official script not modified.

### 4.3 Phase 9 performance timeout

- **Observed:** `npm run test:phase9:performance` did not complete within a 40-minute timeout.
- **Root cause:** The all-scenario suite runs multiple slow browser/API scenarios sequentially; no partial result was written because the process was terminated.
- **Product defect?** Not established. The old `phase9-performance.json` (22 November 2026) remains historical.
- **Resolution:** Current targeted performance probes were run instead; the timeout is recorded as an audit limitation.

### 4.4 Phase 9 API probe development-header gap

- **Observed:** 16/17 pass; one `gap` for missing CSP/X-CTO/Referrer/Frame on the Vite dev origin.
- **Root cause:** Vite dev server does not send production security headers; production nginx does.
- **Resolution:** Phase 10 production check verifies the headers on `:8080`; audit copy of Phase 10 passes 27/27.

### 4.5 Local port 8000 conflict

- **Observed:** `127.0.0.1:8000` is occupied by an unrelated CTF service; `8001` is also occupied.
- **Root cause:** Local environment, not APOS.
- **Resolution:** API security probes were run against an isolated current API instance on a free port with fixed fixture root. No unknown process was killed.

---

## 5. Current versus historical results

### Current (25 November 2026)

- Unit **148/148**.
- API **75/75**.
- P3.2A **33/33**; audit **36/36**.
- P1 **23/24/64/57/18**.
- Phase 3–8 **138/175/152/121/139/123**.
- Phase 9 routes **70/70**; a11y **828/207/138/2**; network **51/51 + 8/8**.
- Phase 10 corrected **27/27**; performance current.

### Historical (preserved, not current)

- README Phase 10 snapshot: unit **68/68**, API **46/46**.
- Master final report historical: unit **130/130**.
- Phase 10 production smoke 23 November 2026: **27/27**.
- Phase 9 performance 23 November 2026: 9/9 scenarios.
- Phase 6/7/8 performance 22 November 2026.
- `verify-results.json` 23 November 2026: **304/305**, 1 intentional Parchment skip.
- `pdf-smoke-results.json` 22 November 2026: 38 pass, 2 blocked.

Historical results remain in the historical reports and in the pre-mission documentation backup. Some working evidence JSON files (`phase9-*`, `phase10-production-check.json`, `phase4-security-results.json`) were regenerated by the current runs; their pre-mission versions are preserved in:

```text
backups/2026-11-25_master-mission-preflight/docs.tar.gz
SHA-256: 0485283127550be73ef94b84099c645e9079ef36b0c9ceb74d3ec54875fb64b4
```

The current JSON is labeled current; historical claims are not taken from it without the date/scope above.

---

## 6. P3.2A independent verification

The independent verifier (`scripts/verification/p3_2-independent-verify.py`) uses pdfplumber/pypdf to compare source PDFs with generated Markdown:

| Fixture | Token recall | Table cells | Result |
| --- | ---: | ---: | --- |
| `phase4-report.pdf` | 1.0 | 28/28 | PASS |
| `p3_2-lists.pdf` | 1.0 | n/a | PASS |
| `phase4-unicode.pdf` | 1.0 | n/a | PASS |
| `phase4-table.pdf` | 1.0 | 37/37 | PASS |

The 36/36 audit additionally covers route, disclosure, preview safety, link sanitization, injection, columns, rotation, empty pages, header/footer, page range, cancellation, 300-page conversion, rejection cases and source preservation.

---

## 7. Coverage gaps and risks

| Gap | Severity | Consequence |
| --- | --- | --- |
| Owner manual acceptance not started | High (release gate) | Automated tests cannot prove acceptance/usability |
| Cancellation not uniformly tested | Medium | Server work may continue after client abort |
| Per-tool temp-cleanup error paths | Medium | Cleanup is tested globally/lifecycle, not every failure branch |
| Independent output verification uneven | Medium | Some conversions rely on browser reopen checks |
| Batch-scale/current 20-file performance | Medium | Capacity confidence limited |
| No fuzzing/penetration test | Medium | Parser/input edge cases may remain |
| No continuous SCA/SBOM | Medium | Dependency drift after audit |
| Stale harnesses | Medium | False failures reduce trust in test output |
| Public production tests | High (launch) | No public-edge/TLS/DNS/load test exists |

---

## 8. Test infrastructure assessment

Strong:

- Dedicated suites per feature area, not one shallow smoke test.
- Real fixtures and real output reopening.
- Source-hash preservation checks.
- Mobile/responsive and theme/contrast checks.
- Network egress audit.
- API lifecycle, validation and cleanup tests.
- Independent P3.2A verifier.

Weak:

- Hardcoded ports/counts in Phase 4/10 scripts.
- No central test-result manifest with build ID, image digest and environment.
- No scenario filtering for the Phase 9 performance suite.
- No CI pipeline/root Git, so results are manual and environment-dependent.
- No per-tool coverage matrix generated automatically from the registry.

---

## 9. Conclusion

**Current automated verification: PASS with documented harness defects and coverage gaps.**  
**Current regression status: no product regression found.**  
**Owner acceptance: NOT STARTED.**  
**Public launch testing: NOT PERFORMED / NOT AUTHORIZED.**

The build is suitable for owner manual acceptance. It is not yet supported by a production-grade CI, monitoring or public-load test regime.
