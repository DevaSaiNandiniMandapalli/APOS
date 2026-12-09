# APOS Owner Acceptance Progress Register

**Date:** 25 November 2026  
**Mission:** APOS-OWNER-ACCEPTANCE-2026  
**Build:** Local Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Purpose:** Track automated verification, independent output verification and owner manual acceptance as three separate statuses.  
**Rule:** Automated verification is **not** owner acceptance. Owner manual status is **NOT TESTED** until the owner records actual results.

---

## 1. Progress summary

| Status | Count |
| --- | ---: |
| Available tools | **51** |
| Exercised by current automated suites | **51/51** |
| Automated VERIFIED | **10** |
| Automated VERIFIED WITH LIMITATIONS | **41** |
| Automated FAILED | **0** |
| Independent output verification (strong) | **10** |
| P3.2A focused cases automated | **30/30** |
| Owner manual tool cases tested | **0/51** |
| Owner P3.2A cases tested | **0/30** |
| Owner-reported bugs | **2 (BUG-001 and BUG-002 fixed; owner retest pending)** |
| Conditional tool | **1 — office-to-pdf (BLOCKED)** |
| Planned tools | **4 — NOT TESTED** |

**Overall owner acceptance: NOT STARTED — 0% complete.**

---

## 2. How to record status

| Column | Values |
| --- | --- |
| Automated | VERIFIED / VERIFIED WITH LIMITATIONS / FAILED / BLOCKED / NOT TESTED |
| Independent output | YES / PARTIAL / NO / N/A |
| Owner manual | NOT TESTED / PASS / FAIL / BLOCKED |
| Evidence | Checklist ID, screenshot/download, bug ID |

Owner MUST use:

- `docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md`
- `docs/APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md`
- `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`
- `docs/APOS_OWNER_TESTING_ENVIRONMENT_REPORT.md`

---

## 3. Available tools — automated status

| Checklist | Tool | Automated | Independent output | Owner manual | Evidence / notes |
| --- | --- | --- | --- | --- | --- |
| PE-01 | Merge PDF | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 3 138/138; reopen; no independent parser |
| PE-02 | Split PDF | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 3 138/138; ZIP/page counts |
| PE-03 | Compress PDF | VERIFIED | YES | NOT TESTED | P1.2 24/24; independent reopen |
| PE-04 | Rotate PDF | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 3 138/138 |
| PE-05 | Extract Pages | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 3 138/138 |
| PC-01 | PDF to Word | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 4 175/175; API 77/77; BUG-001/BUG-002 fixed; corrected DOCX 51 paragraphs/575 words/1 image/2 pages; links blue/clickable |
| PC-02 | PDF to Excel | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 4 175/175; API XLSX reopen |
| PC-03 | PDF to PowerPoint | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 4 175/175; API PPTX reopen |
| PC-04 | PDF to Images | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 4; decode/dimensions |
| PC-05 | PDF to Markdown | VERIFIED | YES | NOT TESTED | 33/33; 36/36 audit; pdfplumber/pypdf recall 1.0 |
| PC-06 | Images to PDF | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 4; reopened pages/images |
| PC-07 | PDF to HTML | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | P3.3 12/12 E2E; 4 unit; semantic HTML; 0 external requests |
| PC-C1 | Office to PDF | BLOCKED | N/A | NOT TESTED | LibreOffice absent; honest unavailable |
| ED-01 | Edit PDF Text | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 5 152/152; overlay only |
| ED-02 | Watermark PDF | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 5 152/152 |
| ED-03 | Add Page Numbers | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 5 152/152 |
| ED-04 | Fill PDF Forms | VERIFIED | YES | NOT TESTED | P1.3 64/64; pypdf |
| ED-05 | Create PDF Forms | VERIFIED | YES | NOT TESTED | P1.3 64/64; pypdf |
| ED-06 | Edit PDF Forms | VERIFIED | YES | NOT TESTED | P1.3 64/64; pypdf |
| OR-01 | Reorder Pages | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 5 152/152 |
| OR-02 | Delete PDF Pages | VERIFIED | YES | NOT TESTED | P1.1 23/23; API pypdf |
| OR-03 | Duplicate PDF Pages | VERIFIED | YES | NOT TESTED | P1.1 23/23; API pypdf |
| OR-04 | Add Blank PDF Pages | VERIFIED | YES | NOT TESTED | P1.1 23/23; API pypdf |
| OR-05 | N-up Layout | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 5 152/152 |
| OR-06 | Crop PDF | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 5 152/152 |
| SE-01 | Protect PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 6 121/121; API |
| SE-02 | Unlock PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 6 121/121; API |
| SE-03 | Sign PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 6 121/121; API verify |
| SE-04 | Redact PDF | VERIFIED | YES | NOT TESTED | P1.4 57/57; pypdf/pypdfium2 |
| RP-01 | Repair PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 6 121/121; API |
| RP-02 | Optimize PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 6 121/121; API |
| RP-03 | Flatten PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 6 121/121; API |
| IM-01 | Image Converter | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 7 139/139 |
| IM-02 | Image Compressor | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 7 139/139 |
| IM-03 | Image Resize | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 7 139/139 |
| OC-01 | OCR PDF | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 6 121/121; text layer reopen |
| DO-01 | Word to PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 7 139/139; API PDF reopen |
| DO-02 | Markdown to PDF | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 7 139/139; security |
| DO-03 | Extract Text | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 7 139/139 |
| SS-01 | Excel to PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 7 139/139; API |
| SS-02 | CSV to PDF | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 7 139/139 |
| PR-01 | PowerPoint to PDF | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 7 139/139; API |
| AI-01 | Summarize Document | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 8 123/123; extractive only |
| AU-01 | Batch Convert | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 8 123/123 |
| AU-02 | Workflow Builder | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 8 123/123 |
| UT-01 | PDF Metadata | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 3 138/138 |
| UT-02 | Verify & Compare | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 8 123/123 |
| UT-03 | Document Passport | VERIFIED | YES | NOT TESTED | P1.5 18/18; SHA-256 |
| UT-04 | Page Counter | VERIFIED WITH LIMITATIONS | NO | NOT TESTED | Phase 3 138/138 |
| DV-01 | PDF to JSON | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 8 123/123 |
| DV-02 | PDF Inspector | VERIFIED WITH LIMITATIONS | YES | NOT TESTED | Phase 8 123/123; API |
| DV-03 | API Playground | VERIFIED WITH LIMITATIONS | PARTIAL | NOT TESTED | Phase 8 123/123; production allowlist |

