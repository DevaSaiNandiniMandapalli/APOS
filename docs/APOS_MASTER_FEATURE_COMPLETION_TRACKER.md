# APOS Master Feature Completion Tracker

**Date:** 25 November 2026  
**Registry:** 56 tools — **51 Available**, **1 Conditional**, **4 Planned**; 15 studios  
**Purpose:** Track every registered tool and every remaining feature with evidence, authorization and acceptance state.  
**Rule:** Registry “Available” is not the same as “owner accepted”. No manual acceptance is claimed.

---

## 1. Status definitions

| Status | Meaning |
| --- | --- |
| **COMPLETE AND VERIFIED** | Implemented; dedicated automated suite; independent output verification; current regression evidence. Owner acceptance may still be pending. |
| **IMPLEMENTED WITH LIMITATIONS** | Real operation implemented and automated tests pass, but fidelity/scope is bounded or independent verification is narrower. |
| **PARTIALLY IMPLEMENTED** | Some real capability exists but a material advertised capability is absent. |
| **DESIGN COMPLETE** | Implementation-grade design/feasibility exists; no runtime implementation. |
| **RESEARCH** | Feasibility/threat analysis only. |
| **PLANNED** | Registered future feature; no implementation. |
| **BLOCKED BY OWNER APPROVAL** | Cannot proceed without a named owner decision. |
| **BLOCKED BY TECHNICAL DEPENDENCY** | Cannot run until a named external dependency exists. |
| **BLOCKED BY LEGAL REVIEW** | Cannot proceed to distribution/launch without qualified review. |
| **NOT AUTHORIZED** | Explicitly outside current authorization. |

**Owner manual acceptance:** all 51 Available tools are **PENDING**. Checklist IDs refer to `docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md`. Automated tests do not substitute for owner acceptance.

**Standard acceptance criteria for an Available tool:**

1. Route loads with correct registry status.
2. Real input produces a genuine output; no mock/screenshot substitution where editable output is claimed.
3. Invalid/encrypted/malformed/oversized inputs are rejected clearly.
4. Source file is unchanged.
5. Output reopens or is independently parseable.
6. Browser-local tools make no document upload; local-service tools use only same-origin APOS endpoints with disclosure.
7. Errors, cancellation (where supported), mobile layout and keyboard access are acceptable.
8. Regression suite passes.
9. Owner manual case PASSes and is recorded with evidence.

---

## 2. Complete and independently verified tools (10)

These are the P1.1–P1.5 and P3.2A slices. Phase 3 merge/split/rotate/extract have strong E2E coverage but are classified conservatively under **IMPLEMENTED WITH LIMITATIONS** because current evidence lacks an independent parser for those four outputs.

| ID | Tool | Studio | Mode | Implementation status | Registry | Technical/test evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| delete-pages | Delete PDF Pages | PDF Organizer | browser | **COMPLETE AND VERIFIED** | Available | P1.1 23/23; delete-all blocked; source hash | P1.1 security; network audit | Pending OR-02 | Owner PASS; maintain |
| duplicate-pages | Duplicate PDF Pages | PDF Organizer | browser | **COMPLETE AND VERIFIED** | Available | P1.1 23/23; placement/order/source hash | P1.1 security; network audit | Pending OR-03 | Owner PASS; maintain |
| add-blank-pages | Add Blank PDF Pages | PDF Organizer | browser | **COMPLETE AND VERIFIED** | Available | P1.1 23/23; size/orientation/order | P1.1 security; network audit | Pending OR-04 | Owner PASS; maintain |
| compress-pdf | Compress PDF | PDF Essentials | browser | **COMPLETE AND VERIFIED** | Available | P1.2 24/24; measured size/content preservation | P1.2 security review; network audit | Pending PE-03 | Owner PASS; honest “no reduction” accepted |
| fill-pdf-form | Fill PDF Forms | PDF Editor | browser | **COMPLETE AND VERIFIED** | Available | P1.3 64/64; AcroForm reopen checks | P1.3 security review; network audit | Pending ED-04 | Owner PASS; maintain |
| create-pdf-form | Create PDF Forms | PDF Editor | browser | **COMPLETE AND VERIFIED** | Available | P1.3 64/64; real AcroForm fields | P1.3 security review; network audit | Pending ED-05 | Owner PASS; maintain |
| edit-pdf-form | Edit PDF Forms | PDF Editor | browser | **COMPLETE AND VERIFIED** | Available | P1.3 64/64; rename/update/remove checks | P1.3 security review; network audit | Pending ED-06 | Owner PASS; maintain |
| redact-pdf | Redact PDF | PDF Security | browser | **COMPLETE AND VERIFIED** | Available | P1.4 57/57; independent image-only/text-removal inspection | P1.4 security review; network audit | Pending SE-04 | Owner PASS; document image-only output |
| document-passport | Document Passport | Utility | browser | **COMPLETE AND VERIFIED** | Available | P1.5 18/18; SHA-256 match/mismatch; re-import | P1.5 security review; no upload | Pending UT-03 | Owner PASS; authenticity not claimed |
| pdf-to-markdown | PDF to Markdown | PDF Conversion | browser | **COMPLETE AND VERIFIED** | Available | 33/33 E2E; 36/36 independent audit; 18 unit; independent pdfplumber/pypdf recall/table cells | P3.2A security review; 0 external origins | Pending PC-05 + PM-01–30 | Owner PASS; limits documented |

