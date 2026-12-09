# APOS P1.3 - Test Report

**Date:** 24 November 2026  
**Scope:** Fill, Create and Edit PDF Forms  
**Environment:** Windows, Node 24, Python 3.12, Edge/Chromium, local Docker `http://127.0.0.1:8080`  
**Result:** All P1.3 checks passed; P1.1 and P1.2 regressions passed; broader Phase 3-8 suites passed.

---

## 1. Summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **100/100** |
| Form unit tests | **16/16** |
| API tests (all) | **66/66** |
| Form API tests | **7/7** |
| P1.3 browser E2E on Docker | **64/64** |
| P1.1 page-ops E2E on Docker | **23/23** |
| P1.2 Compress E2E on Docker | **24/24** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **123/123** |
| Docker `apos-web-1` / `apos-api-1` health | **PASS** |
| Form API smoke through nginx | **PASS** |
| Live APOS HTTP status | **200** |
| Authoritative backup verification | **PASS - 79 artifacts / 184 checks** |

---

## 2. Commands run

```powershell
npm run typecheck
npm run build
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -q

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:pdf-forms
npm run test:page-ops
npm run test:compress-pdf
```

Broader regressions were run on an isolated Vite dev server on port 5178 with the APOS API on port 8002:

```powershell
$env:APOS_BASE_URL='http://127.0.0.1:5178'
npm run test:tools
npm run test:conversion
npm run test:editor
npm run test:phase6
npm run test:phase7
npm run test:phase8
```

### Environment note

After an environment restart, host port 8000 was occupied by an unrelated Docker/gunicorn service. APOS API testing therefore used an isolated API instance on `127.0.0.1:8002` and a temporary Vite proxy on `127.0.0.1:5178`. The temporary config was removed afterward. This avoided touching the unrelated service or changing the permanent Vite proxy.

The production-like Docker stack was rebuilt with the normal compose configuration and remained the final browser target for P1.3, P1.1 and P1.2.

---

## 3. Unit tests

File: `apps/apos-web/src/core/pdf/forms.test.ts`

| Test | Result |
| --- | --- |
| Detects text, checkbox, radio and dropdown fields | PASS |
| Reports a PDF with no form fields | PASS |
| Detects XFA without claiming support | PASS |
| Rejects encrypted and malformed PDFs | PASS |
| Reports unsupported list-box and button fields | PASS |
| Fills all supported fields and preserves values after reopening | PASS |
| Rejects missing required fields and invalid options | PASS |
| Rejects a PDF with no form fields | PASS |
| Preserves unsupported fields while filling | PASS |
| Renames a field, updates properties and removes a field | PASS |
| Removes field widgets without dangling page annotations | PASS |
| Rejects duplicate/nested rename | PASS |
| Preserves unsupported fields during edit | PASS |
| Creates text/checkbox/radio/dropdown fields on a blank PDF | PASS |
| Adds fields to an existing PDF and preserves page count | PASS |
| Adds fields to an existing form and preserves unsupported fields | PASS |

Result: **16/16 passed** in 1.0 s.  
Full unit suite: **100/100 passed** across 13 files.

---

## 4. API tests

File: `apps/apos-api/tests/test_form_ops.py`

| Test | Result |
| --- | --- |
| Capabilities expose inspect/fill and browser-only create/edit | PASS |
| Inspect all four supported field types, values and options | PASS |
| Inspect unsupported fields and XFA without crashing | PASS |
| Inspect rejects encrypted and malformed PDFs | PASS |
| Fill persists values and keeps fields editable | PASS |
| Required/unknown/unsupported value validation | PASS |
| XFA, no-form and invalid JSON rejection | PASS |

Result: **7/7 new tests passed**; full API suite **66/66 passed**.

### Production-like API smoke through nginx

`POST /api/forms/inspect` on `p1_3-form-all.pdf`:

```text
HTTP 200
pages: 2
supported fields: 6
names: fullName, email, agree, plan, country, comments
```

`POST /api/forms/fill`:

```text
HTTP 200
fieldCount: 6
filledCount: 6
flattened: false
pageCount: 2
outputBytes: 12591
```

Independent pypdf reopen of the download:

```text
pages: 2
fullName: Nina API
email: nina@example.com
agree: /Yes
plan: Enterprise
country: United Kingdom
comments: API smoke
```

The second download of the same token returned **404**, confirming single-use behavior. XFA fill returned **422 `unsupported-xfa`**.

---

## 5. Browser E2E - PDF Forms

Script: `scripts/verification/p1_3-forms-check.mjs`  
Target: `http://127.0.0.1:8080`  
Report: `docs/verification/p1_3-forms-results.json`

### Routes

