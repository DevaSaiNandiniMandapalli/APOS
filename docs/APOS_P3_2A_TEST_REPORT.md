# APOS P3.2A — Test Report

**Date:** 25 November 2026  
**Scope:** Browser-local PDF to Markdown  
**Status:** **All P3.2A checks passed; existing suites passed**  
**Production target:** `http://127.0.0.1:8080` (Docker image `p3.2a-local`)  
**Report:** `docs/verification/p3_2-markdown-results.json`

---

## 1. Summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **148/148** |
| P3.2A unit tests | **18/18** |
| API tests | **75/75** |
| P3.2A Docker E2E | **33/33** |
| Independent pdfplumber/pypdf verification | **PASS** on tested fixtures |
| P1.1 page operations | **23/23** |
| P1.2 Compress PDF | **24/24** |
| P1.3 PDF Forms | **64/64** |
| P1.4 Secure Redact PDF | **57/57** |
| P1.5 Document Passport | **18/18** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **123/123** final run |
| Live APOS | **HTTP 200, normalized content unchanged** |
| Authoritative backup | **PASS — 79 artifacts / 184 checks** |

---

## 2. Environment

| Item | Value |
| --- | --- |
| OS | Windows |
| Node | 24.x |
| Python | 3.12 |
| Browser | Playwright Chromium/Edge |
| Production image | `apos-web:p3.2a-local`, `apos-api:p3.2a-local` |
| Local URL | `http://127.0.0.1:8080` |
| API | Internal Docker network; not published |
| E2E script | `scripts/verification/p3_2-markdown-check.mjs` |
| Independent verifier | `scripts/verification/p3_2-independent-verify.py` |

Commands:

```powershell
npm run typecheck
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -q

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
```

Phase 8 was run in the documented development environment (`Vite 5178` + local API `8002`) because its API Playground assertions require development-only endpoints that the production build correctly hides. The API Playground production build exposes only the three production-safe endpoints.

---

## 3. Unit tests

### New P3.2A tests

File: `apps/apos-web/src/core/markdown/pdf-markdown.test.ts`

| Area | Cases |
| --- | --- |
| Coordinate normalization | Translation and 90° rotation matrices; reversed rectangle normalization |
| Line reconstruction | Word grouping and clear column gutter splitting |
| Columns | Two-column detection; heading/note flow; single-column fallback |
| Repeated header/footer | Cross-page repeated text detection |
| Headings | Relative size thresholds; page-number rejection; heading clusters |
| Lists | Ordered, unordered, nested, negative-number rejection, top-level depth |
| Tables | Consistent 3-row table; two-column page rejection |
| Escaping | HTML/script, Markdown markers, table pipes, unsafe URLs |
| Output validation | Raw script rejection; unsafe link rejection; escaped unsafe link acceptance |
| Full rendering | Headings, paragraphs, lists, tables, image references, empty-page placeholder |
| Cancellation | Aborted signal rejects before parsing |

Result: **18/18 passed**. Full unit suite: **148/148** across 17 files.

---

## 4. API tests

The P3.2A implementation added no backend endpoint and no API code. The existing API suite was rerun:

```text
75 passed
```

No P3.2A API test is claimed.

---

## 5. Browser E2E

Script: `scripts/verification/p3_2-markdown-check.mjs`  
Target: `http://127.0.0.1:8080`  
Result: **33/33 passed, 0 failed**

### 5.1 Route and report fixture

| Check | Result |
| --- | --- |
| Route `/tools/pdf-to-markdown` | PASS |
| `phase4-report.pdf` conversion | PASS — 1,251 bytes, 3 page markers |
| Source SHA-256 unchanged | PASS |
| H1/H2/H3 hierarchy | PASS |
| Simple table | PASS — header and data rows |
| Image reference | PASS — 800 × 600 page image reference |
| Safe preview | PASS |
| Independent verification | PASS — token recall 1.0, 28/28 table cells |
| Console | PASS — no application errors |

### 5.2 Structure, links, Unicode and safety

