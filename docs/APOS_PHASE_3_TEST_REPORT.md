# APOS Phase 3 Test Report

**Date:** 22 November 2026
**Scope:** six native browser tools, engine contracts, validation, security,
responsive UI and existing APOS regression.
**Principle:** a successful click is not a successful PDF operation. Every
download was reopened and inspected.

---

## 1. Results summary

| Suite | Command | Result |
| --- | --- | --- |
| Unit/engine tests | `npm run test:unit` | **31/31 passed** |
| Browser tool/E2E | `npm run test:tools` | **138/138 passed** |
| Security/network | `npm run test:security` | **3/3 passed** |
| TypeScript | `npm run typecheck` | **Pass** |
| Production build | `npm run build` | **Pass** |
| Existing APOS/Parchment browser suite | `npm run verify:browser` | **84/84 APOS, 7/7 Parchment** |
| Environment/repository verifier | `npm run verify` | **108/109 (0 failed, 1 N/A)** |

Raw evidence:

- `docs/verification/phase3-tools-results.json`
- `docs/verification/phase3-security-results.json`
- `docs/verification/phase3-performance.json`
- `docs/verification/responsive-results.json`
- `docs/verification/parchment-browser-results.json`
- `docs/verification/verify-results.json`

---

## 2. Unit/engine tests (31)

Files:

- `apps/apos-web/src/core/files/file-validation.test.ts`
- `apps/apos-web/src/core/pdf/pdf-processor.test.ts`
- `apps/apos-web/src/core/pdf/performance.test.ts`

Coverage:

- PDF signature/version helpers, leading whitespace.
- Filename basename, reserved Windows names, path separators, length.
- Duplicate output-name resolution.
- Range parsing, empty/backwards/out-of-range rejection.
- Boundary parsing and equal-group splitting.
- Wrong extension, empty file, invalid signature and size-limit rejection.
- Total selection limit.
- Merge real PDFs; reopen; assert 5 pages and page dimensions.
- Split every page; reopen each PDF and the ZIP entries.
- Split custom ranges; page counts 2/1/2.
- Split boundaries and equal groups.
- Rotate selected pages; assert 90/0/180.
- Extract pages in chosen order; assert dimensions 320x420 then 300x400.
- Reject empty/duplicate/out-of-range extraction and invalid rotation.
- Metadata read; creation date; unavailable vs empty state.
- Malformed PDF rejected rather than falsely counted.
- Password-protected fixture maps to `encrypted-pdf`.
- Single-page and 100-page PDFs; 100-page split into 10 outputs.
- Performance fixture timings written to `phase3-performance.json`.

No test asserts success from a UI click alone.

---

## 3. Browser/E2E tests (138)

The E2E suite runs Edge via Playwright and uses the actual APOS UI.

### Six real operations

| Operation | Assertion | Result |
| --- | --- | --- |
| Merge | 3-page + 2-page → 5-page PDF; source hashes unchanged | Pass |
| Split | 3-page PDF, ranges 1-2,3 → ZIP with 2 PDFs (2/1 pages) | Pass |
| Rotate | Page 1 +90° → output rotations 90/0/0 | Pass |
| Extract | Select page 3 then page 1 → output sizes 320x420 then 300x400 | Pass |
| Page Counter | Two PDFs → 5 total pages; protected PDF handled | Pass |
| Metadata | Title/author/page count/date visible from real PDF | Pass |

### Additional checks

- Invalid non-PDF selection rejected in the merge UI.
- Merge drag-and-drop reorder tested with both rows visible.
- Mobile merge at 390 px produces a 5-page PDF.
- Light and dark themes apply on all six tool pages.
- All six tools have a file input at 360/375/390/430/768/1024/1280/1440/1920.
- No horizontal overflow on any six tool pages at all nine widths (108 checks).
- No console/page errors during the six tool operations.

The 138 total = 14 operation/no-console checks + 2 invalid-file + 1 drag + 12
theme + 1 mobile merge + 108 responsive checks.

---

## 4. Security tests (3)

`npm run test:security`:

- 98 requests during a real merge, all loopback.
- 0 external-origin requests.
- 0 requests to ports 5177, 8000, 8001 or 4000.
- No server fallback was contacted.

The protected PDF fixture produced an explicit password-protected error in Page
Counter, not a page count.

---

## 5. Output validation

Outputs are saved in `.apos/output/phase3/` and reopened by pdf-lib:

| File | Validation |
| --- | --- |
| `merged.pdf` | 5 pages |
| `split.zip` | 2 entries, 2/1 pages |
| `rotated.pdf` | rotations 90/0/0 |
| `extracted.pdf` | 2 pages, selected order |
| `mobile-merged.pdf` | 5 pages |

The merge test hashes source fixtures before and after; hashes match.

---

## 6. Build/type results

- `tsc -b --noEmit`: pass.
- Vite production build: pass.
- Initial JS: 404.78 kB (117.40 kB gzip).
- Lazy tool workspace: 984.18 kB (342.84 kB gzip).
- PDF.js worker: 1,271.92 kB.
- APOS PDF worker: 449.46 kB.
- CSS: 36.34 kB (7.66 kB gzip).

A production `vite preview` smoke test at `127.0.0.1:4173` loaded the lazy
workspace, rendered previews, merged two PDFs and downloaded a valid 5-page
output with no console/page errors.

---

## 7. Not covered / unresolved

1. **Cancellation timing** — implemented by terminating the worker, but not
   separately timed in E2E because fixtures finish faster than a human cancel.
2. **Real mobile devices** — headless Edge at mobile viewports is not iOS Safari
   or Android Chrome.
3. **Large scanned PDFs** — 100-page text fixtures tested; 100 MB/image-heavy
   memory behavior not benchmarked.
4. **Password entry** — intentionally unsupported in Phase 3.
5. **Metadata editing** — read-only; no writing test.
6. **Drag reorder on touch** — arrows are the touch fallback; HTML5 drag was
   tested in a desktop-sized viewport.
7. **Server adapter** — not enabled, so server security/performance is not tested.
8. **Compression, OCR, Office, conversion** — not part of Phase 3.
9. **Existing APOS/Parchment suite** — rerun after Phase 3 and recorded separately;
   no regression observed.

## 8. Verdict

All six tools perform real PDF operations, produce downloadable outputs, and the
outputs were reopened and validated. Validation, security and responsive checks
pass. The unresolved items are explicitly listed rather than hidden.
