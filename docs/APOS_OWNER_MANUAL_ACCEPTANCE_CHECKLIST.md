# APOS Owner Manual Acceptance Checklist

**Date prepared:** 25 November 2026  
**Build under test:** Local Docker APOS at `http://127.0.0.1:8080`  
**Registry baseline:** 56 tools — **51 Available**, **1 Conditional**, **4 Planned**; 15 studios  
**Status:** **NOT EXECUTED — owner manual acceptance required**  
**Important:** No manual test in this document is marked PASS. Automated evidence does not replace owner acceptance.

---

## 1. How to use this checklist

1. Use only non-sensitive test files prepared for acceptance.
2. Record the actual browser, OS, viewport and date for every run.
3. For each test, copy the exact steps, record what happened, and attach a screenshot or downloaded file reference.
4. Mark one result: **PASS**, **FAIL** or **BLOCKED**.
5. File every failure in `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md` using the test ID.
6. Do not edit the tool or registry to make a test pass.
7. Do not mark a test PASS based only on an earlier automated report.
8. Stop and file a Critical/High bug if data is lost, a document is uploaded unexpectedly, sensitive content is exposed, or a tool claims success without output.

### Result fields

- **Actual result:** describe observed behavior, not expectation.
- **Result:** ☐ PASS ☐ FAIL ☐ BLOCKED.
- **Evidence:** screenshot name, downloaded file name, hash, console/network note.
- **Bug:** link `BUG-###` and severity.
- **Retest:** Not run / Pass / Fail / Blocked.

### Severity

| Severity | Meaning |
| --- | --- |
| **Critical** | Data loss, secret/sensitive-content exposure, unexpected upload, destructive output, security bypass. Stop testing. |
| **High** | Core operation fails or produces invalid/dangerous output; no safe workaround. |
| **Medium** | Significant feature/UX/accessibility defect with a workaround. |
| **Low** | Cosmetic, minor wording, minor layout or non-blocking limitation. |

---

## 2. Global preconditions

- [ ] Docker `apos-web-1` and `apos-api-1` are healthy.
- [ ] `http://127.0.0.1:8080/healthz` returns `ok`.
- [ ] `http://127.0.0.1:8080/api/health` returns status `ok`.
- [ ] Browser cache is cleared or a fresh private window is used.
- [ ] Test files are available under `.apos/fixtures/` or the owner’s test folder.
- [ ] Downloads folder is empty and monitored.
- [ ] Browser DevTools is available for Network/Console checks.
- [ ] No production/real user documents are used.
- [ ] Owner has a copy of `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`.

### Browser matrix

Test at least:

- [ ] Microsoft Edge current stable, desktop.
- [ ] Google Chrome current stable, desktop.
- [ ] Firefox current stable, desktop (where supported).
- [ ] 390 × 844 mobile viewport.
- [ ] 1440 × 900 desktop viewport.
- [ ] Light theme.
- [ ] Dark theme.

---

## 3. Studio coverage

| # | Studio | Available tools | Checklist section |
| ---: | --- | ---: | --- |
| 1 | PDF Essentials | 5 | §4 |
| 2 | PDF Conversion | 6 (+1 Conditional) | §5 |
| 3 | PDF Editor | 6 | §6 |
| 4 | PDF Organizer & Layout | 6 | §7 |
| 5 | PDF Security & Signature | 4 | §8 |
| 6 | PDF Repair & Optimization | 3 | §9 |
| 7 | Image Studio | 3 | §10 |
| 8 | OCR & Scanning | 1 | §11 |
| 9 | Document Studio | 3 | §12 |
| 10 | Spreadsheet Studio | 2 | §13 |
| 11 | Presentation Studio | 1 | §14 |
| 12 | AI Studio | 1 Available (+4 Planned) | §15 |
| 13 | Automation Studio | 2 | §16 |
| 14 | Utility Studio | 4 | §17 |
| 15 | Developer Studio | 3 | §18 |

---

