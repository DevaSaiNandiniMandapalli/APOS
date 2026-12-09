# APOS P1.3 - PDF Forms

**Date:** 24 November 2026  
**Scope:** New APOS Vite/FastAPI repository only  
**Status:** Implemented, tested and marked **Available**  
**Live APOS:** Untouched (HTTP 200; source unchanged)

---

## 1. Summary

P1.3 adds three browser-local PDF form tools:

| Tool | Tool ID | Route | Studio |
| --- | --- | --- | --- |
| Fill PDF Forms | `fill-pdf-form` | `/tools/fill-pdf-form` | PDF Editor |
| Create PDF Forms | `create-pdf-form` | `/tools/create-pdf-form` | PDF Editor |
| Edit PDF Forms | `edit-pdf-form` | `/tools/edit-pdf-form` | PDF Editor |

All three operate on real AcroForm field dictionaries through pdf-lib. No fake HTML field overlays are flattened into the page, and the UI does not claim XFA, signature, button or list-box editing support.

The primary processing path is browser-local. The optional local API adds inspection and filling parity only; creation and editing remain browser-only in P1.3.

---

## 2. Implemented features

### 2.1 Fill PDF Forms

- Upload and locally inspect a PDF.
- Detect AcroForm text, checkbox, radio-group and dropdown fields.
- Show field name, type, page number(s), required/read-only state, options, current value and maximum length.
- Fill all supported fields with:
  - Text and multiline text.
  - Checkbox on/off state.
  - Radio-group option selection.
  - Dropdown option selection.
- Validate required fields, option membership, text length and maximum length before processing.
- Preserve existing page content and page count.
- Update field appearances with a standard Helvetica font where possible.
- Reopen the generated PDF and verify persisted values before download.
- Keep fields editable. **No silent flattening is applied.**

### 2.2 Create PDF Forms

- Start with a genuinely blank A4 page or an existing PDF.
- Add real AcroForm text fields, checkboxes, radio groups and dropdowns.
- Configure:
  - Flat field name.
  - Page number.
  - X/Y position from the bottom-left in PDF points.
  - Width and height.
  - Required flag.
  - Default value/option.
  - Text maximum length.
  - Radio/dropdown option lists, one per line.
- Show a schematic placement preview and source-page thumbnails.
- Validate duplicate names, existing names, dotted names, page bounds, dimensions, options and defaults before processing.
- Preserve existing page content and existing unsupported fields.
- Reopen the generated PDF and verify every created field exists.

### 2.3 Edit PDF Forms

- Detect supported and unsupported AcroForm fields.
- Rename flat, top-level fields safely.
- Update text, checkbox, radio and dropdown values.
- Toggle required and read-only flags.
- Remove supported fields explicitly; removal shows a clear warning before saving.
- Preserve signature, button, list-box and unknown fields without modification.
- Reject duplicate names, nested/dotted renames and invalid option values.
- Detach widget annotations from pages before removal so no dangling `/Annots` entry remains.
- Reopen the generated PDF and verify renamed fields, values, flags, removals and surviving unsupported fields.

---

## 3. Supported field types

| AcroForm type | Fill | Create | Edit | Notes |
| --- | --- | --- | --- | --- |
| Text (`/Tx`) | Yes | Yes | Yes | Multiline and maximum length supported |
| Checkbox (`/Btn`, non-radio/push) | Yes | Yes | Yes | On/off state |
| Radio group (`/Btn`, radio flag) | Yes | Yes | Yes | Existing options only; creation places options vertically |
| Dropdown (`/Ch`, combo flag) | Yes | Yes | Yes | Existing options only |
| List box (`/Ch`, non-combo) | Preserved | Not created | Preserved | Shown as unsupported |
| Push button (`/Btn`, push flag) | Preserved | Not created | Preserved | Shown as unsupported |
| Signature (`/Sig`) | Preserved | Not created | Preserved | Shown as unsupported |
| Unknown field dictionary | Preserved | Not created | Preserved | Shown as unsupported |
| XFA form data | Rejected | Not created | Rejected | Not supported or evaluated |

### XFA detection honesty

pdf-lib removes XFA data while loading. APOS therefore performs a best-effort raw `/XFA` marker check **before** pdf-lib loads the document. Uncompressed XFA fixtures are detected reliably and the UI blocks the operation. XFA data hidden inside compressed object streams may not expose a raw marker; in that case APOS still does not claim XFA support and will report no editable AcroForm fields rather than inventing them.

