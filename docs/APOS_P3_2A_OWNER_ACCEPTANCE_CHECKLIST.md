# APOS P3.2A Owner Acceptance Checklist — PDF to Markdown

**Date prepared:** 25 November 2026  
**Tool:** PDF to Markdown (`pdf-to-markdown`)  
**Route:** `/tools/pdf-to-markdown`  
**Build under test:** Local Docker APOS at `http://127.0.0.1:8080`  
**Status:** **NOT EXECUTED — owner acceptance required**  
**Known limitations:** See `docs/APOS_P3_2A_LIMITATIONS.md`.

> This checklist covers the focused manual acceptance for P3.2A. Do not mark any case PASS without observing the actual result. File failures in `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`.

---

## 1. Preconditions

- [ ] Docker web/API healthy.
- [ ] Route `/tools/pdf-to-markdown` loads with the **Available** badge.
- [ ] Browser DevTools is open for Network/Console checks.
- [ ] Test files prepared:
  - `phase4-report.pdf` — 3 pages, headings, table, image, two-column page, landscape page.
  - `p3_2-lists.pdf` — ordered/unordered/nested lists.
  - `phase4-table.pdf` — two pages of ruled tables.
  - `phase4-unicode.pdf` — accented Latin, Greek, Cyrillic, currency.
  - `p3_2-links.pdf` — HTTPS, mailto, unsafe test links.
  - `p3_2-injection.pdf` — HTML/Markdown injection strings.
  - `p1_4-rotated.pdf` — rotated page.
  - `p3_2-columns-complex.pdf` — three-column-like layout.
  - `p3_2-empty-page.pdf` — text page plus empty page.
  - `p3_2-header-footer.pdf` — repeated header/footer.
  - `phase4-scanned.pdf` — image-only page.
  - `sample-protected.pdf` — encrypted PDF.
  - `phase4-malformed.pdf` — malformed PDF.
  - `phase9-json-300.pdf` — exactly 300 pages.
  - A >300-page test PDF and a >50 MB test PDF prepared for limit tests (do not use real documents).
- [ ] Downloads folder empty/monitored.
- [ ] Use Edge or Chrome current stable; repeat a subset in Firefox if available.

### Result fields

For each test record:

- **Actual result** — observed behavior.
- **Result** — ☐ PASS ☐ FAIL ☐ BLOCKED.
- **Evidence** — screenshot/download filename/hash/network note.
- **Bug/severity/retest** — register ID and status.

---

## 2. Functional acceptance cases

