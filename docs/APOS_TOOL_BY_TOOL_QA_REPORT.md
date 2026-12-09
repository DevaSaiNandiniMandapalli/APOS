# APOS Tool-by-Tool QA Report

**Date:** 25 November 2026  
**Scope:** All 51 Available tools, the 1 Conditional tool and the 4 Planned tools (P3.3 PDF to HTML added 27 November 2026)  
**Build:** Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Verdict rule:** Automated evidence is reported separately from owner manual acceptance. **No tool is owner-accepted.**

---

## 1. Method and limits

Each Available tool was checked against the same thirteen criteria:

1. Route exists.
2. Interface loads.
3. Inputs validated.
4. Real operation works.
5. Output is genuine.
6. Output reopens or is independently parseable where applicable.
7. Errors handled.
8. Cancellation works where supported.
9. Temporary resources cleaned up.
10. Privacy behavior correct.
11. Accessibility acceptable.
12. Mobile layout usable.
13. Regression tests exist.

Evidence sources are current unless explicitly marked historical:

- Route: Phase 9 route audit, **71/71** (15 studios + 56 tools) on `:8080`.
- Responsive/accessibility: Phase 9, **840/840 layout, 210/210 theme, 140/140 contrast, 2/2 keyboard** (P3.3 added).
- Network: Phase 9, **51/51 routes, 8/8 operations, 0 external requests**.
- Functional suites: P1.1 23/23, P1.2 24/24, P1.3 64/64, P1.4 57/57, P1.5 18/18; Phase 3 138/138, Phase 4 175/175, Phase 5 152/152, Phase 6 121/121, Phase 7 139/139, Phase 8 123/123; P3.2A 33/33 plus 36/36 audit.
- API: 75/75 tests covering validation, lifecycle, cleanup, signing, redaction, forms, pages and inspectors.
- Security: Phase 3 3/3; Phase 4 13/13 on `:8080` audit copy; Phase 5 24/24; API probes 16/17 with one development-header gap; production headers verified separately.

**Important limits:**

- Phase suite counts cover multiple tools. A phase total does not mean every tool received 175 or 152 individual checks.
- Cancellation is only independently verified for P3.2A. Other tools expose cancel/abort behavior, but it is not uniformly measured.
- Temporary cleanup is verified for server job lifecycles and orphan reaping, but not for every error path of every tool.
- Accessibility/responsive checks are automated and global; they do not replace keyboard/screen-reader owner testing.
- Owner manual acceptance is **PENDING** for all 50 tools.

### Evidence legend

| Code | Meaning |
| --- | --- |
| **R** | Route/load check passed |
| **F** | Functional browser/API suite passed |
| **O** | Output reopen/independent parse check passed |
| **V** | Invalid/encrypted/malformed/oversized input handling tested |
| **C** | Cancellation specifically verified |
| **T** | Server temp/job lifecycle + cleanup tested |
| **P** | Privacy/network or local-service disclosure verified |
| **A** | Global responsive/accessibility suite passed |
| **G** | Current regression suite passed |
| **NS** | Not separately verified in current evidence |

---

## 2. PDF Essentials — 5 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Merge PDF | PASS | Phase 3 138/138 | 5-page output; order/count reopened; source hash | Invalid/encrypted rejected; cancel NS | Browser-local; no temp | No upload; network audit | PASS | **AUTOMATED PASS — OWNER PENDING (PE-01)** |
| Split PDF | PASS | Phase 3 138/138 | ZIP entries and page counts reopened | Invalid ranges rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (PE-02)** |
| Compress PDF | PASS | P1.2 24/24 | Measured before/after; content reopened | Invalid mode/encrypted rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (PE-03)** |
| Rotate PDF | PASS | Phase 3 138/138 | Rotated output reopened | Invalid ranges rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (PE-04)** |
| Extract Pages | PASS | Phase 3 138/138 | Selected order/count reopened | Invalid ranges rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (PE-05)** |