---

## 3. Implemented with limitations (41 Available)

### 3.0 Phase 3 native PDF tools

| ID | Tool | Mode | Status | Evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| merge-pdf | Merge PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 3 138/138; page order/count/reopen; source hash | Phase 3 security 3/3; network audit | Pending PE-01 | No independent parser in current evidence; owner PASS |
| split-pdf | Split PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 3 138/138; ZIP/page-count/reopen | Phase 3 security 3/3; network audit | Pending PE-02 | No independent parser in current evidence; owner PASS |
| rotate-pdf | Rotate PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 3 138/138; rotation/reopen | Phase 3 security 3/3; network audit | Pending PE-04 | No independent parser in current evidence; owner PASS |
| extract-pages | Extract Pages | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 3 138/138; selected order/reopen | Phase 3 security 3/3; network audit | Pending PE-05 | No independent parser in current evidence; owner PASS |

### 3.1 PDF Conversion

| ID | Tool | Mode | Status | Evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pdf-to-word | PDF to Word | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 4 175/175; API 77/77; BUG-001 strip-form regression; BUG-002 link-color test; editable DOCX reopen | Phase 4 security 13/13 on `:8080`; API validation | Pending PC-01 | Approximate layout; 2-page expected; links blue/clickable where unambiguous; owner accepts DOCX fidelity |
| pdf-to-excel | PDF to Excel | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 4 175/175; real cells; no-tables honest result | Phase 4 security 13/13; API tests | Pending PC-02 | Ruled tables best; merged cells approximate |
| pdf-to-powerpoint | PDF to PowerPoint | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 4 175/175; editable slides; page order | Phase 4 security 13/13 | Pending PC-03 | Approximate positions; one slide size |
| pdf-to-images | PDF to Images | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 4 175/175; PNG/JPEG counts/dimensions | Phase 4 security 13/13; no upload | Pending PC-04 | Render resolution/page limits; no OCR |
| pdf-to-html | PDF to HTML | browser | **VERIFIED WITH LIMITATIONS** | P3.3 12/12 E2E; 4 unit tests; semantic HTML; 0 external requests | Sandboxed preview; escaped output; safe links; network audit | Pending PC-07 | Semantic layout only; HTML not visual replica; owner acceptance |
| images-to-pdf | Images to PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 4 175/175; PNG/JPEG/WebP pages/order | Phase 4 security 13/13 | Pending PC-06 | Image format/size limits; no edit |

### 3.2 PDF Editor and Organizer

| ID | Tool | Mode | Status | Evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| edit-pdf-text | Edit PDF Text | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 5 152/152; overlay drag/resize/undo/export | Phase 5 security 24/24; network audit | Pending ED-01 | Overlay only; native text replacement not claimed |
| watermark-pdf | Watermark PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 5 152/152; all-page text/image watermark | Phase 5 security 24/24 | Pending ED-02 | Image watermark limits; no secure redaction |
| page-numbers | Add Page Numbers | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 5 152/152; start/position/format | Phase 5 security 24/24 | Pending ED-03 | Font/position options bounded |
| reorder-pages | Reorder Pages | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 5 152/152; order/undo/export | Phase 5 security 24/24 | Pending OR-01 | Page-level ordering only |
| nup-layout | N-up Layout | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 5 152/152; 2–16 up; embedded pages | Phase 5 security 24/24 | Pending OR-05 | No booklet/imposition |
| crop-pdf | Crop PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 5 152/152; crop box/content preservation | Phase 5 security 24/24 | Pending OR-06 | Page-box crop only |

### 3.3 PDF Security, Repair and OCR