| ID | Scenario | Exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PM-01 | Simple PDF conversion | Open tool; upload `sample-3page.pdf`; convert; preview; download `.md`; open in a text editor. | Real Markdown output; 3 page markers; text preserved; source unchanged; `.md` is UTF-8. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-02 | Heading detection | Upload `phase4-report.pdf`; convert; inspect preview and download. | H1 for title, H2 for section, H3 for subsection; no body text falsely promoted without warning. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-03 | Paragraph reconstruction | Use `phase4-report.pdf` page 1; inspect paragraphs. | Paragraph lines joined in reading order; punctuation/spacing preserved; page boundary retained. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-04 | Lists | Upload `p3_2-lists.pdf`; convert; inspect. | Unordered bullets, ordered numbers and nested indentation preserved; no blank lines between list items. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-05 | Simple tables | Upload `phase4-table.pdf`; convert; inspect both pages. | Markdown tables with header/rows; cell text/pipes escaped; second page table preserved. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-06 | Two-column PDF | Upload `phase4-report.pdf`; inspect page 2. | Left column content precedes right column content; no row-by-row interleaving; heading/notes remain in flow. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-07 | Unicode | Upload `phase4-unicode.pdf`; convert; inspect/download. | Café, naïve, résumé, Greek, Cyrillic, currency and punctuation preserved; file decodes as valid UTF-8. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-08 | External links | Upload `p3_2-links.pdf`; convert; inspect preview/download. | HTTPS and mailto links preserved; `javascript:`/`data:` links absent; preview has no unsafe link. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-09 | Image references | Upload `phase4-report.pdf`; inspect output. | Image reference present with page/dimensions or clear “dimensions unavailable”; no binary image download claim. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-10 | Rotated pages | Upload `p1_4-rotated.pdf`; convert; inspect warning and output. | Rotated text normalized; both expected text markers present; warning says order may differ. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-11 | Scanned PDF warning | Upload `phase4-scanned.pdf`; click Convert. | Clear no-selectable-text/OCR guidance; no empty `.md` presented as success. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-12 | Encrypted PDF rejection | Upload `sample-protected.pdf`. | Clear password-protected/unlock-first error; no conversion output. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-13 | Malformed PDF rejection | Upload `phase4-malformed.pdf`. | Clear invalid-PDF error; no partial output. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-14 | Page range | Upload `phase4-report.pdf`; set range `1`; select visible page markers; convert. | Only page 1 converted; `## Page 1`; no page 2 marker; page map shows one page. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-15 | Page markers — comments | Upload `phase4-report.pdf`; use default Comments; convert. | `<!-- apos:page N -->` markers for pages 1–3; preview remains readable. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-16 | Page markers — none | Upload `phase4-report.pdf`; select None; convert. | No `apos:page` comments and no `## Page N` headings; content preserved. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-17 | Markdown preview | Convert `phase4-report.pdf`; inspect preview. | Safe rendered preview; headings/table visible; raw HTML/scripts not executed; links safe; preview truncation badge if applicable. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-18 | Downloaded Markdown integrity | Download `.md`; decode with a UTF-8 validator; compare page markers/content to preview. | Valid UTF-8; no replacement characters; content matches preview (allowing Markdown rendering syntax); no truncation. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-19 | Cancellation | Upload `phase9-json-300.pdf`; start conversion; click Cancel promptly. | Cancelled state/error; no result/download; no stuck progress; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-20 | 50 MB limit | Upload a prepared >50 MB test PDF. | Clear “up to 50 MB”/file-too-large rejection; no conversion. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-21 | 300-page limit | Upload `phase9-json-300.pdf`; convert. | 300 pages accepted; 300 page markers; valid UTF-8; complete within a reasonable time. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-22 | >300-page rejection | Upload a prepared 301+ page test PDF. | Clear “up to 300 pages” rejection; no conversion. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-23 | No external document uploads | With DevTools Network open, run PM-01 and PM-18. | Zero external origins; no `/api/convert`, `/api/redact`, `/api/passport`, `/api/security` or `/api/pages` request carrying the document. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-24 | Injection/escaping | Upload `p3_2-injection.pdf`; convert; inspect preview/download. | HTML/script text escaped; no script/iframe/object/embed in preview; unsafe link syntax not emitted; output remains readable. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-25 | Ambiguous columns | Upload `p3_2-columns-complex.pdf`; convert. | Warning that multiple column-like positions were detected; no false table/perfect-order claim. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-26 | Empty page handling | Upload `p3_2-empty-page.pdf`; convert. | Text page output plus explicit “No extractable text on this page” placeholder; no silent page loss. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-27 | Header/footer flagging | Upload `p3_2-header-footer.pdf`; enable “Flag repeated headers/footers”; convert. | Header/footer content preserved; warning shown; no silent removal. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-28 | Source preservation | Hash `phase4-report.pdf` before/after PM-01. | Source SHA-256 unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-29 | Mobile layout | Repeat PM-01 at 390 × 844. | No page-level horizontal overflow; controls usable; table/preview scroll intentional. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PM-30 | Keyboard accessibility | Keyboard-only: upload, change settings, convert, inspect preview, download. | All controls reachable; focus visible; labels/status announced; no keyboard trap. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 3. Expected warnings and limitations

The owner should expect, not fail, the following documented limitations:

- Scanned/image-only PDFs produce no text and require OCR.
- Complex columns/sidebars may reorder with a warning.
- Merged, borderless, nested or multi-page tables may fall back to text.
- Image references are page-level, not exact visual placement.
- Binary image export is not provided.
- Internal link destinations, forms, comments and attachments are not preserved.
- Mathematical equations and code blocks are not converted to LaTeX/fences.
- Rotated pages may still differ in order.
- Hidden/occluded text can be extracted.
- A visual overlay/black rectangle is not secure redaction; use Secure Redact PDF.
- Markdown is not a layout format.
- 50 MB / 300 pages maximum.
- No AI/OCR/backend conversion in this tool.

Any behavior beyond these limitations should be recorded as a bug or a new limitation candidate.

---

## 4. Owner sign-off

| Field | Value |
| --- | --- |
| Owner/authorized tester | — |
| Date | — |
| Build/image tag | `p3.2a-local` |
| Browser/OS | — |
| Cases executed | — |
| PASS / FAIL / BLOCKED | — / — / — |
| Critical/High bugs | — |
| Acceptance result | ☐ ACCEPT ☐ ACCEPT WITH LIMITATIONS ☐ REJECT |
| Signature/record reference | — |

**Not executed until the owner completes the fields above. No PASS is claimed by this document.**