---

## 3. PDF Conversion — 7 Available + 1 Conditional

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PDF to Word | PASS | Phase 4 175/175; API tests | Editable DOCX reopened; text/table/image checks | Fake PDF/empty/oversize/options rejected; cancel NS | Job TTL/single-use download tested | Local service; 13/13 security; no external | PASS | **AUTOMATED PASS — OWNER PENDING (PC-01)** |
| PDF to Excel | PASS | Phase 4 175/175; API tests | Real cells reopened; no-tables honest result | Malformed/encrypted rejected; cancel NS | Job lifecycle tested | Local service; no external | PASS | **AUTOMATED PASS — OWNER PENDING (PC-02)** |
| PDF to PowerPoint | PASS | Phase 4 175/175; API tests | Editable PPTX reopened; slide order | Malformed/encrypted rejected; cancel NS | Job lifecycle tested | Local service; no external | PASS | **AUTOMATED PASS — OWNER PENDING (PC-03)** |
| PDF to Images | PASS | Phase 4 175/175 | PNG/JPEG decode, dimensions, count | Page/size limits; cancel NS | Browser-local | No upload; 13/13 security | PASS | **AUTOMATED PASS — OWNER PENDING (PC-04)** |
| PDF to Markdown | PASS | 33/33 E2E; 18 unit; 36/36 audit | UTF-8 `.md`; independent pdfplumber/pypdf recall/table cells | Scanned/encrypted/malformed/limits tested; **cancel PASS** | Browser-local | 0 external; no API upload | PASS | **COMPLETE AND VERIFIED — OWNER PENDING (PC-05 / PM-01–30)** |
| PDF to HTML | PASS | P3.3 12/12 E2E; 4 unit; production build | Semantic HTML; headings/table/page sections; safe links; UTF-8 | Scanned/encrypted rejected; injection escaped; mobile PASS | Browser-local; 0 external | Sandboxed preview; CSP; no API | PASS | **VERIFIED WITH LIMITATIONS — OWNER PENDING (PC-07)** |
| Images to PDF | PASS | Phase 4 175/175 | Pages/images reopened | Bad image/oversize rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (PC-06)** |
| Office to PDF | PASS | Not functional; capability honest | No output produced | Returns clear unavailable error | N/A | Local service only | PASS | **CONDITIONAL — LIBREOFFICE ABSENT (PC-C1)** |

---

## 4. PDF Editor — 6 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Edit PDF Text | PASS | Phase 5 152/152 | Overlay persisted in reopened PDF | Undo/redo; invalid page NS; cancel NS | Browser-local | No upload; 24/24 security | PASS | **AUTOMATED PASS — OWNER PENDING (ED-01)** |
| Watermark PDF | PASS | Phase 5 152/152 | Watermark on all selected pages | Invalid opacity/range rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (ED-02)** |
| Add Page Numbers | PASS | Phase 5 152/152 | Numbers/format persisted | Invalid format/range rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (ED-03)** |
| Fill PDF Forms | PASS | P1.3 64/64 | AcroForm values reopened | Required/unknown/unsupported values rejected; cancel NS | Browser-local | No upload | PASS | **COMPLETE AND VERIFIED — OWNER PENDING (ED-04)** |
| Create PDF Forms | PASS | P1.3 64/64 | Real AcroForm fields reopened | Invalid field config rejected; cancel NS | Browser-local | No upload | PASS | **COMPLETE AND VERIFIED — OWNER PENDING (ED-05)** |
| Edit PDF Forms | PASS | P1.3 64/64 | Rename/update/remove persisted | Missing/unsupported fields handled; cancel NS | Browser-local | No upload | PASS | **COMPLETE AND VERIFIED — OWNER PENDING (ED-06)** |

---

