# APOS Release Stabilization — Tool Audit

**Date:** 25 November 2026  
**Mission:** APOS-OWNER-ACCEPTANCE-2026  
**Build:** Local Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Scope:** All 50 Available tools, 1 Conditional tool and 4 Planned tools  
**Rule:** A route returning HTTP 200 is not proof of function. Every Available tool below was exercised by a real current suite with real fixtures. Owner manual acceptance remains separate and **NOT STARTED**.

---

## 1. Current verification baseline

| Check | Current evidence |
| --- | --- |
| Registry | 15 studios; 55 tools; **50 Available / 1 Conditional / 4 Planned** |
| Routes | **70/70** (15 studios + 55 tools) |
| Typecheck | **PASS** |
| Production build | **PASS** (chunk-size warnings) |
| Unit | **148/148** |
| API | **77/77** |
| P3.2A E2E | **33/33** |
| P3.2A independent audit | **36/36 VERIFIED** |
| P1.1–P1.5 | 23/23, 24/24, 64/64, 57/57, 18/18 |
| Phase 3–8 | 138/138, 175/175, 152/152, 121/121, 139/139, 123/123 |
| Responsive/accessibility | 828/828 layout; 207/207 theme; 138/138 contrast; 2/2 keyboard |
| Network | 51/51 routes; 8/8 operations; **0 external requests** |
| Security suites | Phase 3 3/3; Phase 4 13/13; Phase 5 24/24; pipeline probes 17/17 |
| Production smoke | **27/27** after stale-harness fix |
| Docker | web/API healthy; API internal only |
| Temp output dirs | 0 before/after production performance run |

Current evidence files are under `docs/verification/`, `.apos/p3_2a-audit-evidence.json` and `.apos/p3_2-independent-*.json`.

---

## 2. Result definitions

| Result | Meaning |
| --- | --- |
| **VERIFIED** | Real execution, output integrity, error/privacy/regression evidence; no open functional defect. Owner still pending. |
| **VERIFIED WITH LIMITATIONS** | Real execution and passing regression, but a documented fidelity/independent-verification/cancellation limit applies. |
| **BLOCKED** | Cannot execute because a named dependency or approval is missing. |
| **NOT TESTED** | No implementation/runtime to test; Planned. |
| **FAILED** | Executed and failed. None of the 50 Available tools is FAILED. |

All Available tools are **OWNER ACCEPTANCE PENDING**. Automated verification is not owner acceptance.

---

## 3. PDF Essentials — 5 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Merge PDF | 200; suite loaded | Phase 3 **138/138** | 5-page output reopened; order/count; source hash | Invalid/encrypted rejected; browser-local; no temp | No upload; 0 external | Phase 3 security 3/3; 70/70 routes | **VERIFIED WITH LIMITATIONS** | PENDING PE-01 |
| Split PDF | 200; suite loaded | Phase 3 **138/138** | ZIP entries/page counts reopened | Invalid ranges rejected; browser-local | No upload; 0 external | Phase 3 security 3/3 | **VERIFIED WITH LIMITATIONS** | PENDING PE-02 |
| Compress PDF | 200; suite loaded | P1.2 **24/24** | Measured before/after; content reopened | Invalid mode/encrypted rejected; browser-local | No upload; 0 external | P1.2 security; 70/70 routes | **VERIFIED** | PENDING PE-03 |
| Rotate PDF | 200; suite loaded | Phase 3 **138/138** | Rotated output reopened | Invalid ranges rejected; browser-local | No upload; 0 external | Phase 3 security 3/3 | **VERIFIED WITH LIMITATIONS** | PENDING PE-04 |
| Extract Pages | 200; suite loaded | Phase 3 **138/138** | Selected pages/order reopened | Invalid ranges rejected; browser-local | No upload; 0 external | Phase 3 security 3/3 | **VERIFIED WITH LIMITATIONS** | PENDING PE-05 |

**Limitation:** Phase 3 merge/split/rotate/extract have strong browser E2E/reopen evidence but no independent parser in the current suite; they are classified conservatively.

---