---

## 4. Architecture

### 4.1 Browser path

```text
PdfDropzone / source selection
  -> validatePdfFile (extension, MIME, size, PDF signature)
  -> PdfThumbnailGrid (PDF.js preview)
  -> core/pdf/forms.ts
       inspectPdfFormBytes
       validateFormValues
       fillPdfForm | createPdfForm | editPdfForm
  -> usePdfJob
       -> PdfWorkerClient
       -> pdf.worker.ts
       -> core/pdf/forms.ts operation
            -> load PDF
            -> validate limits/fields/values/names/coordinates
            -> apply AcroForm changes
            -> update appearances
            -> save with object streams
            -> reopen and verify page count, fields, values and annotations
  -> result summary + DownloadPanel
```

The worker returns a normal `ProcessingResult`; document bytes stay in the tab and are downloaded through a Blob URL.

### 4.2 Optional local API

```text
POST /api/forms/inspect  (multipart PDF)
POST /api/forms/fill     (multipart PDF + values JSON)
GET  /api/forms/download/{jobId}/{token}
GET  /api/forms/capabilities
```

The API uses pypdf for AcroForm inspection and value writing, with bounded temporary directories, one-shot download tokens and in-memory jobs. It does not implement creation or safe field removal. The browser UI does not call these endpoints.

---

## 5. Validation and safety behavior

| Control | Behavior |
| --- | --- |
| File type | `.pdf` extension, PDF MIME, size and `%PDF-` signature validation |
| Limits | Browser 100 MB / 2,000 pages / 500 fields; API 50 MB / 300 pages / 500 fields |
| Creation limit | 100 new fields per run |
| Text length | 10,000 characters global; per-field `/MaxLen` also enforced |
| Field names | Flat names, maximum 80 characters, no control/path characters, no duplicates |
| Nested names | Existing dotted names can be filled/edited but cannot be renamed |
| Required fields | Fill blocks empty required values |
| Options | Radio/dropdown values must belong to the field's option list |
| Read-only | Read-only fields are not edited through the fill UI |
| XFA | Detected best-effort and blocked; never claimed as supported |
| Unsupported fields | Preserved and reported; not silently deleted |
| Output | Reopened; page count, fields, values and page annotation references checked |
| Removal | Widget `/Annots` entries detached before field deletion |
| Source | Never mutated; source hashes verified unchanged |

Deleting a field removes it from the output by design. The UI labels removal explicitly and requires the user to choose it; it is not an automatic cleanup step.

---

## 6. UX and accessibility

- Upload, document/thumbnail preview and field detection summary.
- Page filter for multi-page forms.
- Field cards with visible types and validation state.
- Clear validation cards listing every blocking problem.
- Explicit remove/undo controls in Edit.
- Placement preview and page selector in Create.
- Create controls use associated labels plus unique `aria-label` values.
- Status is conveyed by text and icon, not colour alone.
- Responsive at 390 px in the P1.3 E2E suite.
- No external network requests were observed in any form workflow.

---

## 7. File changes