## 5. PDF Organizer & Layout — 6 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reorder Pages | PASS | Phase 5 152/152 | Exported order matches UI; undo/redo | Invalid order handled; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (OR-01)** |
| Delete PDF Pages | PASS | P1.1 23/23 | Remaining pages reopened | Delete-all rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (OR-02)** |
| Duplicate PDF Pages | PASS | P1.1 23/23 | Placement/count reopened | Invalid indexes rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (OR-03)** |
| Add Blank PDF Pages | PASS | P1.1 23/23 | Blank size/count/order reopened | Invalid count/size rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (OR-04)** |
| N-up Layout | PASS | Phase 5 152/152 | Sheet count/embedded pages reopened | Invalid N rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (OR-05)** |
| Crop PDF | PASS | Phase 5 152/152 | Crop box/content reopened | Invalid box rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (OR-06)** |

---

## 6. PDF Security & Signature — 4 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Protect PDF | PASS | Phase 6 121/121; API tests | Password roundtrip; reopened | Invalid/empty password handled; cancel NS | Job lifecycle tested | Local service; no external | PASS | **AUTOMATED PASS — OWNER PENDING (SE-01)** |
| Unlock PDF | PASS | Phase 6 121/121; API tests | Unlocked output reopened | Wrong password/unencrypted rejected; cancel NS | Job lifecycle tested | Local service | PASS | **AUTOMATED PASS — OWNER PENDING (SE-02)** |
| Sign PDF | PASS | Phase 6 121/121; API tests | PKCS#7 signature verified; expired cert honest | Wrong password/missing cert rejected; cancel NS | Job lifecycle tested | Local service; secret handling tests | PASS | **AUTOMATED PASS — OWNER PENDING (SE-03)** |
| Redact PDF | PASS | P1.4 57/57 | Image-only output; text/forms/annotations removed | Invalid regions/encrypted/XFA rejected; cancel NS | Browser-local | No upload | PASS | **COMPLETE AND VERIFIED — OWNER PENDING (SE-04)** |

---

## 7. PDF Repair & Optimization — 3 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Repair PDF | PASS | Phase 6 121/121; API tests | Repaired output reopened; page count | Unrecoverable rejected; cancel NS | Job lifecycle tested | Local service | PASS | **AUTOMATED PASS — OWNER PENDING (RP-01)** |
| Optimize PDF | PASS | Phase 6 121/121; API tests | Actual size reported; reopened | Invalid PDF rejected; cancel NS | Job lifecycle tested | Local service | PASS | **AUTOMATED PASS — OWNER PENDING (RP-02)** |
| Flatten PDF | PASS | Phase 6 121/121; API tests | Fields flattened; annotations preserved | No-form/encrypted rejected; cancel NS | Job lifecycle tested | Local service | PASS | **AUTOMATED PASS — OWNER PENDING (RP-03)** |

---

## 8. Image Studio — 3 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Image Converter | PASS | Phase 7 139/139 | Output decodes; dimensions/alpha | Bad format/size rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (IM-01)** |
| Image Compressor | PASS | Phase 7 139/139 | Measured output; dimensions | Bad quality/format rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (IM-02)** |
| Image Resize | PASS | Phase 7 139/139 | Output dimensions; EXIF orientation | Invalid dimensions rejected; cancel NS | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (IM-03)** |

---

## 9. OCR & Scanning — 1 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OCR PDF | PASS | Phase 6 121/121 | Searchable text layer reopened | Scanned-only page limit/errors; cancel NS | Browser-local | Local Tesseract assets; 0 external | PASS | **AUTOMATED PASS — OWNER PENDING (OC-01)** |

---

## 10. Document Studio — 3 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Word to PDF | PASS | Phase 7 139/139; API tests | PDF reopened; content checks | Wrong extension/malformed rejected; cancel NS | Job lifecycle tested | Local service; bounded ZIP | PASS | **AUTOMATED PASS — OWNER PENDING (DO-01)** |
| Markdown to PDF | PASS | Phase 7 139/139; security tests | PDF reopened; headings/tables | Raw HTML not executed; remote images not fetched | Browser-local | 0 external | PASS | **AUTOMATED PASS — OWNER PENDING (DO-02)** |
| Extract Text | PASS | Phase 7 139/139 | TXT/Markdown content/page markers | Scanned PDF guidance; invalid rejected | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (DO-03)** |