## 4. PDF Essentials — 5 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PE-01 | Merge PDF | Open `/tools/merge-pdf`; upload `sample-2page.pdf` and `sample-3page.pdf`; confirm order; click **Merge 2 PDFs**; download and reopen. | Output has 5 pages in correct order; source files unchanged; download opens. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PE-02 | Split PDF | Open `/tools/split-pdf`; upload `sample-3page.pdf`; choose a range split that produces two outputs; generate; download ZIP; reopen each PDF. | ZIP contains expected outputs with correct page counts/order; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PE-03 | Compress PDF | Open `/tools/compress-pdf`; upload `p1_2-image-heavy.pdf`; choose recommended mode; download; compare measured size and reopen. | Real measured reduction or honest “no reduction”; page count/content preserved; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PE-04 | Rotate PDF | Open `/tools/rotate-pdf`; upload `sample-3page.pdf`; rotate page 1 by 90°; download; reopen in a PDF reader. | Page 1 is rotated 90°; other pages unchanged; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PE-05 | Extract Pages | Open `/tools/extract-pages`; upload `sample-3page.pdf`; select page 3 then page 1; extract; download; reopen. | Output contains selected pages in selected order; page dimensions/content preserved; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 5. PDF Conversion — 6 Available + 1 Conditional

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PC-01 | PDF to Word | Open `/tools/pdf-to-word`; upload `phase4-report.pdf`; acknowledge local-service disclosure; convert; download DOCX; open in Word/LibreOffice. | Editable DOCX with text, table and image; local-service disclosure shown; source unchanged; file reopens. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-02 | PDF to Excel | Open `/tools/pdf-to-excel`; upload `phase4-table.pdf`; convert; download XLSX; open. | Sheets/table cells present; numeric identifiers preserved as expected; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-03 | PDF to PowerPoint | Open `/tools/pdf-to-powerpoint`; upload `phase4-report.pdf`; convert; download PPTX; open. | Slides preserve order/text/image; positioning approximate but readable; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-04 | PDF to Images | Open `/tools/pdf-to-images`; upload `phase4-report.pdf`; select PNG and 150 DPI; export; download ZIP; open images. | Expected number of PNGs; page dimensions/order correct; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-05 | PDF to Markdown | Open `/tools/pdf-to-markdown`; upload `phase4-report.pdf`; convert; download `.md`; inspect preview/download. | Structured Markdown with headings, paragraphs, table, image reference and page markers; source unchanged. Use the focused P3.2A checklist for full coverage. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-06 | Images to PDF | Open `/tools/images-to-pdf`; upload `phase7-alpha.png`, `phase7-photo.jpg` and `sample.webp`; create; download. | Three pages in order; image content visible; page size/orientation as selected; source images unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-07 | PDF to HTML | Open `/tools/pdf-to-html`; upload `phase4-report.pdf`; convert; preview; download `.html`; open in browser. | Semantic HTML with page sections, headings, table, safe links, image reference; preview sandboxed; source unchanged; no external requests. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| PC-C1 | Office to PDF (Conditional) | Open `/tools/office-to-pdf`; inspect status; try a DOCX/XLSX/PPTX. | Tool clearly reports **Conditional** because LibreOffice is absent; no fake conversion; no enabled conversion button that produces output. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 6. PDF Editor — 6 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ED-01 | Edit PDF Text | Open `/tools/edit-pdf-text`; upload `sample-3page.pdf`; add a text overlay; move/resize; undo/redo; download; reopen. | Overlay appears in exported PDF; original text remains; undo/redo works; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| ED-02 | Watermark PDF | Open `/tools/watermark-pdf`; upload `sample-3page.pdf`; add text watermark to all pages; download. | Watermark appears on all selected pages; original content remains; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| ED-03 | Add Page Numbers | Open `/tools/page-numbers`; upload `sample-3page.pdf`; set start number 10 and bottom-center; download; reopen. | Correct page numbers on selected pages; formatting/position acceptable; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| ED-04 | Fill PDF Forms | Open `/tools/fill-pdf-form`; upload `p1_3-form-all.pdf`; fill text, checkbox, radio and dropdown fields; download; reopen. | Values persist; fields remain editable unless flattening is explicitly selected; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| ED-05 | Create PDF Forms | Open `/tools/create-pdf-form`; upload a PDF or start blank; add text, checkbox, radio and dropdown fields; create; download; reopen. | Real AcroForm fields exist; values/defaults correct; page content preserved; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| ED-06 | Edit PDF Forms | Open `/tools/edit-pdf-form`; upload `p1_3-form-all.pdf`; rename a field, change properties, remove one field; download; reopen. | Changes persist; other values/content preserved; no dangling fields; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 7. PDF Organizer & Layout — 6 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OR-01 | Reorder Pages | Open `/tools/reorder-pages`; upload `sample-3page.pdf`; move page 3 to first; undo/redo; download. | Exported page order matches UI; undo/redo works; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| OR-02 | Delete PDF Pages | Open `/tools/delete-pages`; upload `sample-3page.pdf`; delete page 2; download; try deleting all pages. | Output has 2 pages; delete-all is blocked; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| OR-03 | Duplicate PDF Pages | Open `/tools/duplicate-pages`; upload `sample-3page.pdf`; duplicate page 2; download. | Output page count/order matches duplication; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| OR-04 | Add Blank PDF Pages | Open `/tools/add-blank-pages`; upload `sample-3page.pdf`; insert 2 blank A4 landscape pages at the start; download. | 5 pages; first two blank with chosen size; original pages follow in order; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| OR-05 | N-up Layout | Open `/tools/nup-layout`; upload `sample-3page.pdf`; choose 4-up; download; reopen. | Expected sheet count; page content scaled/embedded, not screenshots; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| OR-06 | Crop PDF | Open `/tools/crop-pdf`; upload `phase5-rotated.pdf`; apply a visible crop to page 1; download; inspect page box. | CropBox changes as selected; MediaBox/content preserved; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 8. PDF Security & Signature — 4 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SE-01 | Protect PDF | Open `/tools/protect-pdf`; upload `sample-3page.pdf`; set a test user/owner password; download; try opening with correct and wrong password. | Output requires the password; wrong password fails; correct password opens 3 pages; source unchanged; passwords not stored/displayed. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| SE-02 | Unlock PDF | Open `/tools/unlock-pdf`; upload `sample-protected.pdf`; enter its test password; download; reopen. | Output opens without password; page count/content preserved; source unchanged; no password cracking claim. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| SE-03 | Sign PDF | Open `/tools/sign-pdf`; upload `sample-3page.pdf`; use the test PKCS#12 certificate; sign; download; re-upload and verify. | Signature field/signature exists and validates cryptographically; self-signed trust is reported honestly as untrusted; test password not stored. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| SE-04 | Redact PDF | Open `/tools/redact-pdf`; upload `p1_4-text.pdf`; mark the secret text/region; confirm permanent redaction; download; reopen and search. | Output is image-only; original text/forms/annotations/attachments/metadata removed; selected region black; unrelated content visible; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 9. PDF Repair & Optimization — 3 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| RP-01 | Repair PDF | Open `/tools/repair-pdf`; upload `phase6-damaged-xref.pdf`; repair; download; reopen. | Output reopens with the same usable page count; no fabricated pages; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| RP-02 | Optimize PDF | Open `/tools/optimize-pdf`; upload `phase4-report.pdf`; optimize; download; compare reported actual bytes and reopen. | Output reopens; measured size reported honestly, including growth if applicable; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| RP-03 | Flatten PDF | Open `/tools/flatten-pdf`; upload `p1_3-form-all.pdf`; flatten; download; reopen. | AcroForm fields removed; visible field text remains; non-form content preserved; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 10. Image Studio — 3 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| IM-01 | Image Converter | Open `/tools/image-convert`; upload `phase7-alpha.png`, `phase7-photo.jpg` and `phase7-sample.gif`; convert to PNG/JPEG/WebP; download individually/ZIP. | Outputs decode correctly; dimensions/alpha as selected; source images unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| IM-02 | Image Compressor | Open `/tools/image-compress`; upload `phase7-photo.jpg`; choose quality/scale; compress; download. | Output is smaller when genuinely possible; dimensions/quality reported; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| IM-03 | Image Resize | Open `/tools/image-resize`; upload `phase7-exif.jpg`; resize by percentage with aspect lock; download. | EXIF orientation respected; output dimensions match settings; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 11. OCR & Scanning — 1 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OC-01 | OCR PDF | Open `/tools/ocr-pdf`; upload `phase6-scan.pdf`; run OCR; download searchable PDF; reopen/select text. | Output page count preserved; searchable text layer contains expected scan text; English OCR limitation shown; no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 12. Document Studio — 3 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DO-01 | Word to PDF | Open `/tools/word-to-pdf`; upload `phase4-office.docx`; convert; download PDF; reopen. | Text/headings/tables visible; layout approximate but readable; source DOCX unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| DO-02 | Markdown to PDF | Open `/tools/markdown-to-pdf`; upload `phase4-markdown.md`; preview; generate PDF; download. | Headings/lists/tables/code render; raw HTML not executed; external images not fetched; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| DO-03 | Extract Text | Open `/tools/extract-text`; upload `phase4-report.pdf`; export TXT and Markdown; inspect; also try `phase4-scanned.pdf`. | Text and page markers present; scanned PDF reports no text/OCR guidance; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 13. Spreadsheet Studio — 2 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SS-01 | Excel to PDF | Open `/tools/excel-to-pdf`; upload `phase7-sample.xlsx`; convert; download; reopen. | Both sheets represented; formula text/cached values shown without recalculation; charts/macros limitations shown; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| SS-02 | CSV to PDF | Open `/tools/csv-to-pdf`; upload `phase7-sample.csv`; convert; download; inspect pages. | Quoted fields/newlines preserved; header repeats on long table; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 14. Presentation Studio — 1 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-01 | PowerPoint to PDF | Open `/tools/powerpoint-to-pdf`; upload `phase7-sample.pptx`; convert; download; reopen. | Slide order/size/text/pictures/simple tables preserved; animations/charts/media limitations shown; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 15. AI Studio — 1 Available + 4 Planned

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AI-01 | Summarize Document | Open `/tools/summarize-document`; upload `phase8-summary.txt` and `phase4-report.pdf`; generate; download. | Local extractive summary using source sentences; no model/provider/external request; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| AI-P1 | Translate Document | Open `/tools/translate-document`; inspect page. | Shows **Planned**; no provider controls, no fake output, no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| AI-P2 | AI Assistant | Open `/tools/ai-assistant`; inspect page. | Shows **Planned**; no fake chat/run control, no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| AI-P3 | Generative Summary | Open `/tools/generative-summary`; inspect page. | Shows **Planned**; local extractive tool remains separate; no fake generative output. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| AI-P4 | AI Document Agent | Open `/tools/ai-document-agent`; inspect page. | Shows **Planned**; no agent/tool execution, no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 16. Automation Studio — 2 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AU-01 | Batch Convert | Open `/tools/batch-convert`; upload a mixed queue (3 images + 1 PDF/text); start; observe per-file status; download ZIP; retry a failed/skipped item if available. | Per-file statuses; successful outputs only in ZIP; failures isolated/retryable; source files unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| AU-02 | Workflow Builder | Open `/tools/workflow-builder`; upload `sample-3page.pdf`; add rotate, crop and page-number steps; run; download; reopen. | Steps execute in order; page count/rotation/crop/numbering match; source unchanged; no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 17. Utility Studio — 4 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UT-01 | PDF Metadata | Open `/tools/pdf-metadata`; upload `phase3-metadata.pdf`; inspect. | Title/author/subject/page count/dates shown accurately; no document mutation. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| UT-02 | Verify & Compare | Open `/tools/verify-compare`; upload `phase8-compare-a.pdf` and `phase8-compare-b.pdf`; generate report; download. | Report identifies changed page; visual diff output present; source files unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| UT-03 | Document Passport | Open `/tools/document-passport`; upload `p1_4-text.pdf`; generate; download JSON; re-import; verify same file; verify a different file. | Matching fingerprint for same bytes; mismatch for different/modified file; authenticity explicitly **not evaluated**; no upload. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| UT-04 | Page Counter | Open `/tools/page-counter`; upload `sample-2page.pdf` and `sample-3page.pdf`; inspect; also try encrypted fixture. | Total 5 pages; per-file details correct; encrypted PDF does not produce a fabricated page count. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 18. Developer Studio — 3 Available

