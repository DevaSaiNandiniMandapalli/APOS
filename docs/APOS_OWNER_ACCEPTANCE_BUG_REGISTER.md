# APOS Owner Acceptance Bug Register

**Date opened:** 25 November 2026  
**Status:** **2 owner-reported defects fixed and awaiting owner retest**; owner manual acceptance has not otherwise started.  
**Scope:** 55-tool local APOS build, including P3.2A PDF to Markdown and PDF to Word  
**Use with:** `docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md`, `docs/APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md`

> This register must not be pre-populated with hypothetical defects as if they were real. Add rows only when the owner observes a reproducible issue.

---

## 1. Severity definitions

| Severity | Definition | Release action |
| --- | --- | --- |
| **Critical** | Data loss, sensitive-content exposure, unexpected document upload, destructive output, security bypass, or a tool claiming success without a valid output. | Stop testing; fix before any release candidate. |
| **High** | Core advertised operation fails or produces invalid/dangerous output; no safe workaround. | Fix before release candidate. |
| **Medium** | Significant feature, accessibility or UX defect with a workaround. | Fix or record written owner acceptance. |
| **Low** | Cosmetic, wording, minor layout or non-blocking limitation. | Backlog; fix when practical. |

---

## 2. Bug workflow

1. **Report:** owner records the checklist ID and exact reproduction steps.
2. **Triage:** assign `BUG-###`, severity and affected tool.
3. **Investigate:** reproduce in a clean session; capture console/network evidence; do not modify code during triage.
4. **Fix authorization:** actual code changes require separate owner authorization and must follow the normal implementation/test gates.
5. **Fix:** document root cause and changed files.
6. **Retest:** owner repeats the original steps plus a focused regression.
7. **Regression:** run the affected suite and relevant existing suites.
8. **Close:** record retest evidence and owner acceptance.
9. **Launch gate:** no Critical/High open; Medium fixed or explicitly accepted in writing.

**Do not:**
- Mark a bug fixed without retest evidence.
- Weaken tests or registry claims to hide a defect.
- Mark a tool Available to work around a failure.
- Add a dependency or change architecture without separate approval.

---

## 3. Bug record template

Copy this block for each new bug:

```text
Bug ID: BUG-___
Checklist ID: __________
Affected tool/route: __________
Build/image tag: __________
Browser/OS: __________

Reproduction steps:
1.
2.
3.

Expected behavior:
__________

Actual behavior:
__________

Severity: Critical / High / Medium / Low
Evidence: screenshot/file/hash/console/network reference
Root cause (after investigation): __________
Fix status: Open / Investigating / Fixed / Won't fix / Deferred
Changed files: __________
Retest status: Not run / Pass / Fail / Blocked
Owner acceptance: __________
```

---

## 4. Bug log

| Bug ID | Checklist ID | Tool/route | Reproduction steps | Expected | Actual | Severity | Evidence | Root cause | Fix status | Retest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **BUG-001** | PC-01 | PDF to Word (`/tools/pdf-to-word`) | Convert a PDF whose page is composed of clipped LibreOffice strip forms. The authorized local owner fixture is the reported case (not retained). | One editable DOCX; each visible text run appears once; page count approximates source; profile image retained. | Repeated text (name/email/phone many times), 27 DOCX pages, 17,801 words. | **High** | Owner screenshot; local reproduction; `.apos/bug-001-fix-evidence.json`; regression test `test_pdf_to_word_reconstructs_clipped_strip_forms_once` | The PDF contains 36 clipped horizontal Form XObjects, each drawing the same `/fullpage` text layer. PDF extractors see all copies. The converter also merged lines into very large paragraphs. | **Fixed** in API converter + regression test | API **77/77**; Phase 4 **175/175**; corrected UI DOCX: 1 section, 51 paragraphs, 575 words, 1 image, 2 Word-rendered pages, each name/email/phone token once. Owner retest pending. |
| **BUG-002** | PC-01 | PDF to Word (`/tools/pdf-to-word`) | Convert a PDF with blue `/Link` annotations (LinkedIn, GitHub, TryHackMe, Portfolio, project links). | Link labels retain the original blue color; unambiguous external targets are clickable. | Links appeared black and non-clickable. | **Medium** | Owner screenshot; local DOCX inspection: 6 hyperlinks, blue `#1F3A93` runs; synthetic link regression test | DOCX generation wrote plain paragraph text and ignored PDF link annotations/color spans. | **Fixed** in API converter + regression test | API **77/77**; synthetic link test PASS; owner DOCX has 6 hyperlinks and blue link labels. Owner retest pending. |

