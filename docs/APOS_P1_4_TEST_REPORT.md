# APOS P1.4 - Test Report

**Date:** 25 November 2026  
**Scope:** Secure Redact PDF  
**Environment:** Windows, Node 24, Python 3.12, Edge/Chromium, local Docker `http://127.0.0.1:8080`  
**Result:** All P1.4 checks passed; P1.1/P1.2/P1.3 and Phase 3-8 regressions passed.

---

## 1. Summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **114/114** |
| Redaction geometry tests | **14/14** |
| API tests (all) | **72/72** |
| Redaction API tests | **6/6** |
| P1.4 browser E2E on Docker | **57/57** |
| P1.1 page-ops E2E on Docker | **23/23** |
| P1.2 Compress E2E on Docker | **24/24** |
| P1.3 Forms E2E on Docker | **64/64** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **123/123** |
| Docker health | **PASS** |
| Form/redaction API smoke through nginx | **PASS** |
| Single-use redaction download token | **PASS** |
| Redaction download-token redaction | **PASS** |
| Live APOS | **HTTP 200, unchanged** |
| Authoritative backup | **PASS - 79 artifacts / 184 checks** |

---

## 2. Commands

```powershell
npm run typecheck
npm run build
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -q

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:redact-pdf
npm run test:page-ops
npm run test:compress-pdf
npm run test:pdf-forms
```

Broader regressions used an isolated Vite server on `127.0.0.1:5178` proxying to APOS API `127.0.0.1:8002`, because host port 8000 was occupied by an unrelated service after an environment restart.

```powershell
$env:APOS_BASE_URL='http://127.0.0.1:5178'
npm run test:tools
npm run test:conversion
npm run test:editor
npm run test:phase6
npm run test:phase7
npm run test:phase8
```

---

## 3. Unit tests

File: `apps/apos-web/src/core/redact/redact-geometry.test.ts`

| Test | Result |
| --- | --- |
| Reversed drag coordinates normalize | PASS |
| Positive rectangle from two points | PASS |
| Rectangle clamps to page | PASS |
| Selection rects convert to normalized regions | PASS |
| Selection rects clip to page | PASS |
| Sub-pixel selection dropped | PASS |
| Valid region set accepted | PASS |
| At least one region required | PASS |
| Out-of-range pages and bounds rejected | PASS |
| Too many regions rejected | PASS |
| 200 DPI scale for normal pages | PASS |
| Pixel budget caps very large pages | PASS |
| Invalid page dimensions rejected | PASS |
| Affected-page label summarizes correctly | PASS |

Result: **14/14 passed**. Full unit suite: **114/114 passed** across 14 files.

---

## 4. API tests

File: `apps/apos-api/tests/test_redact_ops.py`

| Test | Result |
| --- | --- |
| Capabilities expose secure-redact and browser-only marking | PASS |
| Text PDF becomes image-only with no text/metadata | PASS |
| Mixed forms/annotations/attachment are absent; rotated page preserved | PASS |
| Optional basic metadata preservation only when opted out | PASS |
| Empty/out-of-range/invalid region rejection | PASS |
| Encrypted, malformed and XFA rejection | PASS |

Result: **6/6 new tests passed**; full API suite **72/72 passed**.

### Production-like API smoke through nginx

```text
GET  /api/redact/capabilities -> 200, secure-redact
POST /api/redact/apply        -> 200
pagesRasterized: 3
regionCount: 1
outputMode: image-only
outputBytes: 193545
GET  /api/redact/download/... -> 200 application/pdf
Second GET same token         -> 404
Encrypted PDF                 -> 422 encrypted-pdf
```

Independent pypdf reopen:

```text
pages: 3
text length: 0
fields: 0
annotations: [0, 0, 0]
attachments: []
metadata: {}
```

nginx log:

```text
GET /api/redact/download/[redacted]
```

---

## 5. Browser E2E

Script: `scripts/verification/p1_4-redact-check.mjs`  
Target: `http://127.0.0.1:8080`  
Report: `docs/verification/p1_4-redact-results.json`

### Interface and marking

| Check | Result |
| --- | --- |
| Redact route and title | PASS |
| PDF.js text layer (5 selectable spans) | PASS |
| Two regions added across pages | PASS |
| Region removal and re-add | PASS |
| Native text selection converted to region | PASS |
| Overlapping regions accepted | PASS |
| Pending count and affected pages | PASS |
| Confirmation button disabled before acknowledgement | PASS |
| Escape closes confirmation dialog | PASS |
| Source preview hidden after result | PASS |
| Accessibility labels and `aria-modal` | PASS |
| Mobile 390 px no horizontal overflow | PASS |
| No external requests | PASS |
| No console errors | PASS |

### Independent output verification

| Fixture | Key checks | Result |
| --- | --- | --- |
| Text-only, 2 pages | text=0, fields=0, annots=0, metadata removed, markers absent, regions black, unrelated blocks intact | PASS |
| Image-only, 1 page | text=0, one image XObject, no forms/annots, image text region black, unrelated green block intact | PASS |
| Mixed, 3 pages | text=0, fields=0, annots=0, attachments=0, metadata removed, rotated page 842x595, regions black, unrelated blocks intact | PASS |
| Rotated, 1 page | displayed 842x595, rotation normalized, region black, unrelated blue block intact | PASS |
| Metadata opt-out | source Title/Author/Subject/Keywords copied; no text/forms/annots/attachments; content markers absent | PASS |

