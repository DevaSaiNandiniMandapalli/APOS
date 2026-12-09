# APOS Release Regression Report

**Date:** 25 November 2026  
**Mission:** APOS-OWNER-ACCEPTANCE-2026  
**Build:** Local Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Scope:** Current regression, build, P3.2A, accessibility, security and stale-harness repair  
**Rule:** Current results are separate from historical baselines. No test assertion was weakened.

---

## 1. Executive summary

| Check | Current result | Status |
| --- | ---: | --- |
| TypeScript typecheck | PASS | PASS |
| Production build | PASS — 15.64 s | PASS with chunk warnings |
| Unit | **148/148** | PASS |
| API | **77/77** | PASS |
| P3.2A E2E | **33/33** | PASS |
| P3.2A independent audit | **36/36 VERIFIED** | PASS |
| P1.1–P1.5 | 23/23, 24/24, 64/64, 57/57, 18/18 | PASS |
| Phase 3–8 | 138/138, 175/175, 152/152, 121/121, 139/139, 123/123 | PASS |
| Routes | **70/70** | PASS |
| Responsive/accessibility | 828/828 layout; 207/207 theme; 138/138 contrast; 2/2 keyboard | PASS |
| Network | 51/51 routes; 8/8 operations; 0 external | PASS |
| Phase 3/4/5 security | 3/3; 13/13; 24/24 | PASS |
| Phase 9 security probes | **17/17** | PASS |
| Phase 10 production | **27/27** | PASS |
| Phase 10 performance | PASS | PASS |
| npm audit | 0 known | PASS |
| pip-audit | No known | PASS |
| Docker health | Healthy | PASS |
| Live APOS | HTTP 200 | PASS |

**The owner-reported PDF-to-Word defect (BUG-001) was found and fixed; no other product functional failure was found.** Three stale test harnesses were repaired. The only application-source change is the targeted PDF-to-Word backend fix.

---

## 2. Test harness stabilization

### 2.1 STAB-01 — Phase 10 hardcoded 40-tool count

**Problem:** `phase10-production-check.mjs` expected `"40 tools available"`. The current product correctly displays `"50 tools available"`.

**Prior evidence:** Official run **26/27** with “production overview copy accurate” failing.

**Fix (test-only):**
- Read `apps/apos-web/src/lib/tools.ts`.
- Count `status: "available"` entries.
- Use that count in the overview assertion and record message.

**Current evidence:** Official run **27/27** (25 November 2026, 14:54 UTC).

**Changed file:** `scripts/verification/phase10-production-check.mjs`

### 2.2 STAB-02 — Phase 4 security hardcoded port 5173

**Problem:** `phase4-security-check.mjs` hardcoded `http://127.0.0.1:5173`, so it could not test the Docker build at `:8080`.

**Prior evidence:** Official run **10/11** with a target/disabled-control failure.

**Fix (test-only):**
- `const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:5173";`

**Current evidence:** Official run against `:8080` **13/13** (14:53 UTC), including local-service disclosure, local-only endpoints, no external origins and token scoping.

**Changed file:** `scripts/verification/phase4-security-check.mjs`

### 2.3 STAB-03 — Phase 9 probe hardcoded ports / stale detail

**Problem:** `phase9-security-probes.mjs` hardcoded API `8000` and web `5173`, and its header detail still said “Vite dev server” even when testing the production origin.

**Prior evidence:** 16/17 with one development-header gap.

**Fix (test-only):**
- `APOS_API_URL` and `APOS_BASE_URL` environment overrides.
- Neutral header detail: “headers observed on the tested APOS origin”.

**Current evidence:** **17/17**, 0 gaps, 0 failures (14:56 UTC), using API on isolated `:8010` and web `:8080`.

**Changed file:** `scripts/verification/phase9-security-probes.mjs`

### 2.4 No assertion weakening

The fixes changed **how the test locates the expected value/target**, not the pass criteria:

- Phase 10 still requires the current available count and no stale Phase 5 claim.
- Phase 4 still requires the same security behaviors.
- Phase 9 still requires all headers and probes; production origin now supplies them.

The harness fixes changed only test targets/expectations. The separate BUG-001 fix changed the PDF-to-Word converter to correct real output; no test assertion was weakened.

---

## 3. Current results detail

### 3.1 Build and unit

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS in **15.64 s** |
| `markdown-to-pdf` chunk | 1,831.26 kB (829.83 kB gzip) |
| `pdfjs` chunk | 500.17 kB (149.80 kB gzip) |
| `index` chunk | 446.29 kB (127.61 kB gzip) |
| Unit | **148/148**, 17 files |
| API | **77/77**, 17.48 s |

### 3.2 P1 regression

| Suite | Current | Evidence |
| --- | ---: | --- |
| P1.1 page operations | 23/23 | 14:28 UTC |
| P1.2 Compress PDF | 24/24 | 14:28 UTC |
| P1.3 PDF Forms | 64/64 | 14:29 UTC |
| P1.4 Secure Redact | 57/57 | 14:30 UTC |
| P1.5 Document Passport | 18/18 | 14:30 UTC |

### 3.3 Phase 3–8 regression

| Suite | Current | Time |
| --- | ---: | --- |
| Phase 3 | 138/138 | 14:31 UTC |
| Phase 4 | 175/175 | 14:33 UTC |
| Phase 5 | 152/152 | 14:34 UTC |
| Phase 6 | 121/121 | 14:36 UTC |
| Phase 7 | 139/139 | 14:38 UTC |
| Phase 8 | 123/123 | 14:41 UTC — development environment |

Phase 8 used the documented development environment (`Vite 5178`, API `8002`) because API Playground assertions require development-only endpoints. The temporary config was removed and both ports stopped after the run. Production correctly hides those endpoints.

### 3.4 P3.2A

| Check | Current |
| --- | ---: |
| E2E | **33/33** |
| Independent audit | **36/36 VERIFIED** |
| Report recall | 1.0 |
| Report table cells | 28/28 |
| Table fixture cells | 37/37 |
| Lists recall | 1.0 |
| Unicode recall | 1.0 |
| 3 pages | 348 ms |
| 20 pages | 406 ms |
| 300 pages | 1,268 ms |
| 51 MB rejection | PASS |
| 301-page rejection | PASS |
| Cancellation | PASS |
| Network | 0 external; no API upload |
| Source preservation | 18/18 audited files unchanged |
| None-marker mode | No comments/visible markers (current audit) |

Independent JSON evidence: `.apos/p3_2-independent-report.json`, `-lists.json`, `-unicode.json`, `-table.json`.

### 3.5 Phase 9

| Check | Current |
| --- | ---: |
| Routes | **70/70** |
| Layout | **828/828** |
| Themes | **207/207** |
| Contrast | **138/138** |
| Keyboard | **2/2** |
| Network routes | **51/51** |
| Network operations | **8/8** |
| External requests | **0** |
| Static findings | **0** |

### 3.6 Security

| Suite | Current |
| --- | ---: |
| Phase 3 | 3/3 |
| Phase 4 | 13/13 |
| Phase 5 | 24/24 |
| Phase 9 probes | 17/17 |
| Phase 10 headers | PASS |
| Phase 10 smoke | 27/27 |

### 3.7 Production performance

| Metric | Current |
| --- | ---: |
| Frontend first byte | **131 ms** |
| Health count | 50 |
| Health p50 / p95 | **5 / 6 ms** |
| Sequential Word→PDF | **254 / 125 / 110 ms** |
| Four concurrent | **782 ms wall** |
| All conversions valid | Yes |
| Temp output dirs before/after | **0 / 0** |
| API memory | 190.4 MiB / 2 GiB |
| Web memory | 13.5 MiB / 256 MiB |

---

## 3.10 PDF-to-Word strip-form defect regression (BUG-001)