| Check | Result |
| --- | --- |
| `/tools/fill-pdf-form` returns 200 and correct title | PASS |
| `/tools/create-pdf-form` returns 200 and correct title | PASS |
| `/tools/edit-pdf-form` returns 200 and correct title | PASS |

### Fill PDF Forms

| Check | Result |
| --- | --- |
| Detects all six fixture fields | PASS |
| Initial text/radio/dropdown values are correct | PASS |
| Fills text, email, checkbox, radio, dropdown and multiline text | PASS |
| Output has 2 pages, 6 fields and 8 widgets | PASS |
| Values persist after independent reopen | PASS |
| Fields remain editable; no flattening | PASS |
| Existing page text is preserved | PASS |
| Source SHA-256 unchanged | PASS |
| Required-field validation blocks saving | PASS |
| Multi-page field filter shows page 2 comments | PASS |
| No-form PDF shows no fake fields and disables saving | PASS |
| XFA PDF shows warning and disables saving | PASS |
| Unsupported list-box/button fields are reported | PASS |
| Unsupported fields survive filling | PASS |
| Encrypted PDF is rejected with guidance | PASS |
| Malformed PDF is rejected with guidance | PASS |
| Mobile 390 px has 0 horizontal overflow | PASS |
| No external requests | PASS |
| No console errors | PASS |

### Create PDF Forms

| Check | Result |
| --- | --- |
| Four drafts validate successfully | PASS |
| Blank PDF output has 1 page, 4 fields and 6 widgets | PASS |
| Text/checkbox/radio/dropdown types and defaults are correct | PASS |
| No dangling page annotations | PASS |
| Adding a field to an existing PDF preserves page text | PASS |
| Duplicate field name blocks creation | PASS |
| Out-of-page field blocks creation | PASS |
| Dotted name blocks creation and a flat name recovers | PASS |
| XFA source blocks creation | PASS |
| Mobile 390 px has 0 horizontal overflow | PASS |
| No external requests | PASS |
| No console errors | PASS |

### Edit PDF Forms

| Check | Result |
| --- | --- |
| Initial radio/dropdown values are shown | PASS |
| Rename, value, required/read-only and removal validate | PASS |
| Output has 2 pages and 5 fields; removed fields are gone | PASS |
| Rename/value/flags persist after reopen | PASS |
| Other field values survive | PASS |
| Page content is preserved | PASS |
| Source SHA-256 unchanged | PASS |
| No dangling annotations after removal | PASS |
| Duplicate rename blocks saving and a unique name recovers | PASS |
| Unsupported fields are reported and preserved after editing | PASS |
| No-form PDF disables saving without fake fields | PASS |
| XFA PDF is blocked | PASS |
| Multi-page field filter works | PASS |
| Mobile 390 px has 0 horizontal overflow | PASS |
| No console errors | PASS |

**Result: 64/64 checks passed, 0 failed** on the local Docker deployment.

The same 64-check suite also passed earlier against the Vite preview build. The final report file records the Docker run.

---

## 6. Fixtures

Generated by `scripts/verification/create-p1_3-fixtures.mjs`:

| Fixture | Contents |
| --- | --- |
| `p1_3-form-all.pdf` | 2 pages; required text, optional text with max length, required checkbox, required radio group, required dropdown, multiline text on page 2 |
| `p1_3-no-form.pdf` | 1 page; no AcroForm |
| `p1_3-unsupported.pdf` | 1 page; supported text plus list box and push button |
| `p1_3-xfa.pdf` | 1 page; raw `/XFA` marker, no supported AcroForm fields |

The XFA fixture is saved uncompressed so the best-effort raw marker is visible before pdf-lib strips XFA.

Independent output inspection uses `scripts/verification/p1_3-inspect-forms.py` (pypdf), not the pdf-lib engine. It reports page count, field types, values, options, flags, page numbers, widget counts, annotation count and dangling annotation count.

---

## 7. Defect found and fixed during verification

The first Edit download reopened, but the independent pypdf inspector found a dangling page `/Annots` entry after field removal:

```text
Object 43 0 not defined.
```

Cause: pdf-lib's `removeField` resolves the normal appearance stream instead of the widget annotation when detaching page annotations.

Fix:

- Detach every widget reference for the field from all page `/Annots` arrays before calling `removeField`.
- Remove the field reference as well.
- Add `assertPageAnnotationsResolve` to output verification.
- Add a unit regression that checks page annotation counts and that every annotation ref resolves.
- Extend the independent inspector/E2E to require `danglingAnnots === 0`.

After the fix, Edit output reported:

```text
2 pages, 5 fields, 0 dangling annots
```

This is the only product defect found by P1.3 testing.

---

## 8. P1.1 regression

Target: Docker `http://127.0.0.1:8080`  
Result: **23/23 passed, 0 failed**