## 4. PDF Conversion — 6 Available + 1 Conditional

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PDF to Word | 200; suite loaded | Phase 4 **175/175**; API **77/77**; strip-form + link regressions | Editable DOCX reopened; text/table/image checks; BUG-001 corrected (51 paragraphs/575 words/1 image/2 pages); BUG-002 links blue/clickable where unambiguous | Fake/empty/oversize/options rejected; job lifecycle; single-use | Local-service disclosure; 0 external | Phase 4 security 13/13 | **VERIFIED WITH LIMITATIONS** | PENDING PC-01 |
| PDF to Excel | 200; suite loaded | Phase 4 **175/175**; API tests | Real cells reopened; no-tables honest | Malformed/encrypted rejected; job lifecycle | Local service; 0 external | Phase 4 security 13/13 | **VERIFIED WITH LIMITATIONS** | PENDING PC-02 |
| PDF to PowerPoint | 200; suite loaded | Phase 4 **175/175**; API tests | Editable PPTX reopened; slide order | Malformed/encrypted rejected; job lifecycle | Local service; 0 external | Phase 4 security 13/13 | **VERIFIED WITH LIMITATIONS** | PENDING PC-03 |
| PDF to Images | 200; suite loaded | Phase 4 **175/175** | PNG/JPEG decode/count/dimensions | Page/size limits; browser-local | No upload; 0 external | Phase 4 security 13/13 | **VERIFIED WITH LIMITATIONS** | PENDING PC-04 |
| PDF to Markdown | 200; suite loaded | **33/33 E2E; 36/36 audit; 18 unit** | UTF-8 `.md`; independent recall 1.0; 28/28 + 37/37 cells | Encrypted/malformed/scanned/limits; **cancellation PASS** | No upload/API; 0 external | P3.2A security review | **VERIFIED** | PENDING PC-05/PM-01–30 |
| Images to PDF | 200; suite loaded | Phase 4 **175/175** | Pages/images reopened | Bad image/oversize rejected; browser-local | No upload; 0 external | Phase 4 security 13/13 | **VERIFIED WITH LIMITATIONS** | PENDING PC-06 |
| Office to PDF | 200; Conditional page | Capabilities inspected | **No output — honest unavailable** | Clear LibreOffice unavailable error; no fake conversion | Local service only | Conditional status | **BLOCKED — TECHNICAL DEPENDENCY** | PENDING PC-C1 |

---

## 5. PDF Editor — 6 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Edit PDF Text | 200; suite loaded | Phase 5 **152/152** | Overlay persisted; reopened | Undo/redo; invalid page; browser-local | No upload; 0 external | Phase 5 security 24/24 | **VERIFIED WITH LIMITATIONS** | PENDING ED-01 |
| Watermark PDF | 200; suite loaded | Phase 5 **152/152** | Watermark on selected pages | Invalid opacity/range; browser-local | No upload; 0 external | Phase 5 security 24/24 | **VERIFIED WITH LIMITATIONS** | PENDING ED-02 |
| Add Page Numbers | 200; suite loaded | Phase 5 **152/152** | Numbers/format persisted | Invalid format/range; browser-local | No upload; 0 external | Phase 5 security 24/24 | **VERIFIED WITH LIMITATIONS** | PENDING ED-03 |
| Fill PDF Forms | 200; suite loaded | P1.3 **64/64** | AcroForm values reopened | Required/unknown/unsupported rejected | No upload; 0 external | P1.3 security review | **VERIFIED** | PENDING ED-04 |
| Create PDF Forms | 200; suite loaded | P1.3 **64/64** | Real AcroForm fields reopened | Invalid field config rejected | No upload; 0 external | P1.3 security review | **VERIFIED** | PENDING ED-05 |
| Edit PDF Forms | 200; suite loaded | P1.3 **64/64** | Rename/update/remove persisted; pypdf | Missing/unsupported fields handled | No upload; 0 external | P1.3 security review | **VERIFIED** | PENDING ED-06 |

---