Owner-reported defect: a resume PDF produced a 27-page DOCX with repeated text. Root cause: the PDF contains 36 clipped Form XObjects, each drawing the same full-page text layer. The converter now detects this pattern, reads the shared base form once, and reconstructs visible lines/paragraphs.

| Check | Result |
| --- | --- |
| New regression test | PASS |
| API suite | **77/77** |
| Phase 4 conversion | **175/175** |
| Actual UI DOCX | 1 section; 51 paragraphs; 575 words; 1 image; 2 Word-rendered pages |
| Repeated name/email/phone tokens | 1 each |
| Normal PDF regression | PASS |

Changed files:

- `apps/apos-api/app/conversion/pdf_common.py`
- `apps/apos-api/tests/test_converters.py`

The owner must still visually/editorially verify the corrected DOCX.

---

## 4. Historical comparison

| Baseline | Historical | Current |
| --- | ---: | ---: |
| Unit | 148/148 | 148/148 |
| API | 77/77 | 77/77 |
| P3.2A E2E | 33/33 | 33/33 |
| P3.2A audit | 36/36 | 36/36 |
| P1.1–P1.5 | 23/24/64/57/18 | 23/24/64/57/18 |
| Phase 3–8 | 138/175/152/121/139/123 | 138/175/152/121/139/123 |
| Routes | 70/70 (prior mission) | 70/70 |
| Phase 10 official | 26/27 (stale harness) | **27/27 fixed** |
| Phase 4 security official | 10/11 (stale target) | **13/13 fixed** |
| Phase 9 probes | 16/17 (dev header gap) | **17/17** |
| Production first byte | 150 ms | **131 ms** |
| Health p50/p95 | 5/7 ms | **5/6 ms** |
| Sequential conversion | 321/114/103 ms | **254/125/110 ms** |
| Four concurrent | 568 ms | **782 ms** |

Performance variation is expected on local hardware; no improvement is claimed. Historical results remain historical.

---

## 5. Environment

| Item | Value |
| --- | --- |
| OS | Windows 11 Home Single Language, build 10.0.26300 |
| CPU | AMD Ryzen 5 5625U, 6C/12T |
| RAM | 7.3 GB |
| Node | v24.21.0 |
| Python | 3.12.10 |
| Browser automation | Playwright Edge/Chromium headless |
| Docker | web/API healthy; API internal only |
| Local URL | `http://127.0.0.1:8080` |

---

## 6. Coverage gaps

| Gap | Status | Effect |
| --- | --- | --- |
| Owner manual acceptance | NOT STARTED | Required release gate |
| Firefox automation | NOT CURRENT | Owner must test Firefox manually |
| Phase 9 all-scenario performance | NOT RUN | Timed out previously; targeted measurements used |
| Per-tool cancellation | PARTIAL | Fully verified for P3.2A only |
| Per-tool independent parser | PARTIAL | Strong for 10 tools; uneven elsewhere |
| 20-file batch throughput | NOT CURRENT | Functional batch tests pass |
| Public load/security test | NOT PERFORMED | Public deployment not authorized |
| Restore/rollback on target host | NOT PERFORMED | Public launch gate |

---

## 7. Changed files

BUG-001 application fix:

- `apps/apos-api/app/conversion/pdf_common.py`
- `apps/apos-api/tests/test_converters.py`

Test-only harness repairs:

- `scripts/verification/phase10-production-check.mjs`
- `scripts/verification/phase4-security-check.mjs`
- `scripts/verification/phase9-security-probes.mjs`

No dependency, tool status, acquired repository, Git, license, notices/SBOM, live APOS or infrastructure was changed. The only application-source change is the targeted PDF-to-Word strip-form fallback.

---

## 8. Conclusion

**Current regression: PASS.**  
**Stale harnesses: FIXED with stronger/current evidence.**  
**Product functional failures: 0.**  
**Owner acceptance: NOT STARTED.**  
**Public launch: NOT AUTHORIZED.**

The build is stable for owner acceptance testing. Regression evidence supports release stabilization, not public launch.