| ID | Tool | Mode | Status | Evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| protect-pdf | Protect PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; API protect/unlock tests | API security tests; password not logged | Pending SE-01 | AES-256; no permission-matrix UI claim |
| unlock-pdf | Unlock PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; API roundtrip | API security tests | Pending SE-02 | Requires known password; no cracking |
| sign-pdf | Sign PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; PKCS#12 sign/verify | API sign/verify tests; secret handling | Pending SE-03 | Trust/CA UX limited; self-signed trust reported |
| repair-pdf | Repair PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; damaged xref | API tests; bounded parser | Pending RP-01 | No deep object repair/PDF-A claim |
| optimize-pdf | Optimize PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; real byte reporting | API tests | Pending RP-02 | Lossless only; output may grow |
| flatten-pdf | Flatten PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; fields flattened, annotations preserved | API tests | Pending RP-03 | Form flattening only |
| ocr-pdf | OCR PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 6 121/121; searchable PDF; Tesseract local | Network audit; no external requests | Pending OC-01 | English only; 25 pages; no layout reconstruction |

### 3.4 Image, Document, Spreadsheet and Presentation

| ID | Tool | Mode | Status | Evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| image-convert | Image Converter | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; PNG/JPEG/WebP | Phase 7 security report; network audit | Pending IM-01 | No advanced image editing |
| image-compress | Image Compressor | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; measured size | Phase 7 security | Pending IM-02 | Quality/size trade-off exposed |
| image-resize | Image Resize | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; EXIF orientation | Phase 7 security | Pending IM-03 | Pixel/percentage resize only |
| word-to-pdf | Word to PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; content render; reopen | API validation; bounded ZIP | Pending DO-01 | Not Word-identical; headers/fields limited |
| markdown-to-pdf | Markdown to PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; headings/lists/tables/code | Phase 4 security; raw HTML not executed; no remote images | Pending DO-02 | PDF layout renderer, not a document editor |
| extract-text | Extract Text | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; TXT/Markdown; scanned guidance | Network audit; no upload | Pending DO-03 | No OCR in this tool |
| excel-to-pdf | Excel to PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; sheets/formula text | API tests; bounded ZIP | Pending SS-01 | Renderer, not spreadsheet editor; no recalc |
| csv-to-pdf | CSV to PDF | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; quoted fields/newlines | CSV injection handling; network audit | Pending SS-02 | Tabular PDF only; no spreadsheet UI |
| powerpoint-to-pdf | PowerPoint to PDF | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 7 139/139; slide order/size/text/images | API tests; bounded ZIP | Pending PR-01 | Renderer; animations/charts/media lost |

### 3.5 AI, Automation, Utility and Developer

| ID | Tool | Mode | Status | Evidence | Security evidence | Manual | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| summarize-document | Summarize Document | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; local extractive sentences | P2 AI security; no provider/network | Pending AI-01 | Not generative; no source-grounded model claim |
| batch-convert | Batch Convert | hybrid | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; per-file status/ZIP/retry | Network audit; local-service disclosure | Pending AU-01 | Bounded queue; no current 20-file benchmark |
| workflow-builder | Workflow Builder | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; ordered steps | Network audit; no external request | Pending AU-02 | Bounded action library; no visual flow designer |
| pdf-metadata | PDF Metadata | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 3 138/138; metadata/page structure | Network audit | Pending UT-01 | Read-only; metadata editing not implemented |
| verify-compare | Verify & Compare | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; visual diff report | Network audit | Pending UT-02 | Page-image comparison, not semantic diff |
| page-counter | Page Counter | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 3 138/138; multi-file totals | Network audit | Pending UT-04 | Encrypted PDFs rejected honestly |
| pdf-to-json | PDF to JSON | browser | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; schema/geometry | Network audit | Pending DV-01 | Versioned schema; no full content model |
| pdf-inspector | PDF Inspector | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; structure/forms/encryption | API tests; no document text returned | Pending DV-02 | Inspection only; no repair |
| api-playground | API Playground | local-service | **IMPLEMENTED WITH LIMITATIONS** | Phase 8 123/123; allowlisted endpoints | Dev endpoints hidden in production; no arbitrary URL | Pending DV-03 | Safe endpoint subset only |

---

## 4. Conditional and Planned tools (5)

| ID | Tool | Studio | Status | Registry | Technical/test evidence | Authorization/dependency | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| office-to-pdf | Office to PDF | PDF Conversion | **BLOCKED BY TECHNICAL DEPENDENCY** | Conditional | Capabilities `available:false`; honest 503; no fake output | LibreOffice absent; enable flag; MPL-2.0 review | Install/approve LibreOffice, run DOCX/XLSX/PPTX tests, then owner acceptance PC-C1 |
| translate-document | Translate Document | AI Studio | **BLOCKED BY OWNER APPROVAL** | Planned | No runtime; no provider; no mock output | D5 + D7; translation/layout design | Approve provider/privacy; design source-grounded translation; evaluate languages; then implement |
| ai-assistant | AI Assistant | AI Studio | **BLOCKED BY OWNER APPROVAL** | Planned | Dormant contract only; runtime disabled | D5 + D7 | Provider gateway, consent, grounding, injection/cost tests |
| generative-summary | Generative Summary | AI Studio | **BLOCKED BY OWNER APPROVAL** | Planned | Dormant contract only; local extractive remains separate | D5 + D7 | Groundedness/hallucination evaluation; fallback |
| ai-document-agent | AI Document Agent | AI Studio | **BLOCKED BY OWNER APPROVAL** | Planned | No agent loop/tools/permissions | D5 + D7; security review | Read-only default, allowlist, confirmations, audit |