---

## 4. Planned tools — owner status

| Checklist | Tool | Automated | Owner manual | Reason |
| --- | --- | --- | --- | --- |
| AI-P1 | Translate Document | NOT TESTED | NOT TESTED | Planned; D5/D7 required |
| AI-P2 | AI Assistant | NOT TESTED | NOT TESTED | Planned; D5/D7 required |
| AI-P3 | Generative Summary | NOT TESTED | NOT TESTED | Planned; D5/D7 required |
| AI-P4 | AI Document Agent | NOT TESTED | NOT TESTED | Planned; D5/D7 required |

Owner validation is limited to confirming the page is honestly Planned and has no fake controls/external request.

---

## 5. P3.2A focused cases

| Case | Scenario | Automated | Independent | Owner manual | Evidence |
| --- | --- | --- | --- | --- | --- |
| PM-01 | Simple conversion | VERIFIED | YES | NOT TESTED | 33/33; 36/36; recall 1.0 |
| PM-02 | Heading detection | VERIFIED | YES | NOT TESTED | Report structure |
| PM-03 | Paragraph reconstruction | VERIFIED | YES | NOT TESTED | Report independent recall |
| PM-04 | Lists | VERIFIED | YES | NOT TESTED | Lists fixture; recall 1.0 |
| PM-05 | Simple tables | VERIFIED | YES | NOT TESTED | 28/28; 37/37 cells |
| PM-06 | Two-column PDF | VERIFIED | YES | NOT TESTED | Audit two-column order |
| PM-07 | Unicode | VERIFIED | YES | NOT TESTED | Recall 1.0; valid UTF-8 |
| PM-08 | External links | VERIFIED | YES | NOT TESTED | Safe links; unsafe dropped |
| PM-09 | Image references | VERIFIED | PARTIAL | NOT TESTED | Report structure image present |
| PM-10 | Rotated pages | VERIFIED | YES | NOT TESTED | Audit rotated page |
| PM-11 | Scanned PDF warning | VERIFIED | N/A | NOT TESTED | No-selectable-text guidance |
| PM-12 | Encrypted PDF rejection | VERIFIED | N/A | NOT TESTED | Password-protected error |
| PM-13 | Malformed PDF rejection | VERIFIED | N/A | NOT TESTED | Could not be read |
| PM-14 | Page range | VERIFIED | YES | NOT TESTED | Single-page/visible marker |
| PM-15 | Comments markers | VERIFIED | YES | NOT TESTED | 3 page markers |
| PM-16 | No markers | VERIFIED | N/A | NOT TESTED | `.apos/p3_2-none-marker-audit.json`: no comments/visible markers; source hash unchanged |
| PM-17 | Markdown preview | VERIFIED | N/A | NOT TESTED | Safe preview |
| PM-18 | Downloaded Markdown integrity | VERIFIED | YES | NOT TESTED | UTF-8; independent parse |
| PM-19 | Cancellation | VERIFIED | N/A | NOT TESTED | Audit cancellation |
| PM-20 | 50 MB limit | VERIFIED | N/A | NOT TESTED | 51 MB rejected |
| PM-21 | 300-page limit | VERIFIED | PARTIAL | NOT TESTED | 300 pages; 1,268 ms E2E |
| PM-22 | >300-page rejection | VERIFIED | N/A | NOT TESTED | 301 pages rejected |
| PM-23 | No external uploads | VERIFIED | N/A | NOT TESTED | 0 external; no API |
| PM-24 | Injection/escaping | VERIFIED | N/A | NOT TESTED | No scripts/unsafe links |
| PM-25 | Ambiguous columns | VERIFIED | N/A | NOT TESTED | Warning shown |
| PM-26 | Empty page handling | VERIFIED | N/A | NOT TESTED | Placeholder |
| PM-27 | Header/footer flagging | VERIFIED | N/A | NOT TESTED | Preserved + warning |
| PM-28 | Source preservation | VERIFIED | N/A | NOT TESTED | Source hash unchanged |
| PM-29 | Mobile layout | VERIFIED | N/A | NOT TESTED | 390×844; 0 overflow |
| PM-30 | Keyboard accessibility | VERIFIED | N/A | NOT TESTED | Focus reached control |

