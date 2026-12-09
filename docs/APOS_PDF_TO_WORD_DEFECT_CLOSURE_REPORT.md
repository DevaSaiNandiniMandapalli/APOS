# APOS PDF-to-Word Defect Closure Report

**Date:** 25 November 2026  
**Scope:** Final technical quality gate for PDF-to-Word (BUG-001 duplication and BUG-002 link styling)  
**Build:** Local Docker `apos-api:p3.2a-local` / `apos-web:p3.2a-local` at `http://127.0.0.1:8080`  
**Status:** **TECHNICAL VERIFICATION COMPLETE — OWNER MANUAL RETEST PENDING**  
**Limitations preserved:** Approximate editable Word reconstruction; corrected resume currently renders as **two pages**; exact one-page visual replication is **not supported**.

---

## 1. Defects and root causes

### BUG-001 — duplicated hidden text layer

The PDF page is composed of **36 clipped horizontal Form XObjects**, each drawing the same full-page `/fullpage` text layer. Normal PDF text extraction sees all 36 copies. The converter also merged lines into very large paragraphs.

Result before fix:

- 27 DOCX pages.
- 17,801 words.
- Repeated name, email, phone and body text.

### BUG-002 — link colors not preserved

The PDF contains 10 `/Link` annotations and blue link labels. DOCX generation wrote plain black paragraph text and ignored the annotations/color.

Result before fix:

- LinkedIn, GitHub, TryHackMe, Portfolio and project links were black/non-clickable.

---

## 2. Fixes

### BUG-001

- Detect strip-form pages that use many clipped Form XObjects referencing one full-page form.
- Read the shared base form once with a bounded ToUnicode/CMap decoder.
- Map base records through each strip's BBox/Matrix to visible page coordinates.
- Add page-level text outside the forms (title/experience bullets).
- Reconstruct lines/paragraphs; repair clipped bullet markers.
- Preserve image blocks in vertical order and right-align top-right images.
- Use compact flow styles only for the strip-form fallback.
- Bound CMap bytes/entries, form count and record count.

### BUG-002

- Extract `/Link` annotations and URI actions.
- Match annotation rectangles to blue text labels.
- Write blue `#1F3A93` runs for link labels.
- Add clickable hyperlinks when the label has one unambiguous external target.
- Keep ambiguous repeated labels (for example multiple different GitHub targets) blue but not incorrectly linked to one URL.

---

## 3. Changed files

- `apps/apos-api/app/conversion/pdf_common.py`
  - Strip-form detection/visible-coordinate reconstruction.
  - Bounded ToUnicode decoder.
  - Page-level text merge.
  - Link annotation extraction and blue-label detection.
- `apps/apos-api/app/conversion/pdf_to_word.py`
  - Compact strip-form layout, image ordering/alignment, link-aware runs/hyperlinks.
- `apps/apos-api/tests/test_converters.py`
  - Strip-form regression.
  - Link-color/hyperlink regression.

No dependencies were added. No unrelated tool was intentionally changed.

---

## 4. Independent DOCX verification

### 4.1 Authorized local owner fixture (not retained)

The owner fixture was processed locally only; no personal content was copied into a fixture, log or report. Counts:

| Check | Result |
| --- | ---: |
| DOCX sections | **1** |
| Paragraphs | **51** |
| Words | **575** |
| Bullet paragraphs | **14** |
| Inline images | **1** |
| Hyperlinks | **6** |
| Blue link labels | Present (`#1F3A93`) |
| Name/email/phone token repeats | **1 each** |
| Title present | Yes |
| Experience bullets restored | Yes |
| Word-rendered pages | **2** |
| Blank pages | **0** |
| DOCX reopens in python-docx | Yes |
| Editable text | Yes |
| Image placement | Top right of page 1 |

The original one-page visual layout is **not** reproduced pixel-for-pixel.

### 4.2 Synthetic quality-gate matrix

See `docs/APOS_PDF_TO_WORD_REGRESSION_REPORT.md` for the full matrix. The synthetic strip-form fixture verified:

- Title/section/bullet text appears once.
- Three bullets remain bullet paragraphs.
- No duplicated strip layers.
- DOCX reopens.
- No blank pages.

A malformed-form-data variant still triggers the fallback and produces a valid DOCX without a crash.

---

## 5. Security and resource verification

| Check | Result |
| --- | --- |
| CMap stream cap | 4 MiB; oversized stream rejected |
| CMap entry cap | 65,536 entries maximum |
| Form candidate cap | 2,048 |
| Reconstructed-record cap | 100,000 |
| File/page limits | Unchanged 50 MB / 300 pages |
| Malformed PDF | Clear `invalid-pdf` error |
| Scanned PDF | Clear `no-extractable-text` error |
| Temporary files | 0 output directories after tests |
| Document content in logs | Sentinel conversion produced no content in API/nginx logs |
| External document transmission | 0 external requests in 51-route/8-operation audit |
| Phase 4 security | 13/13 |
| Production smoke | 27/27 |

No security regression was found.

---

## 6. Test results

| Suite | Result |
| --- | ---: |
| Typecheck | PASS |
| Unit | **148/148** |
| API | **77/77** |
| Phase 4 conversion | **175/175** |
| Phase 4 security | **13/13** |
| Production smoke | **27/27** |
| Network audit | 51/51 routes + 8/8 operations; 0 external |
| Quality-gate matrix | **12/12** |

The API count increased from 76 to 77 because a synthetic link-color/hyperlink regression test was added.

---

## 7. Remaining limitations

1. The output is an approximate editable Word reconstruction.
2. The corrected resume currently renders as **two pages**.
3. Exact one-page visual replication is not supported.
4. Normal flow conversion of lists/columns preserves text but does not guarantee separate bullets or column layout.
5. Ambiguous repeated link labels (multiple different GitHub/Live targets) are colored blue but not assigned an incorrect single URL.
6. A synthetic strip-form image encoded as a nested image form was not extracted; direct embedded images (including the authorized owner fixture) are preserved.

---

## 8. Owner acceptance

**OWNER ACCEPTANCE PENDING.**

The technical evidence does not constitute owner acceptance. The owner must:

1. Reconvert the authorized local PDF at `/tools/pdf-to-word`.
2. Confirm the new DOCX has correct text/content, blue links, image and acceptable two-page layout.
3. Record PASS/FAIL/BLOCKED in the acceptance register.
4. Report any remaining visual/layout issue as a new owner finding.

No owner acceptance is claimed.

---

## 9. Conclusion

**BUG-001 and BUG-002: technically fixed and regression-covered.**  
**DOCX validity/independence: verified.**  
**Security/resource checks: pass.**  
**Owner acceptance: pending.**  
**Exact one-page visual replication: not supported.**
