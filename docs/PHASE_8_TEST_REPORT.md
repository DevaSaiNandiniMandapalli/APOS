# APOS Phase 8 Test Report

**Date:** 22 November 2026
**Scope:** Summarize Document, Batch Convert, Workflow Builder, Verify & Compare,
PDF to JSON, PDF Inspector, API Playground.
**Evidence:** `docs/verification/phase8-tools-results.json`,
`docs/verification/phase8-performance.json`.

---

## 1. Environment

- Windows desktop.
- Node v24.21.0.
- Python 3.12.10.
- Microsoft Edge via Playwright.
- APOS web `http://127.0.0.1:5173`; API `http://127.0.0.1:8000`.
- API version 0.3.0.

---

## 2. Fixtures

`scripts/verification/create-phase8-fixtures.py`:

| Fixture | Purpose |
| --- | --- |
| `phase8-compare-a.pdf` | Two-page comparison baseline |
| `phase8-compare-b.pdf` | Same layout with a changed page 2 |
| `phase8-summary.txt` | Known extractive-summary sentences |
| `phase8-oversize.txt` | 640,000-character boundary fixture |
| `phase8-bad.docx` | ZIP header followed by invalid content |

Existing Phase 7 fixtures are reused for DOCX, PDF, image and batch tests.

---

## 3. Unit tests

Command: `npm run test:unit`

Result: **68/68 passed**, 10 test files.

New Phase 8 tests:

- Summary selects source sentences in source order.
- Markdown and plain-text output formats.
- No-sentence source rejection.
- Existing CSV/Markdown/PDF tests remain passing.

---

## 4. API/pytest

Command: `npm run test:api`

Result: **41/41 passed**, 6 warnings, 0 failed.

New Phase 8 endpoint tests:

- PDF Inspector reports pages, fonts, images and xref entries.
- Inspector does not include fixture document text.
- Inspector reports form fields and encryption metadata.
- Inspector rejects invalid PDFs and wrong extensions.
- Path-traversal upload filename is neutralized.
- `/api/dev/echo` returns submitted JSON.
- Echo rejects invalid JSON.
- Echo rejects a 70 KB body.

---

## 5. Phase 8 browser E2E

Command: `node scripts/verification/phase8-tools-check.mjs`

Result: **120/120 passed**, 0 failed (Microsoft Edge).

Coverage:

### Summarize Document

- TXT, PDF and DOCX summaries produced.
- Source sentences and page/paragraph labels retained.
- 600,000-character input rejected.
- Encrypted PDF rejected.
- Source unchanged, browser-local, no external requests, no console errors.

### Batch Convert

- Mixed image + TXT + DOCX queue plus corrupt DOCX and PDF.
- 3 converted, 1 failed, 1 skipped.
- ZIP contains exactly 3 PDFs.
- Retry failed preserved 3 successful outputs.
- Sources unchanged; no external requests; no console errors.

### Workflow Builder

- Rotate + watermark + page numbers + crop executed.
- 2 pages, rotation 90°, crop box narrower than media box.
- Page number `1 / 2` and watermark present.
- Source unchanged, browser-local, no external requests.

### Verify & Compare

- 3-page report (cover + 2 page reports).
- Page 1 identical; page 2 nonzero changed percentage.
- Source unchanged, browser-local, no external requests.

### PDF to JSON

- Schema v1, 3 pages, positioned text items.
- Source unchanged, browser-local, no external requests.

### PDF Inspector

- 1 page, 2 form fields.
- No fixture text returned.
- Local inspection endpoint only; no external requests.

### API Playground

- Allowlisted health GET returned status ok.
- Bounded JSON echo returned submitted data.
- Invalid JSON rejected.
- No console errors.

### Presentation/UX

- 7 tools × 9 viewports = **63/63** responsive checks.
- 7 tools × 2 themes = **14/14** theme checks.
- API Playground has no file picker; form controls remain usable on mobile.

---

## 6. Regression suites

| Suite | Command | Result |
| --- | --- | --- |
| Unit | `npm run test:unit` | **68/68** |
| API/pytest | `npm run test:api` | **41/41** |
| Phase 3 E2E / security | `npm run test:tools` / `test:security` | **138/138**, **3/3** |
| Phase 4 E2E / security | `npm run test:conversion` / `test:conversion:security` | **175/175**, **13/13** |
| Phase 5 E2E / security | `npm run test:editor` / `test:editor:security` | **152/152**, **24/24** |
| Phase 6 E2E | `npm run test:phase6` | **121/121** |
| Phase 7 E2E | `npm run test:phase7` | **139/139** |
| Browser suite | `npm run verify:browser` | **84/84 APOS + 7/7 Parchment** |
| Typecheck | `npm run typecheck` | Pass |
| Build | `npm run build` | Pass |
| Verify | `npm run verify` | **279/280, 0 failed, 1 N/A** |

---

## 7. Independently validated outputs

| Output | Validation |
| --- | --- |
| `summary-txt.md` | Contains source sentences, extractive label, Selected count |
| `summary-pdf.md` | Contains PDF source sentences |
| `summary-docx.md` | Contains DOCX paragraph sentences |
| `batch.zip` | Exactly 3 PDF entries |
| `workflow.pdf` | 2 pages, rotation 90°, crop box reduced, `1 / 2` |
| `comparison.pdf` | 3 pages, cover + page reports, changed percentage |
| `structure.json` | schemaVersion 1, 3 pages, positioned items |
| `inspection.json` | pages/forms/encryption structure, no fixture text |

---

## 8. Test gaps

- No 20-file/200 MB batch stress test.
- No 100-page visual comparison at maximum resolution.
- No 300-page PDF-to-JSON item-cap stress test.
- Workflow cancellation was inspected in code, not timing-tested.
- No real mobile hardware.
- No external AI or translation provider to test because none is configured.
- Parser fuzzing beyond the supplied malformed fixtures is not exhaustive.

These gaps are disclosed and do not affect the tested scope.