**P3.2A automated: 30/30 covered. Owner: 0/30.**

---

## 6. Cross-cutting cases

| Case | Area | Automated | Owner manual | Notes |
| --- | --- | --- | --- | --- |
| X-01 | Upload validation | VERIFIED | NOT TESTED | API probes: fake PDF/DOCX, traversal, limits |
| X-02 | Privacy/network | VERIFIED | NOT TESTED | 51/51 routes + 8/8 ops; 0 external |
| X-03 | Source preservation | VERIFIED | NOT TESTED | Suite source hashes; P3.2A audit |
| X-04 | Mobile responsiveness | VERIFIED | NOT TESTED | 828/828 layout; 390×844 |
| X-05 | Accessibility | VERIFIED WITH LIMITATIONS | NOT TESTED | 2/2 keyboard; no screen-reader audit |
| X-06 | Dark/light themes | VERIFIED | NOT TESTED | 207/207 theme checks |
| X-07 | Download integrity | VERIFIED | NOT TESTED | Outputs reopened/parsed |
| X-08 | Error handling/cancellation | VERIFIED WITH LIMITATIONS | NOT TESTED | Errors broad; cancellation fully verified only for P3.2A |
| X-09 | Large-file behavior | VERIFIED WITH LIMITATIONS | NOT TESTED | P3.2A 50 MB/300 pages; other tools limits only |
| X-10 | Browser compatibility | PARTIAL | NOT TESTED | Edge/Chromium current; Firefox not automated |

---

## 7. Owner sign-off

| Field | Value |
| --- | --- |
| Owner/authorized tester | — |
| Start date | — |
| Completion date | — |
| 51-tool cases executed | 0/51 |
| P3.2A cases executed | 0/30 |
| Cross-cutting cases executed | 0/10 |
| PASS count | — |
| FAIL count | — |
| BLOCKED count | — |
| Critical/High bugs open | — |
| Acceptance result | ☐ ACCEPT ☐ ACCEPT WITH LIMITATIONS ☐ REJECT |
| Signature/record | — |

**This register does not claim any owner acceptance. Owner manual status remains NOT TESTED until the owner records evidence.**

---

## 8. Recommended owner sequence

1. Execute PM-01–PM-30.
2. Execute PE/PC/ED/OR/SE/RP/IM/OC/DO/SS/PR.
3. Execute AI-01 and verify the four Planned pages.
4. Execute AU/UT/DV.
5. Execute X-01–X-10.
6. File every failure in the bug register.
7. Retest only after authorized fixes.

---

## 9. Current acceptance classification

**Automated verification: PASS WITH DOCUMENTED LIMITATIONS.**  
**Independent output verification: STRONG FOR 10 TOOLS; PARTIAL/NO FOR THE REST.**  
**Owner manual acceptance: NOT STARTED (0/51 tools; 0/30 P3.2A cases).**