---

## 5. Remaining product features

| ID | Feature | Status | Registry | Evidence/design | Dependencies | Authorization | Remaining work / acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P3.3 | PDF to HTML | **COMPLETE AND VERIFIED** | Available `pdf-to-html` | `docs/APOS_P3_3_PDF_TO_HTML_IMPLEMENTATION_REPORT.md` | PDF.js structure model; no new deps | Implemented 27 November 2026 | Owner manual acceptance PC-07 |
| P3.4 | Header/footer/background/metadata editing | **DESIGN COMPLETE** | Not registered | Same design package | pdf-lib; preview | P3 owner authorization | Implement bounded editing; preserve content; validation |
| P3.5 | Spreadsheet viewer/editor | **DESIGN COMPLETE** | Not registered | Same design package | OOXML parser; dependency decision | P3 owner authorization | P3.5A read-only viewer first; editing separately approved |
| P3.6 | Presentation viewer/editor | **DESIGN COMPLETE** | Not registered | Same design package | OOXML parser; rendering model | P3 owner authorization | Viewer/slide organization first; text editing later |
| P3.7 | Annotation/object editing | **RESEARCH** | Not registered | Same design package | PDF.js + pdf-lib; appearance streams | P3 owner authorization | Research only; no native object editing claim |
| P3.8 | Conversion fidelity/OCR-assisted paths | **DESIGN COMPLETE** | Not registered | Same design package | Tesseract; fonts; LibreOffice | P3 owner authorization + licensing | Benchmark harness; no engine addition without approval |
| P3.9 | Offline/PWA | **DESIGN COMPLETE** | Not registered | Same design package | Service worker; cache policy | P3 owner authorization | Offline app shell only; never cache documents |
| AI-P2.2 | AI Assistant runtime | **BLOCKED BY OWNER APPROVAL** | Planned | `docs/APOS_AI_IMPLEMENTATION_READINESS_PACKAGE.md` | D5 provider/consent/key | D5 + D7 | Gateway, consent, evaluation, security review |
| AI-P2.3 | Generative Summary runtime | **BLOCKED BY OWNER APPROVAL** | Planned | Same AI package | D5; evaluation corpus | D5 + D7 | Grounding thresholds; fallback |
| AI-P2.4 | AI Document Agent runtime | **BLOCKED BY OWNER APPROVAL** | Planned | Same AI package | D5; tool permission model | D5 + D7 + security | Read-only agent, no autonomous destructive actions |
| AI-TR | Translate Document runtime | **BLOCKED BY OWNER APPROVAL** | Planned | Same AI package | D5; language evaluation | D5 + D7 | Clarify layout claim; text-only default unless layout remap proven |
| OPS-1 | Owner manual acceptance | **PENDING** | n/a | Checklists prepared | Owner execution | Owner action | Execute 50-tool + P3.2A checklists; record bugs |
| GOV-1–8 | D1–D8 decisions | **BLOCKED BY OWNER APPROVAL** | n/a | Decision dashboard/approval gates | Owner/legal | Owner action | Sign/record each decision with evidence |
| LEG-1 | Qualified legal review | **BLOCKED BY LEGAL REVIEW** | n/a | Ownership/license/notices audits | D1–D5 inputs | Owner/legal | Engage counsel; record outcome |
| OPS-2 | Public launch | **NOT AUTHORIZED** | n/a | Launch readiness plan | D1–D8, legal, infra, monitoring | Owner approval | Controlled deployment, DNS/TLS decision, rollback/DR |

---

## 6. Recommended completion order

1. Owner manual acceptance of the 55-tool build; triage real bugs.
2. Fix only owner-confirmed/authorized defects; rerun affected and full regression.
3. Resolve D1/D2/D3/D4/D6/D8 for distribution; D5 if AI is in scope.
4. P3.3 → P3.4 (lowest risk, reuse existing engines).
5. P3.5A read-only viewer → P3.6A viewer → decide editors.
6. P3.7 research decision; P3.8 fidelity programme.
7. P3.9 PWA after editor/conversion scope is stable.
8. AI runtime only after D5 and a per-feature authorization.
9. Public launch only after owner acceptance, legal clearance, infrastructure approval and a monitored release.

**No item in this tracker is public-launch-ready today.**