## 6. PDF Organizer & Layout — 6 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reorder Pages | 200; suite loaded | Phase 5 **152/152** | Order/undo/export reopened | Invalid order handled; browser-local | No upload; 0 external | Phase 5 security 24/24 | **VERIFIED WITH LIMITATIONS** | PENDING OR-01 |
| Delete PDF Pages | 200; suite loaded | P1.1 **23/23**; API tests | 2-page output; order/content; pypdf | Delete-all blocked; job lifecycle | No upload; 0 external | P1.1 security | **VERIFIED** | PENDING OR-02 |
| Duplicate PDF Pages | 200; suite loaded | P1.1 **23/23**; API tests | Placement/order/count; pypdf | Invalid indexes rejected; job lifecycle | No upload; 0 external | P1.1 security | **VERIFIED** | PENDING OR-03 |
| Add Blank PDF Pages | 200; suite loaded | P1.1 **23/23**; API tests | Blank size/count/order; pypdf | Invalid count/size rejected | No upload; 0 external | P1.1 security | **VERIFIED** | PENDING OR-04 |
| N-up Layout | 200; suite loaded | Phase 5 **152/152** | Sheet count/embedded pages reopened | Invalid N rejected; browser-local | No upload; 0 external | Phase 5 security 24/24 | **VERIFIED WITH LIMITATIONS** | PENDING OR-05 |
| Crop PDF | 200; suite loaded | Phase 5 **152/152** | Crop box/content reopened | Invalid box rejected; browser-local | No upload; 0 external | Phase 5 security 24/24 | **VERIFIED WITH LIMITATIONS** | PENDING OR-06 |

---

## 7. PDF Security & Signature — 4 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Protect PDF | 200; suite loaded | Phase 6 **121/121**; API tests | Password roundtrip; reopened | Invalid/empty password; job lifecycle | Local service; 0 external | API security; secrets not logged | **VERIFIED WITH LIMITATIONS** | PENDING SE-01 |
| Unlock PDF | 200; suite loaded | Phase 6 **121/121**; API tests | Unlocked output reopened | Wrong password/unencrypted rejected | Local service; 0 external | API security | **VERIFIED WITH LIMITATIONS** | PENDING SE-02 |
| Sign PDF | 200; suite loaded | Phase 6 **121/121**; API tests | PKCS#7 signature verified; expired cert honest | Wrong password/missing cert rejected | Local service; secret handling | API sign/verify tests | **VERIFIED WITH LIMITATIONS** | PENDING SE-03 |
| Redact PDF | 200; suite loaded | P1.4 **57/57** | Image-only; original text/forms/annotations removed; independent pypdf/pypdfium2 | Invalid regions/encrypted/XFA rejected | No upload; 0 external | P1.4 security review | **VERIFIED** | PENDING SE-04 |

---

## 8. PDF Repair & Optimization — 3 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Repair PDF | 200; suite loaded | Phase 6 **121/121**; API tests | Repaired PDF reopened; page count | Unrecoverable rejected; job lifecycle | Local service; 0 external | API tests | **VERIFIED WITH LIMITATIONS** | PENDING RP-01 |
| Optimize PDF | 200; suite loaded | Phase 6 **121/121**; API tests | Actual size reported; reopened | Invalid PDF rejected | Local service; 0 external | API tests | **VERIFIED WITH LIMITATIONS** | PENDING RP-02 |
| Flatten PDF | 200; suite loaded | Phase 6 **121/121**; API tests | Fields flattened; annotations preserved | No-form/encrypted rejected | Local service; 0 external | API tests | **VERIFIED WITH LIMITATIONS** | PENDING RP-03 |

---

## 9. Image Studio — 3 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Image Converter | 200; suite loaded | Phase 7 **139/139** | Output decodes; dimensions/alpha | Bad format/size rejected; browser-local | No upload; 0 external | Phase 7 security | **VERIFIED WITH LIMITATIONS** | PENDING IM-01 |
| Image Compressor | 200; suite loaded | Phase 7 **139/139** | Measured output/dimensions | Bad quality/format rejected; browser-local | No upload; 0 external | Phase 7 security | **VERIFIED WITH LIMITATIONS** | PENDING IM-02 |
| Image Resize | 200; suite loaded | Phase 7 **139/139** | Output dimensions; EXIF orientation | Invalid dimensions rejected | No upload; 0 external | Phase 7 security | **VERIFIED WITH LIMITATIONS** | PENDING IM-03 |

---

## 10. OCR & Scanning — 1 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OCR PDF | 200; suite loaded | Phase 6 **121/121** | Searchable text layer reopened | 25-page/English limits; browser-local | Local Tesseract; 0 external | Phase 6/network audit | **VERIFIED WITH LIMITATIONS** | PENDING OC-01 |

---