| ID | Tool | Preconditions and exact manual steps | Expected result | Actual result | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DV-01 | PDF to JSON | Open `/tools/pdf-to-json`; upload `phase4-report.pdf`; export; inspect JSON. | Versioned schema; page geometry/text items present; source unchanged; no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| DV-02 | PDF Inspector | Open `/tools/pdf-inspector`; upload `phase6-form.pdf`; inspect. | Forms/pages/structure reported; document text not returned; local service only; source unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| DV-03 | API Playground | Open `/tools/api-playground`; run health GET; inspect endpoint dropdown. | Production build exposes only safe endpoints; development-only endpoints are hidden; no arbitrary URL/proxy; no external request. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 19. Cross-cutting acceptance tests

| ID | Test | Steps | Expected | Actual | Result | Evidence | Bug / severity / retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| X-01 | Upload validation | Try a renamed non-PDF `.pdf`, an encrypted PDF, a malformed PDF and an oversized file in PDF tools. | Clear rejection; no fake success; no partial output. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-02 | Privacy/network | With DevTools Network open, run representative browser-local and local-service tools. | Browser-local tools make no document upload; local-service disclosure is explicit; no external origins. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-03 | Source preservation | Hash representative source files before/after operations. | Source files remain unchanged. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-04 | Mobile responsiveness | Use 390 × 844; run at least Merge, PDF to Markdown, Redact, Passport and Forms. | No page-level horizontal overflow; controls usable; intentional table/preview scroll only. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-05 | Accessibility | Keyboard-only run of a browser-local and a local-service tool; check labels, focus and progress announcements. | All controls reachable; focus visible; labels present; progress/status announced; no keyboard trap. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-06 | Dark/light | Repeat representative tools in both themes. | Readable contrast; warnings/errors visible; no broken layout. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-07 | Download integrity | Download outputs from each studio; reopen with an independent reader/parser. | Files open; content/page count/cells/text match expected; no truncation. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-08 | Error handling | Cancel a long operation; open a tool with no file; try an unsupported file. | Clear errors; cancellation works; no stuck spinner; no false success. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-09 | Large-file behavior | Use a 300-page PDF and a file near the 50 MB limit in PDF to Markdown; use per-tool limits elsewhere. | Accepted within limits or rejected clearly; no crash; progress/cancel responsive. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |
| X-10 | Browser compatibility | Run representative flows in Edge, Chrome and Firefox. | No browser-specific failure; PDF.js/Canvas/download behavior acceptable. | Not run | ☐ PASS ☐ FAIL ☐ BLOCKED |  |  |

---

## 20. Owner sign-off

| Field | Value |
| --- | --- |
| Owner/authorized tester | — |
| Date | — |
| Build/image tag | `p3.2a-local` |
| Browser/OS | — |
| Tests executed | — |
| PASS count | — |
| FAIL count | — |
| BLOCKED count | — |
| Critical/High bugs open | — |
| Medium bugs accepted | — |
| Acceptance result | ☐ ACCEPT ☐ ACCEPT WITH LIMITATIONS ☐ REJECT |
| Signature/record reference | — |

**This checklist is not executed until the owner completes the fields above. No PASS is claimed by this document.**