Delete, Duplicate and Add Blank page tools remained functional, including page order/content, empty-page dimensions, source preservation, privacy and mobile checks.

---

## 9. P1.2 regression

Target: Docker `http://127.0.0.1:8080`  
Result: **24/24 passed, 0 failed**

Compress PDF remained functional:

- Image-heavy synthetic PDF: 2,555,765 → 14,547 bytes in high mode.
- Recommended mode: 2,555,765 → 337,835 bytes.
- Text-only PDF: 3 pages, all page text preserved.
- No-reduction honesty: 575 bytes → 575 bytes, UI reported no reduction.
- Encrypted PDF rejected.
- Mobile layout clean.

---

## 10. Broader regressions

| Suite | Result | Notes |
| --- | ---: | --- |
| Phase 3 PDF tools | 138/138 | Merge, split, rotate, extract, counter, metadata, themes, responsive |
| Phase 4 conversion | 175/175 | PDF/Office/images/Markdown; source preservation |
| Phase 5 editor/organizer | 152/152 | Edit, watermark, numbers, reorder, N-up, crop |
| Phase 6 security/repair/OCR | 121/121 | Protect/unlock/sign, repair/optimize/flatten, OCR |
| Phase 7 image/document/Office | 139/139 | Image tools, text extraction, Office renderers |
| Phase 8 automation/developer | 123/123 | Summarize, batch, workflow, compare, JSON, inspector, API Playground |

Phase 8 completed in the isolated dev environment. No regression was observed.

---

## 11. Docker and build checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| Docker images rebuilt as `p1.3-local` | PASS |
| `apos-api-1` healthy | PASS |
| `apos-web-1` healthy | PASS |
| `http://127.0.0.1:8080/healthz` | 200 `ok` |
| `/api/health` | 200, API version 0.4.0 |
| `/api/forms/capabilities` | 200, 2 engines, create/edit listed browser-only |
| API port 8000 published? | No - internal only |
| Form API smoke through nginx | PASS |
| Single-use download token | PASS - second request 404 |
| Form download token redaction | PASS - nginx logs `/api/forms/download/[redacted]` |

---

## 12. Preservation verification

| Check | Result |
| --- | --- |
| Live `https://apos.nxtgensec.org` | HTTP 200 |
| Live homepage bytes | 59,110 |
| Live homepage normalized SHA-256 | `a29d9f77b0743af12a87ee3da9afeca2408603734b0f4f3c1864c8292ad2fb11` |
| Backup homepage normalized SHA-256 | same |
| Live `llms.txt` | 10,151 bytes, SHA-256 `efc6082b...168e2e5` (matches backup) |
| Authoritative backup | `backups/existing-live-apos/20261123T073821Z/` |
| Backup verification | PASS - 79 artifacts / 184 checks / 0 failures |
| Root `.git` | Absent |
| `LICENSE` | Absent |
| `THIRD-PARTY-NOTICES.md` | Absent |
| DNS/Cloudflare/TLS/public deployment changes | None |
| AI provider integration | None |
| Acquired repositories modified | No |
| Redact PDF / Document Passport started | No |

The live homepage differs from the captured backup only in Cloudflare's per-request `__CF$cv$params` ray/timestamp injection; the normalized content matches.

---

## 13. Tool counts

| Item | Before P1.3 | After P1.3 |
| --- | ---: | ---: |
| Tools | 46 | **49** |
| Available | 44 | **47** |
| Conditional | 1 | **1** |
| Planned | 1 | **1** |

The three form tools were marked `testStatus: "verified"` only after the Docker E2E suite passed.

---

## 14. Known test limitations

- XFA detection is best-effort because pdf-lib strips XFA during load; the fixture is uncompressed.
- No real-world XFA, signature, list-box or push-button form corpus was tested beyond the deterministic fixtures.
- Visual appearance was not compared pixel-by-pixel in Adobe Acrobat or every PDF reader; structure and value persistence were independently verified with pypdf.
- Complex producer-specific field hierarchies were not exhaustively tested.
- The API is inspect/fill only; create/edit are browser-only and tested through the UI.
- Existing digital signatures are known to be invalidated by byte-changing form operations; no signature-preserving workflow was tested.
- Phase 3-8 regressions used an isolated dev server because the documented host port 8000 was occupied by an unrelated service after an environment restart.

---

## 15. Conclusion

Fill, Create and Edit PDF Forms work end to end on real AcroForm fields, produce independently reopenable PDFs, preserve page content and unsupported fields, keep fields editable, and block unsupported XFA/signature/button/list-box editing honestly. The field-removal dangling-annotation defect found during verification was fixed and regression-tested. P1.1, P1.2 and all broader PDF suites remain green. P1.3 stops here; Redact PDF and Document Passport were not started.