---

### BUG-001 fix detail

- Added detection for pages composed of many clipped Form XObjects that all reference one full-page form.
- Added a bounded ToUnicode decoder and line reconstruction for that base form, so the visible text is read once.
- Prevented the fallback from affecting normal PDFs.
- Added caps for CMap size/entries, strip-form count and reconstructed records.
- Added regression test `test_pdf_to_word_reconstructs_clipped_strip_forms_once`.
- Rebuilt the local API image and retested through the actual PDF-to-Word UI.
- No other tool behavior was changed intentionally; Phase 4 and API regressions pass.

Changed files:

- `apps/apos-api/app/conversion/pdf_common.py`
- `apps/apos-api/app/conversion/pdf_to_word.py`
- `apps/apos-api/tests/test_converters.py`

### BUG-002 fix detail

- Extract `/Link` annotations and their URI actions.
- Match annotation rectangles to blue text labels.
- Write blue `#1F3A93` runs for link labels.
- Add clickable hyperlinks for unambiguous external targets.
- Add synthetic link regression test.

The DOCX still uses a flow layout; link color is preserved, but exact PDF layout is not claimed.

---

## 4A. Release-stabilization audit findings (not owner-reported)

These findings were observed during release stabilization, not reported by the owner. They are recorded separately so the owner bug log remains a record of actual manual acceptance findings.

| ID | Severity | Finding | Fix status | Retest |
| --- | --- | --- | --- | --- |
| STAB-01 | Medium (test harness) | Phase 10 expected “40 tools available” after registry reached 50 | **Fixed test-only** — dynamic count from `tools.ts` | **27/27 PASS** |
| STAB-02 | Medium (test harness) | Phase 4 security hardcoded `:5173` | **Fixed test-only** — `APOS_BASE_URL` | **13/13 PASS** |
| STAB-03 | Low (test harness) | Phase 9 probes hardcoded ports/stale header detail | **Fixed test-only** — env overrides/neutral detail | **17/17 PASS** |
| STAB-04 | Low (application copy) | Overview says “4 tool remains Planned” | **Open — application change requires owner approval** | Not retested |
| STAB-05 | Low (environment) | Local ports 8000/8001 occupied by unrelated services | Documented; no process killed | N/A |

STAB-04 proposed change: pluralize Conditional/Planned counts in `apps/apos-web/src/pages/Overview.tsx` and add a copy regression. Not applied.

---

## 5. Known limitations — not automatically bugs

The following are documented limitations and should not be entered as defects unless observed behavior contradicts the documented expectation:

- Scanned PDFs require OCR; PDF to Markdown cannot extract text without OCR.
- PDF to Markdown image export is not implemented; only references are provided.
- PDF to Markdown internal links, forms, comments and attachments are not preserved.
- PDF to Markdown complex columns/tables may fall back or reorder.
- Office→PDF is Conditional because LibreOffice is absent.
- Spreadsheet and Presentation Studios do not have full editors.
- PDF text editing is overlay-based, not native text replacement.
- Document Passport is unsigned; authenticity is not evaluated.
- Secure Redact output is image-only; redaction requires complete marking.
- AI runtime and Translate Document are Planned/blocked pending D5.
- Public deployment is not approved.

If the implementation fails to meet its documented limitation/warning behavior, report it as a bug.

---

## 6. Owner sign-off

| Field | Value |
| --- | --- |
| Owner/tester | — |
| Date | — |
| Total bugs reported | — |
| Critical | — |
| High | — |
| Medium | — |
| Low | — |
| Open | — |
| Fixed/retested | — |
| Deferred/accepted | — |
| Release recommendation | ☐ Accept ☐ Accept with known issues ☐ Reject |

**No bugs or approvals are recorded until the owner completes this register.**
