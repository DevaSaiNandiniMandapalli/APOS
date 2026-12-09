# APOS P1.2 — Test Report

**Date:** 24 November 2026  
**Scope:** Compress PDF  
**Environment:** Windows, Node 24, Python 3.12, Edge/Chromium, local Docker `http://127.0.0.1:8080`  
**Result:** All P1.2 tests passed; existing PDF suites passed; Phase 8 remains partially environment-gated.

---

## 1. Summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **84/84** |
| Compression unit tests | **4/4** |
| API tests (all) | **59/59** |
| Compression API tests | **3/3** |
| Compress browser E2E on local Docker | **24/24** |
| P1.1 page-ops E2E | **23/23** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **43 checks passed before dev-only API Playground aborted** |
| Local Docker health | **PASS** |
| Live APOS | **HTTP 200, untouched** |

---

## 2. Commands run

```powershell
npm run typecheck
npm run build
npm run test:unit
npm run test:api
node scripts/verification/p1_2-compress-check.mjs

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:page-ops
npm run test:editor
npm run test:tools
npm run test:conversion
npm run test:phase6
npm run test:phase7
npm run test:phase8
```

Existing suites use the `APOS_BASE_URL` override added in P1.1 so they can target the production-like local Docker URL. No assertions were weakened.

---

## 3. Unit tests

File: `apps/apos-web/src/core/pdf/compress-pdf.test.ts`

| Test | Result |
| --- | --- |
| Structural rewrite + measured summary | PASS |
| Page count, page dimensions, metadata title, page sizes | PASS |
| Source bytes unchanged | PASS |
| Invalid mode rejected | PASS |
| Malformed PDF rejected | PASS |

Result: **4/4 passed**.  
Full unit suite: **84/84 passed** (12 files).

---

## 4. API tests

File: `apps/apos-api/tests/test_page_ops.py`

| Test | Result |
| --- | --- |
| Capabilities include `compress-pdf` | PASS |
| Valid compression + real measurements | PASS |
| Output reopens with same page count/dimensions | PASS |
| Text-only and image-heavy input integrity | PASS |
| Larger/equal output reported honestly | PASS |
| Invalid mode rejected | PASS |
| Encrypted PDF rejected | PASS |

Result: **3/3 new tests passed**; full page-ops file **13/13**; full API suite **59/59**.

### Live local API smoke through nginx

For the synthetic image-heavy fixture, the structural-only API returned:

```text
originalBytes: 2555765
outputBytes:   2556294
bytesSaved:    -529
outputLarger:  true
noReduction:   true
```

This is expected: the API does **not** recompress images. It reports the real larger result rather than claiming success.

---

## 5. Browser E2E — Compress PDF

Script: `scripts/verification/p1_2-compress-check.mjs`  
Target: `http://127.0.0.1:8080`  
Report: `docs/verification/p1_2-compress-results.json`

| Check | Result |
| --- | --- |
| Image-heavy size reduction | PASS — 2,555,765 → 14,547 bytes (synthetic gradient fixture) |
| Image-heavy page count | PASS — 1 page |
| Image-heavy page size | PASS — 612 × 792 pt |
| Image-heavy source unchanged | PASS |
| Image-heavy no external requests | PASS |
| Image-heavy console | PASS |
| Recommended-mode reduction | PASS — 2,555,765 → 337,835 bytes |
| Recommended-mode page integrity | PASS — 1 page, 612 × 792 pt |
| Recommended source unchanged | PASS |
| Recommended no external requests | PASS |
| Recommended console | PASS |
| Text-only page count | PASS — 3 pages |
| Text-only content preserved | PASS — all three page texts present |
| Text-only source unchanged | PASS |
| Text-only no external requests | PASS |
| Text-only console | PASS |
| No-reduction honesty | PASS — 575 → 575 bytes; UI said “No reduction achieved” |
| No-reduction page integrity | PASS — 1 page, 200 pt wide |
| No-reduction source unchanged | PASS |
| No-reduction no external requests | PASS |
| No-reduction console | PASS |
| Encrypted PDF rejected | PASS — password/unlock guidance; no result |
| Encrypted console | PASS |
| Compress mobile 390 px | PASS — overflow 0 px, 0 console errors |

Result: **24/24 passed, 0 failed**.

> The image-heavy fixture is a synthetic 3000×2000 gradient. Its 99.4% reduction demonstrates that the image path works; it is **not** a promise of typical compression. Real-world photos will generally reduce far less.

### Additional independent validation

The image-heavy output was independently reopened:

- Page count: 1.
- MediaBox: 612 × 792.
- Embedded image: 1500 × 1000 DeviceRGB JPEG after high-mode downsampling.
- Rendered page was non-blank and visually consistent with the source gradient.
- Source PDF SHA-256 unchanged.

---

## 6. P1.1 regression

Target: `:8080`  
Result: **23/23 passed**  
Delete, Duplicate and Add Blank page tools remained functional, including order/preview/empty-page/dimension/source-preservation checks.

---

## 7. Existing regression suites

| Suite | Result | Notes |
| --- | ---: | --- |
| Phase 3 PDF tools | 138/138 | Merge, split, rotate, extract, counter, metadata |
| Phase 4 conversion | 175/175 | PDF/Office/images/Markdown; source preservation |
| Phase 5 editor/organizer | 152/152 | Edit, watermark, numbers, reorder, N-up, crop |
| Phase 6 security/repair/OCR | 121/121 | Protect/unlock/sign, repair/optimize/flatten, OCR |
| Phase 7 image/document/Office | 139/139 | Image tools, text extract, Office renderers |
| Phase 8 automation/developer | 43 passed, then aborted | Dev-only API Playground option not present in production-like build |

Phase 8’s abort is an environment/feature-gate mismatch, not a P1.2 regression. Its older JSON report was not presented as the current run.

---

## 8. Build and deployment checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| Docker web/API rebuild | PASS |
| `apos-web-1` healthy | PASS |
| `apos-api-1` healthy | PASS |
| `http://127.0.0.1:8080/healthz` | 200 `ok` |
| `/api/pages/capabilities` | 200; 4 engines |
| API port 8000 published? | No — internal only |
| Live APOS | 200, Cloudflare, `llms.txt` hash unchanged |

---

## 9. Tool counts

| Item | Before | After |
| --- | ---: | ---: |
| Tools | 46 | **46** |
| Available | 43 | **44** |
| Conditional | 1 | **1** |
| Planned | 2 | **1** (`translate-document`) |

Compress PDF moved from Planned to Available. No tool was added or removed.

---

## 10. Known test limitations

- The image-heavy fixture is synthetic; real photos may reduce less.
- Image optimization is only exercised in a browser with `createImageBitmap`/`OffscreenCanvas`; Node unit tests cannot exercise JPEG re-encoding.
- No real signed PDF was compressed; the documentation warns that any byte-changing compression invalidates existing signatures.
- Complex bookmarks/forms/attachments were not exhaustively tested across third-party PDF producers.
- PDF/A conformance was not tested.
- Cancellation was not separately E2E-timed; the existing worker cancellation path is shared with P1.1 and remains wired.
- Phase 8 cannot complete against the production-like build because API Playground is dev-only.

---

## 11. Conclusion

Compress PDF works end to end, produces independently reopenable PDFs, preserves page count/dimensions/text in tested cases, reduces a synthetic image-heavy PDF, and reports no-reduction/larger results honestly. P1.1 and the existing PDF tool suites remain green.
