# APOS PDF-to-Word Regression Report

**Date:** 25 November 2026  
**Scope:** PDF-to-Word regression and quality-gate matrix after BUG-001/BUG-002 fixes  
**Build:** Local Docker `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Status:** **PASS WITH DOCUMENTED LIMITATIONS — OWNER ACCEPTANCE PENDING**

---

## 1. Executive summary

| Suite | Current result |
| --- | ---: |
| TypeScript typecheck | PASS |
| Unit tests | **148/148** |
| API tests | **77/77** |
| Phase 4 conversion | **175/175** |
| Phase 4 security | **13/13** |
| Production smoke | **27/27** |
| Network audit | 51/51 routes, 8/8 operations, **0 external** |
| Synthetic quality-gate matrix | **12/12** |
| DOCX reopen validation | PASS for all successful cases |
| Blank pages in rendered quality-gate PDFs | **0** |

No new functional regression was found. The two owner-reported defects are fixed and covered by regression tests.

---

## 2. Quality-gate categories

Fixtures were synthetic or existing non-personal APOS fixtures. No personal resume data was stored.

| Category | Fixture | Result | Output |
| --- | --- | --- | --- |
| Ordinary single page | synthetic | PASS | 2 paragraphs; 11 words; 1 rendered page |
| Multi-page | synthetic 3-page | PASS | 6 paragraphs; 33 words; content complete; no blank page |
| Image | synthetic + image | PASS | 1 inline image; 1 rendered page |
| Lists | synthetic bullets | PASS | Content complete; bullet/paragraph structure approximate |
| Multiple columns | synthetic two-column | PASS | Content complete; column layout approximated |
| Clipped strip forms | synthetic | PASS | 6 paragraphs; 21 words; 3 bullets; no duplication |
| Malformed form data | synthetic strip form with malformed BBox | PASS | Fallback recovered; 6 paragraphs; 21 words; no crash |
| Unicode | `phase4-unicode.pdf` | PASS | 3 paragraphs; 55 words; Unicode preserved |
| Unusual/multiple fonts | `phase4-report.pdf` | PASS | 12 paragraphs; 111 words; 2 tables; 1 image |
| Empty page | `p3_2-empty-page.pdf` | PASS | `scanned-page` + `empty-page` warnings; valid DOCX |
| Malformed PDF | `phase4-malformed.pdf` | EXPECTED ERROR | `invalid-pdf` |
| Scanned PDF | `phase4-scanned.pdf` | EXPECTED ERROR | `no-extractable-text` |

**Matrix: 12/12 expected results.**

### Word-rendered pages

| Fixture | Pages | Blank pages |
| --- | ---: | ---: |
| single-page | 1 | 0 |
| multi-page | 1 | 0 |
| image | 1 | 0 |
| lists | 1 | 0 |
| columns | 1 | 0 |
| strip-form | 1 | 0 |
| malformed-form-data | 1 | 0 |
| unicode | 1 | 0 |
| unusual-fonts | 2 | 0 |
| empty-page | 1 | 0 |

Word rendering was performed locally with Microsoft Word COM. It is a verification aid, not a production dependency.

---

## 3. Strip-form verification

Synthetic non-personal strip-form content:

- Title: “STRIP FORM QUALITY GATE”
- Body: “Synthetic visible body text.”
- Section: “EXPERIENCE”
- Three visible bullets.

Result:

- Text appears once; no duplicated 36-layer copies.
- Title and section present.
- Three bullet paragraphs retained.
- DOCX reopens.
- Word renders one page.
- Malformed-form-data variant still produces a valid DOCX.

---

## 4. Link-color/hyperlink verification

Synthetic link regression:

- PDF with blue “PORTFOLIO” label and one `/URI` annotation.
- DOCX contains the label once.
- One `w:hyperlink`.
- Blue `w:color` value `1F3A93`.
- Test **PASS**.

Authorized local owner fixture (not retained):

- 6 hyperlinks.
- Blue link labels (`#1F3A93`).
- LinkedIn, TryHackMe, Portfolio and the digital-studio URL are clickable.
- Repeated/ambiguous GitHub/Live labels are blue but not linked to an incorrect single URL.

---

## 5. Security/resource checks

| Check | Result |
| --- | --- |
| CMap stream limit | 4 MiB; oversized stream returns empty mapping |
| CMap entry limit | 65,536 |
| Strip-form candidate limit | 2,048 |
| Record limit | 100,000 |
| File/page limits | 50 MB / 300 pages unchanged |
| Malformed PDF | Clear `invalid-pdf` |
| Scanned PDF | Clear `no-extractable-text` |
| Temporary output dirs | 0 after tests |
| Content in API/nginx logs | Sentinel conversion produced no content logs |
| External requests | 0 external in current network audit |
| Phase 4 security | 13/13 |
| Production smoke | 27/27 |

No document content was found in logs during the sentinel check. No new dependency or network path was added.

---

## 6. Commands run

```powershell
npm run typecheck
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -o addopts="" -q

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:conversion
npm run test:conversion:security
npm run test:phase10:production
npm run test:phase9:network
```

Additional quality-gate script: `.apos/quality_gate.py` (synthetic fixtures only). Evidence: `.apos/quality-gate/results.json`.

---

## 7. Changed files

Application changes:

- `apps/apos-api/app/conversion/pdf_common.py`
- `apps/apos-api/app/conversion/pdf_to_word.py`
- `apps/apos-api/tests/test_converters.py`

No frontend, dependency, registry-status, acquired-repository, Git, license, notices/SBOM, live-APOS or infrastructure changes.

---

## 8. Limitations

- Editable Word output is an approximate flow reconstruction.
- The corrected resume currently renders as **two pages**.
- Exact one-page visual layout is not supported.
- Normal list/column conversion preserves content but does not guarantee exact bullet/column layout.
- Synthetic strip-form images encoded as nested image forms are not extracted; direct embedded images, including the owner fixture, are preserved.
- Ambiguous repeated link labels are colored but not hyperlinked to an arbitrary target.
- Owner manual acceptance remains pending.

---

## 9. Conclusion

**PDF-to-Word regression: PASS WITH DOCUMENTED LIMITATIONS.**  
**BUG-001 duplication: fixed.**  
**BUG-002 link colors: fixed.**  
**Security/resource checks: pass.**  
**Owner acceptance: NOT CLAIMED.**