---

## 11. Spreadsheet Studio — 2 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Excel to PDF | PASS | Phase 7 139/139; API tests | PDF sheets/formula text reopened | Wrong extension/malformed/macro rejected | Job lifecycle tested | Local service; bounded ZIP | PASS | **AUTOMATED PASS — OWNER PENDING (SS-01)** |
| CSV to PDF | PASS | Phase 7 139/139 | PDF table reopened; quoted fields | Invalid CSV rejected; formula-looking text treated safely | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (SS-02)** |

---

## 12. Presentation Studio — 1 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PowerPoint to PDF | PASS | Phase 7 139/139; API tests | PDF slide order/size/text reopened | Wrong extension/malformed rejected; cancel NS | Job lifecycle tested | Local service; bounded ZIP | PASS | **AUTOMATED PASS — OWNER PENDING (PR-01)** |

---

## 13. AI Studio — 1 Available + 4 Planned

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Summarize Document | PASS | Phase 8 123/123 | Extractive output with source sentences | Empty/unsupported input handled; cancel NS | Browser-local | No provider/network | PASS | **AUTOMATED PASS — OWNER PENDING (AI-01)** |
| Translate Document | PASS | None (Planned page) | No output | No fake controls | N/A | External AI disabled | PASS | **PLANNED — D5/D7 REQUIRED (AI-P1)** |
| AI Assistant | PASS | None (Planned page) | No output | No fake chat/run | N/A | External AI disabled | PASS | **PLANNED — D5/D7 REQUIRED (AI-P2)** |
| Generative Summary | PASS | None (Planned page) | No output | No fake generation | N/A | External AI disabled | PASS | **PLANNED — D5/D7 REQUIRED (AI-P3)** |
| AI Document Agent | PASS | None (Planned page) | No output | No agent execution | N/A | External AI disabled | PASS | **PLANNED — D5/D7 REQUIRED (AI-P4)** |

---

## 14. Automation Studio — 2 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Batch Convert | PASS | Phase 8 123/123 | Per-file outputs/ZIP; failed files isolated | Mixed formats/retry/unsupported handled; cancel NS | Hybrid; local-service jobs cleaned | Local service only for Office; 0 external | PASS | **AUTOMATED PASS — OWNER PENDING (AU-01)** |
| Workflow Builder | PASS | Phase 8 123/123 | Ordered step output reopened | Invalid step/order handled; cancel NS | Browser-local | 0 external | PASS | **AUTOMATED PASS — OWNER PENDING (AU-02)** |

---

## 15. Utility Studio — 4 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PDF Metadata | PASS | Phase 3 138/138 | Metadata/page structure parsed | Encrypted/invalid handled | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (UT-01)** |
| Verify & Compare | PASS | Phase 8 123/123 | Visual diff/report output | Mismatched page counts handled | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (UT-02)** |
| Document Passport | PASS | P1.5 18/18 | SHA-256 match/mismatch; re-import | Malformed/tampered passport rejected | Browser-local | No upload | PASS | **COMPLETE AND VERIFIED — OWNER PENDING (UT-03)** |
| Page Counter | PASS | Phase 3 138/138 | Multi-file totals/per-file pages | Encrypted rejected honestly | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (UT-04)** |

---

## 16. Developer Studio — 3 Available