## 11. Document Studio — 3 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Word to PDF | 200; suite loaded | Phase 7 **139/139**; API tests | PDF reopened; content checks | Wrong extension/malformed rejected; job lifecycle | Local service; bounded ZIP | API tests | **VERIFIED WITH LIMITATIONS** | PENDING DO-01 |
| Markdown to PDF | 200; suite loaded | Phase 7 **139/139**; security tests | PDF reopened; headings/tables | Raw HTML not executed; no remote images | 0 external | Phase 4 security | **VERIFIED WITH LIMITATIONS** | PENDING DO-02 |
| Extract Text | 200; suite loaded | Phase 7 **139/139** | TXT/Markdown content/page markers | Scanned guidance; invalid rejected | No upload; 0 external | Network audit | **VERIFIED WITH LIMITATIONS** | PENDING DO-03 |

---

## 12. Spreadsheet Studio — 2 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Excel to PDF | 200; suite loaded | Phase 7 **139/139**; API tests | PDF sheets/formula text reopened | Wrong extension/malformed/macro rejected | Local service; bounded ZIP | API tests | **VERIFIED WITH LIMITATIONS** | PENDING SS-01 |
| CSV to PDF | 200; suite loaded | Phase 7 **139/139** | PDF table reopened; quoted fields | Invalid CSV rejected; formula text safe | No upload; 0 external | Phase 7 | **VERIFIED WITH LIMITATIONS** | PENDING SS-02 |

---

## 13. Presentation Studio — 1 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PowerPoint to PDF | 200; suite loaded | Phase 7 **139/139**; API tests | PDF slide order/size/text reopened | Wrong extension/malformed rejected; job lifecycle | Local service; bounded ZIP | API tests | **VERIFIED WITH LIMITATIONS** | PENDING PR-01 |

---

## 14. AI Studio — 1 Available + 4 Planned

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Summarize Document | 200; suite loaded | Phase 8 **123/123** | Extractive output with source sentences | Empty/unsupported handled; browser-local | No provider/network | P2 AI security | **VERIFIED WITH LIMITATIONS** | PENDING AI-01 |
| Translate Document | 200; Planned page | No runtime | No output | No fake controls | External AI disabled | D5/D7 | **NOT TESTED — PLANNED** | N/A — blocked |
| AI Assistant | 200; Planned page | No runtime | No output | No fake chat/run | External AI disabled | D5/D7 | **NOT TESTED — PLANNED** | N/A — blocked |
| Generative Summary | 200; Planned page | No runtime | No output | No fake generation | External AI disabled | D5/D7 | **NOT TESTED — PLANNED** | N/A — blocked |
| AI Document Agent | 200; Planned page | No runtime | No output | No agent execution | External AI disabled | D5/D7 | **NOT TESTED — PLANNED** | N/A — blocked |

---

## 15. Automation Studio — 2 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Batch Convert | 200; suite loaded | Phase 8 **123/123** | Per-file outputs/ZIP; failures isolated | Mixed formats/retry/unsupported handled; local jobs cleaned | Local service only; 0 external | Network/Phase 8 | **VERIFIED WITH LIMITATIONS** | PENDING AU-01 |
| Workflow Builder | 200; suite loaded | Phase 8 **123/123** | Ordered step output reopened | Invalid step/order handled; browser-local | No upload; 0 external | Network audit | **VERIFIED WITH LIMITATIONS** | PENDING AU-02 |

---

## 16. Utility Studio — 4 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PDF Metadata | 200; suite loaded | Phase 3 **138/138** | Metadata/page structure parsed | Encrypted/invalid handled | No upload; 0 external | Phase 3 security | **VERIFIED WITH LIMITATIONS** | PENDING UT-01 |
| Verify & Compare | 200; suite loaded | Phase 8 **123/123** | Visual diff/report opens | Mismatched page counts handled | No upload; 0 external | Network audit | **VERIFIED WITH LIMITATIONS** | PENDING UT-02 |
| Document Passport | 200; suite loaded | P1.5 **18/18** | SHA-256 match/mismatch; re-import | Malformed/tampered schema rejected | No upload; 0 external | P1.5 security review | **VERIFIED** | PENDING UT-03 |
| Page Counter | 200; suite loaded | Phase 3 **138/138** | Multi-file totals/per-file pages | Encrypted rejected honestly | No upload; 0 external | Phase 3 security | **VERIFIED WITH LIMITATIONS** | PENDING UT-04 |

---

## 17. Developer Studio — 3 Available