| Check | Result |
| --- | --- |
| Ordered/unordered/nested lists | PASS |
| Lists independent recall | PASS — 1.0 |
| HTTPS and mailto links | PASS |
| `javascript:`/`data:` links dropped | PASS |
| HTML/script escaping | PASS |
| Unsafe link not generated | PASS |
| Unicode accents, Greek, Cyrillic, currency | PASS |
| Unicode independent recall | PASS — 1.0 |
| Simple tables, both pages | PASS |
| Table independent recall/cells | PASS — 1.0, 37/37 cells |
| Rotated page | PASS — normalized text and warning |
| Ambiguous three-column-like layout | PASS — warning, no false table |
| Empty page placeholder | PASS |
| Header/footer preserve + flag | PASS |

### 5.3 Rejections and interaction

| Check | Result |
| --- | --- |
| Scanned/image-only PDF | PASS — no-text error and OCR guidance |
| Encrypted PDF | PASS — password-protected error |
| Malformed PDF | PASS — invalid-PDF error |
| Page range `1` with visible marker | PASS — only page 1 |
| Cancellation on 300-page PDF | PASS — stopped and reported cancelled |
| Mobile 390 px | PASS — no horizontal overflow |
| Keyboard focus | PASS |
| Network privacy | PASS — 0 external origins |
| Console sweep | PASS — no application page errors |

### 5.4 Screenshots

- `docs/verification/screenshots/p3_2-report.png`
- `docs/verification/screenshots/p3_2-mobile.png`

---

## 6. Independent verification

The verifier uses `pdfplumber`/`pypdf`, not PDF.js, to compare normalized source tokens and table cells with the downloaded Markdown.

| Fixture | Token recall | Table cells | Result |
| --- | ---: | ---: | --- |
| `phase4-report.pdf` | **1.0** | 28/28 | PASS |
| `p3_2-lists.pdf` | **1.0** | — | PASS |
| `phase4-unicode.pdf` | **1.0** | — | PASS |
| `phase4-table.pdf` | **1.0** | 37/37 | PASS |
| `p3_2-links.pdf` | **1.0** | — | PASS |

The verifier also checks page markers, unsafe Markdown patterns and source SHA-256.

---

## 7. Performance

Measured on the production Docker image with Playwright. Times are from clicking **Convert to Markdown** until the result is ready.

| Fixture | Pages | Measured | Target | Result |
| --- | ---: | ---: | ---: | --- |
| `phase4-report.pdf` | 3 | **388 ms** | ≤ 2,000 ms | PASS |
| `phase5-long.pdf` | 20 | **402 ms** | ≤ 5,000 ms | PASS |
| `phase9-json-300.pdf` | 300 | **1,283 ms** | ≤ 30,000 ms | PASS |

These measurements are specific to this environment and fixtures. They are not a general performance guarantee.

---

## 8. Regression results

| Suite | Result |
| --- | ---: |
| P1.1 page operations | 23/23 |
| P1.2 Compress PDF | 24/24 |
| P1.3 PDF Forms | 64/64 |
| P1.4 Secure Redact PDF | 57/57 |
| P1.5 Document Passport | 18/18 |
| Phase 3 PDF tools | 138/138 |
| Phase 4 conversion | 175/175 |
| Phase 5 editor/organizer | 152/152 |
| Phase 6 security/repair/OCR | 121/121 |
| Phase 7 image/document/Office | 139/139 |
| Phase 8 automation/developer | 123/123 final |

### Intermittent test note

Phase 8 uses a broad responsive sweep. Two earlier dev-environment runs each had one responsive check fail at a different tool/viewport (workflow-builder 390 px, then PDF Inspector 1920 px). Isolated rechecks of those exact tools/viewports passed repeatedly, and a final full Phase 8 run passed **123/123**. The failures were transient layout/load-timing checks, not reproducible product regressions. No test assertion was weakened or removed.

---

## 9. Preservation

| Check | Result |
| --- | --- |
| Source PDFs | SHA-256 unchanged |
| Live APOS | HTTP 200; normalized homepage match |
| Authoritative backup | PASS — 79 artifacts / 184 checks |
| Local Docker web/API | Healthy |
| External requests during conversion | 0 |
| Document content in console | None observed |
| Git / LICENSE / notices / SBOM | Unchanged |
| Acquired repositories | Unmodified |
| AI provider | None |

---

## 10. Conclusion

P3.2A passed its unit, E2E, independent, security, performance and regression tests on the production Docker image. The tool is genuinely implemented and is registered as Available only on that evidence.

Known limitations are documented separately in `docs/APOS_P3_2A_LIMITATIONS.md`.