**Result: 57/57 checks passed, 0 failed** on Docker.

Independent inspection used `scripts/verification/p1_4-inspect-redaction.py` with pypdf + pypdfium2 + Pillow, not the browser pdf-lib engine.

---

## 6. Fixtures

Generated by `scripts/verification/create-p1_4-fixtures.py`:

| Fixture | Contents |
| --- | --- |
| `p1_4-text.pdf` | 2 pages; secret text markers, public text, vector blocks, metadata |
| `p1_4-image.pdf` | image with embedded secret text, public vector block, metadata |
| `p1_4-mixed.pdf` | 3 pages; text, image, vectors, AcroForm text field, text annotation, embedded attachment, metadata, rotated page 2 |
| `p1_4-rotated.pdf` | rotated page with secret text and public block |

Markers include `APOS-SECRET-ALPHA-9137`, `APOS-SECRET-BETA-2284`, `APOS-SECRET-GAMMA-5521`, `FORM-SECRET-8899`, `APOS-SECRET-NOTE-7712`, `APOS-SECRET-ATTACHMENT-3344`, metadata markers and a rotated marker.

---

## 7. Independent verification method

For each downloaded output, the inspector checked:

1. Output page count equals source page count.
2. Displayed page sizes match; rotated source page becomes the correctly sized unrotated raster page.
3. `page.extract_text()` returns no text.
4. `get_fields()` returns no AcroForm.
5. Every page `/Annots` count is zero.
6. `reader.attachments` is empty.
7. Metadata is empty when sanitization is enabled.
8. Sensitive markers are absent from raw bytes, decoded streams and dictionaries.
9. Each page has one `/Image` XObject and zero `/Form` XObjects.
10. Redacted region pixels are pure black (`blackRatio >= 0.99`, mean RGB <= 3).
11. Unrelated sample pixels retain non-black visible content.
12. Rendered output pages are saved as screenshots for visual review.

This is not a screenshot-only claim.

---

## 8. Defect/robustness work

- Added page-render readiness gating so marking cannot begin against a previous page’s dimensions.
- Added Fit-width use in E2E before drawing wide/rotated pages to avoid clipped overlay coordinates.
- Added a source-preview removal after successful redaction so original selectable text is not left in the result DOM.
- Corrected sample points that initially landed on black text glyphs instead of the colored public blocks.
- Verified rendered output and resource structure with an independent parser.

No unresolved P1.4 product defect remains in the tested scope.

---

## 9. Regressions

| Suite | Result |
| --- | ---: |
| P1.1 page operations | 23/23 |
| P1.2 Compress PDF | 24/24 |
| P1.3 PDF Forms | 64/64 |
| Phase 3 PDF tools | 138/138 |
| Phase 4 conversion | 175/175 |
| Phase 5 editor/organizer | 152/152 |
| Phase 6 security/repair/OCR | 121/121 |
| Phase 7 image/document/Office | 139/139 |
| Phase 8 automation/developer | 123/123 |

No regressions were observed.

---

## 10. Docker and preservation

| Check | Result |
| --- | --- |
| Docker images rebuilt as `p1.4-local` | PASS |
| `apos-api-1` healthy | PASS |
| `apos-web-1` healthy | PASS |
| `http://127.0.0.1:8080/healthz` | 200 `ok` |
| `/api/health` | 200, API version 0.5.0 |
| `/api/redact/capabilities` | 200, render DPI 200 |
| API port 8000 published? | No - internal only |
| Redaction download token redacted | PASS |
| Live APOS | 200; normalized homepage content unchanged |
| Live `llms.txt` | 200, SHA-256 `efc6082b...168e2e5` (matches backup) |
| Authoritative backup | PASS - 79 artifacts / 184 checks |
| Root `.git` / `LICENSE` / `THIRD-PARTY-NOTICES.md` | Absent |
| DNS/Cloudflare/TLS/public deployment | Unchanged |
| AI integration | None |
| Acquired repositories | Unmodified |
| Document Passport started | No (at P1.4 completion) |

---

## 11. Tool counts

| Item | Before P1.4 | After P1.4 |
| --- | ---: | ---: |
| Tools | 49 | **50** |
| Available | 47 | **48** |
| Conditional | 1 | **1** |
| Planned | 1 | **1** |

Redact PDF was marked `testStatus: "verified"` only after Docker E2E and independent API verification.

---

## 12. Known test limitations

- Visual fidelity is checked by rendered pixel samples and screenshots, not pixel-by-pixel comparison in every third-party PDF reader.
- The redaction guarantee is for visible page content and elimination of the original object graph; it is not a forensic-erasure guarantee for browser memory, OS caches or the original source file.
- XFA detection is best-effort and XFA is rejected.
- Complex producer-specific PDFs were not exhaustively fuzzed.
- The optional API is local-only and not used by the UI.
- pypdfium2 is already present transitively through pdfplumber; it is now explicitly declared for the API path.

---

## 13. Conclusion

P1.4 securely redacts the declared visible content by rebuilding every page as a redacted image-only PDF. Independent pypdf/pypdfium2 inspection proves the absence of original text, forms, annotations, attachments, metadata markers and original image/form resources. Selected regions render pure black while unrelated visible content remains. All previous APOS suites remain green. P1.4 is complete; P1.5 Document Passport is next.