| Tool | R | Functional evidence | Output validation | Errors / cancel | Temp | Privacy | A/G | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PDF to JSON | PASS | Phase 8 123/123 | Schema/geometry parsed | Invalid PDF rejected | Browser-local | No upload | PASS | **AUTOMATED PASS — OWNER PENDING (DV-01)** |
| PDF Inspector | PASS | Phase 8 123/123; API tests | Structure/forms/encryption parsed | Invalid/encrypted/page-limit handled | Job lifecycle tested | Local service; no text returned | PASS | **AUTOMATED PASS — OWNER PENDING (DV-02)** |
| API Playground | PASS | Phase 8 123/123 | Allowlisted responses | Dev endpoints hidden in production; no arbitrary URL | N/A | Same-origin only; no external | PASS | **AUTOMATED PASS — OWNER PENDING (DV-03)** |

---

## 17. Cross-tool QA findings

### 17.1 Strengths

- Every Available route loads (71/71 including studios).
- No external network request was observed in 51 route loads and 8 representative operations.
- Browser-local tools do not upload documents; local-service tools disclose the local service and use same-origin endpoints.
- Server tools have signature validation, bounded parsing, temp cleanup, single-use downloads and rate/concurrency limits.
- Current responsive/accessibility evidence is strong: 828 layout, 207 theme, 138 contrast and 2 keyboard checks passed.

### 17.2 Coverage gaps

| Gap | Severity | Detail |
| --- | --- | --- |
| Cancellation not uniformly verified | Medium | Only P3.2A has an explicit current cancellation check. Other tools expose abort controls but server work may continue after client abort. |
| Per-tool temp cleanup not exhaustively measured | Medium | API lifecycle and orphan sweeper are tested; every tool/error path is not. |
| Independent output verification uneven | Medium | P1.1–P1.5 and P3.2A are strongest. Phase 3–8 suites use browser reopen checks, but independent parsers are not applied to every output. |
| Batch-scale throughput | Medium | Functional batch tests pass; current 20-file performance/memory baseline is missing. |
| Large-file behavior | Medium | P3.2A has 300-page/50 MB evidence. Other tools have limits but not a common large-file benchmark. |
| Owner manual acceptance | High (release gate) | **Not started.** Automated tests do not prove usability, visual fidelity or acceptance. |

### 17.3 Test-harness issues (not product failures)

| Issue | Evidence | Impact |
| --- | --- | --- |
| Phase 10 expects “40 tools available” | Official run 26/27; artifact is stale; corrected audit copy 27/27 | False failure after P3.2A |
| Phase 4 security hardcodes `:5173` | Official run 10/11; audit copy on `:8080` 13/13 | False failure against Docker |
| Local port 8000 occupied by unrelated CTF service | API probes required an isolated API instance | Development-only environment conflict |

---

## 18. Owner acceptance mapping

Every Available tool has an owner checklist case:

- PDF Essentials: PE-01–PE-05.
- PDF Conversion: PC-01–PC-07, PC-C1.
- PDF Editor: ED-01–ED-06.
- PDF Organizer: OR-01–OR-06.
- PDF Security: SE-01–SE-04.
- PDF Repair: RP-01–RP-03.
- Image: IM-01–IM-03.
- OCR: OC-01.
- Document: DO-01–DO-03.
- Spreadsheet: SS-01–SS-02.
- Presentation: PR-01.
- AI: AI-01, AI-P1–AI-P4.
- Automation: AU-01–AU-02.
- Utility: UT-01–UT-04.
- Developer: DV-01–DV-03.
- Cross-cutting: X-01–X-10.

The owner must record actual results, evidence and any bugs in `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`. A tool remains **OWNER ACCEPTANCE PENDING** until that record exists.

---

## 19. Conclusion

All 51 Available tools have a real route, a real implementation and current automated evidence. Ten are complete and independently verified to a high standard (P1.1–P1.5 + P3.2A); forty-one are implemented with documented limitations (including P3.3 PDF to HTML). One tool is honestly Conditional and four are deliberately Planned.

**Product QA classification: AUTOMATED PASS WITH DOCUMENTED LIMITATIONS; OWNER ACCEPTANCE PENDING.** No tool should be described as owner-accepted or public-launch-ready yet.