| Tool | Route/UI | Executed evidence | Output integrity | Error/cleanup | Privacy | Regression/security | Result | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PDF to JSON | 200; suite loaded | Phase 8 **123/123** | Schema/geometry parsed | Invalid PDF rejected | No upload; 0 external | Network audit | **VERIFIED WITH LIMITATIONS** | PENDING DV-01 |
| PDF Inspector | 200; suite loaded | Phase 8 **123/123**; API tests | Structure/forms/encryption parsed | Invalid/encrypted/page-limit handled | Local service; no text returned | API tests | **VERIFIED WITH LIMITATIONS** | PENDING DV-02 |
| API Playground | 200; suite loaded | Phase 8 **123/123** | Allowlisted responses | Dev endpoints hidden in production; no arbitrary URL | Same-origin; 0 external | Phase 10 27/27 | **VERIFIED WITH LIMITATIONS** | PENDING DV-03 |

---

## 18. Defects discovered and actions

| ID | Severity | Affected | Defect | Evidence | Root cause | Action | Retest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| STAB-01 | Medium (test harness) | Phase 10 production check | Expected “40 tools available” after registry became 55/50 | Prior official 26/27; source line | Hardcoded stale count | **Fixed** test-only: derive available count from `tools.ts` | **27/27 PASS** |
| STAB-02 | Medium (test harness) | Phase 4 security check | Hardcoded `127.0.0.1:5173`; failed against Docker `:8080` | Prior official 10/11; source line | Hardcoded target | **Fixed** test-only: `APOS_BASE_URL` configurable | **13/13 PASS** |
| STAB-03 | Low (test harness) | Phase 9 security probes | Hardcoded API/web ports; stale “Vite dev server” detail | Source lines; prior dev-only gap | Hardcoded environment | **Fixed** test-only: `APOS_API_URL`/`APOS_BASE_URL`; neutral detail | **17/17 PASS** |
| STAB-04 | Low (application copy) | Overview page | “4 tool remains Planned” grammar | Rendered body text | Missing pluralization | **Open — application source change requires owner authorization** | Not retested |
| STAB-05 | Low (environment) | Local dev | Ports 8000/8001 occupied by unrelated services | Health probes | External local processes | Documented; no process killed | N/A |
| **BUG-001** | **High** | PDF to Word | Duplicated text / 27 pages on a strip-form PDF | Owner screenshot; 17,801 words | 36 clipped forms share one full-page text layer; extractor saw all copies | **Fixed** in API converter + regression test | API 77/77; Phase 4 175/175; corrected DOCX 51 paragraphs/575 words/1 image/2 pages |
| **BUG-002** | **Medium** | PDF to Word | Link labels black/non-clickable | Owner screenshot; DOCX inspection | PDF link annotations/blue spans ignored | **Fixed** in API converter + regression test | API 77/77; 6 hyperlinks/blue labels; synthetic link test PASS |

**The owner-reported PDF-to-Word defect is fixed; owner retest is still pending. No other Available tool produced a functional FAILED result.**

### STAB-04 proposed fix (not applied)

`apps/apos-web/src/pages/Overview.tsx` renders `{toolStats.planned} tool remains Planned`. A minimal future fix would pluralize “tool/tools” for Conditional and Planned counts and add a copy regression check. This is an application change, so it remains pending owner approval.

### STAB-05 environment note

Port `8000` is occupied by a non-APOS CTF service, and `8001` is occupied by another unrelated service. The Docker API is correctly internal-only. Verification used an isolated current API on port 8010 for API probes. Do not kill unknown port owners.

---

## 19. Coverage limits

- Cancellation is explicitly verified for P3.2A; other tools expose abort/cancel UI but do not have a current per-tool cancellation assertion.
- Phase 3 merge/split/rotate/extract have browser reopen/source checks but no independent parser in the current suite.
- Phase 5 browser outputs are reopened by the browser; independent parser coverage is narrower.
- Phase 6/7/8 performance numbers were not rerun; current functional suites pass.
- Phase 9 all-scenario performance suite remains unable to complete within 40 minutes; targeted production/P3.2A measurements are current.
- Owner manual acceptance is **0/50 executed**.

---

## 20. Summary

| Classification | Count |
| --- | ---: |
| Available tools exercised | **50/50** |
| VERIFIED | **10** |
| VERIFIED WITH LIMITATIONS | **40** |
| FAILED | **0** |
| Conditional — BLOCKED (LibreOffice) | **1** |
| Planned — NOT TESTED | **4** |
| Owner accepted | **0** |

**Tool-audit classification: 50/50 EXERCISED — AUTOMATED PASS WITH DOCUMENTED LIMITATIONS — OWNER ACCEPTANCE PENDING.**