### Created

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/pdf/forms.ts` | AcroForm inspect/fill/create/edit engine |
| `apps/apos-web/src/core/pdf/forms.test.ts` | 16 form unit tests |
| `apps/apos-web/src/features/pdf-forms/FormShared.tsx` | Shared badges, value controls and XFA warning |
| `apps/apos-web/src/features/pdf-forms/FillPdfFormTool.tsx` | Fill UI |
| `apps/apos-web/src/features/pdf-forms/CreatePdfFormTool.tsx` | Create UI |
| `apps/apos-web/src/features/pdf-forms/EditPdfFormTool.tsx` | Edit UI |
| `apps/apos-api/app/forms/__init__.py` | API package marker |
| `apps/apos-api/app/forms/ops.py` | Bounded pypdf inspect/fill engine |
| `apps/apos-api/app/forms/router.py` | Local API endpoints and download lifecycle |
| `apps/apos-api/tests/test_form_ops.py` | 7 API tests |
| `scripts/verification/create-p1_3-fixtures.mjs` | Deterministic form/no-form/unsupported/XFA fixtures |
| `scripts/verification/p1_3-inspect-forms.py` | Independent pypdf output inspector |
| `scripts/verification/p1_3-forms-check.mjs` | Browser E2E verification |
| `docs/APOS_P1_3_PDF_FORMS.md` | This document |
| `docs/APOS_P1_3_TEST_REPORT.md` | Test evidence |
| `docs/APOS_P1_3_SECURITY_REVIEW.md` | Security review |

### Modified

| File | Change |
| --- | --- |
| `apps/apos-web/src/core/engine/engine-adapter.ts` | Added `fill-form`, `create-form`, `edit-form` operations |
| `apps/apos-web/src/core/workers/pdf.worker.ts` | Added form worker dispatch |
| `apps/apos-web/src/features/pdf-editor/ids.ts` | Added three form tool IDs |
| `apps/apos-web/src/features/pdf-editor/PdfEditorWorkspace.tsx` | Added lazy form routes |
| `apps/apos-web/src/lib/tools.ts` | Added three registered tools; statuses and limitations |
| `apps/apos-web/src/components/ui/Icon.tsx` | Registered `FilePenLine` and `FilePlus2` |
| `apps/apos-web/src/components/layout/SearchDialog.tsx` | Tool search count is now data-driven |
| `apps/apos-web/src/pages/Overview.tsx` | Availability copy is now data-driven and form-aware |
| `apps/apos-api/app/main.py` | Forms router, body guard and API version 0.4.0 |
| `apps/apos-api/tests/conftest.py` | P1.3 fixture generation and API rate-limit override |
| `deploy/docker/nginx/conf.d/00-apos.conf` | Added `/api/forms/download` token redaction |
| `package.json` | Added `test:pdf-forms` |
| `README.md` | P1.3 routes, status and counts |

### Verification artifacts

- `.apos/fixtures/p1_3-form-all.pdf`
- `.apos/fixtures/p1_3-no-form.pdf`
- `.apos/fixtures/p1_3-unsupported.pdf`
- `.apos/fixtures/p1_3-xfa.pdf`
- `docs/verification/p1_3-forms-results.json`
- `docs/verification/screenshots/p1_3-*.png`

---

## 8. Registry and counts

| Item | Before P1.3 | After P1.3 |
| --- | ---: | ---: |
| Registered tools | 46 | **49** |
| Available | 44 | **47** |
| Conditional | 1 | **1** (`office-to-pdf`) |
| Planned | 1 | **1** (`translate-document`) |
| PDF Forms tools | 0 | **3** |

The three form tools are `testStatus: "verified"`. No existing tool was made less available.

---

## 9. Dependencies and licenses

No new runtime dependency was added.

| Dependency | Role | License |
| --- | --- | --- |
| `pdf-lib` 1.17.1 | AcroForm inspect/fill/create/edit, save and reopen | MIT |
| `pdfjs-dist` 6.5.438 | Source-page preview and thumbnails | Apache-2.0 |
| `pypdf` 7.1.1 | Optional local API inspect/fill | BSD-3-Clause |
| Browser Web Worker / Blob APIs | Isolated processing and download | Platform API |

No AGPL/GPL dependency was introduced. No licence file or third-party notice was created or published.

---

## 10. Verification summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **100/100** |
| Form unit tests | **16/16** |
| API tests (all) | **66/66** |
| Form API tests | **7/7** |
| P1.3 browser E2E on local Docker `:8080` | **64/64** |
| P1.1 page-ops E2E on Docker | **23/23** |
| P1.2 Compress E2E on Docker | **24/24** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **123/123** |
| Docker health and API smoke | **PASS** |
| Live APOS | **HTTP 200, unchanged** |
| Authoritative backup verification | **PASS - 79 artifacts / 184 checks** |

Detailed evidence is in `docs/APOS_P1_3_TEST_REPORT.md`.

---

## 11. Known limitations and deferred work

- XFA is not edited or evaluated. Detection is best-effort because pdf-lib strips XFA during load.
- Signature, push-button, list-box and unknown field types are preserved but not editable.
- No JavaScript actions are created, edited or executed.
- Only flat top-level field names can be renamed; dotted/nested renames are rejected.
- Standard Helvetica/WinAnsi appearance generation may reject characters outside its encoding.
- Existing digital signatures are invalidated by any form byte change; this is disclosed.
- Creation does not support custom fonts, field tooltips, calculation scripts or validation scripts.
- The local API supports inspect/fill only; create/edit are browser-only.
- Output validation proves structure and value persistence, not visual fidelity in every third-party PDF reader.
- Complex third-party forms may have producer-specific quirks; unsupported structures are reported rather than silently rewritten.
- No PDF/A conformance claim is made.

---

## 12. Stop point

P1.3 stops here. Redact PDF, Document Passport and other future modules were not started.
