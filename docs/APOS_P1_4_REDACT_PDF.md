# APOS P1.4 - Secure Redact PDF

**Date:** 25 November 2026  
**Scope:** New APOS Vite/FastAPI repository only  
**Status:** Implemented, independently verified and marked **Available**  
**Live APOS:** Untouched

---

## 1. Summary

Secure Redact PDF is implemented at:

```text
Tool ID: redact-pdf
Route:   /tools/redact-pdf
Studio:  PDF Security & Signature
Primary: browser-local PDF.js rendering + pdf-lib rebuild
API:     optional local PDFium parity endpoint
```

A black rectangle over a still-present text or image object is **not** accepted as redaction. The APOS engine rasterizes every page, paints the selected regions into the rendered pixels, and rebuilds a **new image-only PDF**. Original text operators, fonts, images, vector paths, forms, annotations, attachments, hidden text, optional-content groups and metadata are not copied into the output.

The trade-off is explicit: output text is not selectable or searchable, and forms/links/annotations/interactivity are removed.

See `docs/APOS_P1_4_FEASIBILITY.md` for the mandatory feasibility assessment.

---

## 2. Required feasibility findings

Existing approved dependencies:

| Dependency | License | Use |
| --- | --- | --- |
| pdf-lib 1.17.1 | MIT | New PDF construction and image embedding |
| PDF.js 6.5.438 | Apache-2.0 | Rendering, text layer, thumbnails |
| pypdf 7.1.1 | BSD-3-Clause | Output validation and API metadata handling |
| pypdfium2 / PDFium 5.15.2 | BSD-3-Clause / Apache-2.0 | Optional API rendering and independent test rendering |
| ReportLab 5.1.0 | BSD-3-Clause | Optional API image-only PDF generation |
| Pillow 13.0.0 | HPND | Optional API region painting and pixel verification |

**Structural content-stream editing was rejected for secure redaction.** Text, images and vectors can be shared through Form XObjects, patterns, clipping states and resource dictionaries. Deleting nearby paint operators would not prove that the original content is unrecoverable.

**Full-page rasterization was accepted** because it eliminates the original object graph entirely. Any visible content under a selected region is replaced with black pixels before encoding; all pages are rebuilt, so no original text/image/vector/form object survives anywhere in the output.

---

## 3. Implemented interface

- Drag-and-drop PDF upload with signature/size validation.
- Page thumbnails and page navigation.
- Zoom out/in and Fit-width controls.
- Accurate PDF.js canvas rendering with a selectable text layer.
- Native text selection converted into normalized redaction regions.
- Rectangular drag selection with normalized coordinates.
- Multiple regions across pages, including overlapping regions.
- Pending region count and per-region remove controls.
- Clear-page and clear-all actions.
- Immediate blackout preview toggle.
- Explicit permanent-redaction confirmation dialog.
- Metadata sanitization control.
- Download and reset actions.
- Source PDF is never modified.

The source preview is removed from the DOM after a successful redaction so the original selectable text is not left visible in the result state.

---

## 4. Secure processing mechanism

```text
PDF bytes
  -> PDF.js document + page render at ~200 DPI
  -> opaque black rectangles painted into the rendered RGB canvas
  -> PNG-encoded page image
  -> new pdf-lib PDFDocument
  -> one full-page image per output page
  -> optional metadata policy
  -> save with object streams
  -> reopen and verify page count, no AcroForm, no annotations, metadata policy
  -> independent pypdf/pypdfium2 verification in tests
```

### Why this removes the original content

- The output PDF is created from scratch; original PDF objects are never cloned.
- Text under a black region is not copied as text; it exists only as pixels in the rendered image, and those pixels are replaced with black before encoding.
- Original raster images are not embedded; only the newly rendered page image is embedded.
- Original vector operators and Form XObjects are not embedded.
- Forms and widget appearances are rendered only as pixels; the output has no AcroForm.
- Annotations/comments are rendered only if visible; the output has no annotation dictionaries.
- Embedded files, JavaScript, optional-content groups and hidden text are not carried into the new object graph.
- Metadata is omitted by default.

### Page handling

- Page count and ordering are preserved.
- Displayed page dimensions are preserved.
- Rotated source pages are rendered in their displayed orientation and written as an unrotated page of the displayed size. Rotation metadata is normalized.
- Every page is rasterized, including pages without marked regions, to avoid retaining any original object graph.

### Rendering limits

- Browser: 100 MB, 100 pages, 500 regions.
- API: existing 50 MB upload cap; 100 pages, 500 regions.
- 200 DPI target, capped at 16 million pixels per page.
- PNG output is lossless.

---

## 5. Metadata sanitization

The default is **remove metadata**.

When enabled, the output omits:

- Title, author, subject, keywords.
- Creator and producer.
- XMP metadata.
- Original document information dictionary.

Non-visual content is always excluded by the raster rebuild:

- Comments and annotations.
- Embedded files/attachments.
- AcroForm fields and appearances.
- JavaScript and actions.
- Optional-content groups.
- Hidden text/OCR layers.

When sanitization is explicitly disabled, only the basic Info fields (title, author, subject, keywords, creator, producer) are copied from the source. This is an intentional opt-out. Annotations, forms, attachments, hidden content and the original text/image object graph are still removed.

The optional API removes `/Metadata`, `/Names`, `/AcroForm`, `/AF`, `/Outlines`, `/OpenAction`, `/AA`, `/StructTreeRoot` and page `/Annots`, and sets the output Info dictionary only when metadata preservation is explicitly requested.

---

## 6. Supported and unsupported content

| Content | Secure handling |
| --- | --- |
| Visible text | Rasterized; selected region overwritten; no text layer in output |
| Raster images | Rasterized; original image objects excluded |
| Inline images | Rasterized; original inline image data excluded |
| Vector graphics | Rasterized; original path objects excluded |
| Form XObjects | Rendered appearance only; original XObjects/forms excluded |
| Widget appearances | Rendered appearance only; no interactive form in output |
| Annotations/comments | Rendered visible appearance only; no annotation dictionaries |
| Appearance streams | Not copied as original streams |
| Hidden text/OCR layers | Not rendered; excluded |
| Optional content | Only visible state rendered; no OCGs retained |
| Embedded files | Excluded; output has no attachment name tree |
| Metadata | Removed by default; basic Info opt-out only |
| JavaScript/actions | Not executed and not copied |
| XFA | Detected best-effort and rejected |
| Encrypted PDFs | Rejected; unlock first |
| Malformed PDFs | Rejected/fail closed |

---

## 7. Browser architecture

```text
RedactPdfTool
  -> PdfDropzone + validatePdfFile
  -> inspectSelectedPdf (PDF.js-compatible validation)
  -> inspectPdfFormBytes (best-effort XFA marker)
  -> PDF.js document proxy for page viewer
       -> RedactPageView
            -> canvas render (display DPI)
            -> selectable text layer spans
            -> area drag / text-selection regions
            -> blackout preview
  -> confirmation dialog
  -> secureRedactPdf
       -> render every page at ~200 DPI
       -> paint black regions
       -> PNG encode
       -> pdf-lib build new PDF
       -> metadata policy
       -> reopen and verify
  -> result summary + DownloadPanel
```

The primary path is browser-local and does not call the local API. No external document or AI request is made.

### Optional local API

```text
GET  /api/redact/capabilities
POST /api/redact/apply       multipart PDF + regions JSON + sanitizeMetadata
GET  /api/redact/download/{jobId}/{token}
```

The API uses PDFium rendering, Pillow painting, ReportLab image pages and pypdf metadata/object cleanup. It is bounded by the existing temp-job, rate-limit, concurrency and single-use token model. The UI does not require it.

---

## 8. File changes

### Created

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/redact/redact-geometry.ts` | Normalized region validation and selection conversion |
| `apps/apos-web/src/core/redact/redact-geometry.test.ts` | 14 geometry/validation unit tests |
| `apps/apos-web/src/core/redact/secure-redact.ts` | Browser secure raster engine |
| `apps/apos-web/src/features/pdf-security/RedactPageView.tsx` | Page canvas, text layer, area/text marking |
| `apps/apos-web/src/features/pdf-security/RedactPdfTool.tsx` | Redaction workspace |
| `apps/apos-api/app/redact/__init__.py` | API package |
| `apps/apos-api/app/redact/ops.py` | PDFium/Pillow/ReportLab/pypdf redaction engine |
| `apps/apos-api/app/redact/router.py` | Local redaction API and download lifecycle |
| `apps/apos-api/tests/test_redact_ops.py` | 6 API tests |
| `scripts/verification/create-p1_4-fixtures.py` | Sensitive text/image/mixed/rotated fixtures |
| `scripts/verification/p1_4-inspect-redaction.py` | Independent pypdf/pypdfium2 output verifier |
| `scripts/verification/p1_4-redact-check.mjs` | Browser E2E verification |
| `docs/APOS_P1_4_FEASIBILITY.md` | Mandatory feasibility assessment |
| `docs/APOS_P1_4_REDACT_PDF.md` | This document |
| `docs/APOS_P1_4_TEST_REPORT.md` | Test evidence |
| `docs/APOS_P1_4_SECURITY_REVIEW.md` | Security review |

### Modified

| File | Change |
| --- | --- |
| `apps/apos-web/src/features/pdf-security/ids.ts` | Added `redact-pdf` |
| `apps/apos-web/src/features/pdf-security/PdfSecurityWorkspace.tsx` | Added lazy redaction route |
| `apps/apos-web/src/lib/tools.ts` | Added/verified Redact PDF registry entry |
| `apps/apos-web/src/core/engine/processing-limits.ts` | Redaction page/region/DPI/pixel limits |
| `apps/apos-web/src/components/ui/Icon.tsx` | Added Eraser and SquareDashed icons |
| `apps/apos-api/app/main.py` | Redaction router, body guard, API version 0.5.0 |
| `apps/apos-api/requirements.txt` | Declared existing pypdfium2 dependency |
| `apps/apos-api/tests/conftest.py` | P1.4 fixtures and rate-limit override |
| `deploy/docker/nginx/conf.d/00-apos.conf` | Redact download-token redaction |
| `package.json` | Added `test:redact-pdf` |
| `README.md` | P1.4 status and counts |

### Fixtures

```text
.apos/fixtures/p1_4-text.pdf
.apos/fixtures/p1_4-image.pdf
.apos/fixtures/p1_4-mixed.pdf
.apos/fixtures/p1_4-rotated.pdf
```

Fixtures contain known text markers, image text markers, vector blocks, an AcroForm field, an annotation, an embedded attachment, metadata and a rotated page.

### Preflight backup

```text
backups/2026-11-25_p1_4-redact-preflight/source-preflight.tar.gz
SHA-256: 5f878ec6903fc6f28ebd24f8953491b7ccb282ab33b0cbf2b96b99e648869faa
Entries: 677
```

---

## 9. Registry and counts

| Item | Before P1.4 | After P1.4 |
| --- | ---: | ---: |
| Registered tools | 49 | **50** |
| Available | 47 | **48** |
| Conditional | 1 | **1** (`office-to-pdf`) |
| Planned | 1 | **1** (`translate-document`) |
| Redact PDF | Not present | **Available / verified** |

---

## 10. Dependencies

No wholly new runtime package was added. `pypdfium2` was already installed transitively through pdfplumber and is now declared explicitly for the API rendering path. No AGPL/GPL or commercial engine was introduced.

| Dependency | License | Role |
| --- | --- | --- |
| pdf-lib 1.17.1 | MIT | Rebuilt PDF |
| PDF.js 6.5.438 | Apache-2.0 | Browser rendering and text layer |
| pypdf 7.1.1 | BSD-3-Clause | Validation/metadata cleanup |
| pypdfium2/PDFium 5.15.2 | BSD-3-Clause / Apache-2.0 | API rendering and independent verification |
| ReportLab 5.1.0 | BSD-3-Clause | API image-only PDF |
| Pillow 13.0.0 | HPND | API region painting |

No license file or third-party notice was created or published.

---

## 11. Verification summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **114/114** |
| Redaction geometry tests | **14/14** |
| API tests (all) | **72/72** |
| Redaction API tests | **6/6** |
| P1.4 browser E2E on Docker `:8080` | **57/57** |
| P1.1 page-ops E2E on Docker | **23/23** |
| P1.2 Compress E2E on Docker | **24/24** |
| P1.3 Forms E2E on Docker | **64/64** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **123/123** |
| Docker health and API smoke | **PASS** |
| Live APOS | **HTTP 200, unchanged** |
| Authoritative backup | **PASS - 79 artifacts / 184 checks** |

Detailed evidence: `docs/APOS_P1_4_TEST_REPORT.md`.

---

## 12. Known limitations

- Output is image-only: no selectable/searchable text, no accessibility text layer, no forms, links or annotations.
- Every page is rasterized, including pages without regions.
- Page-rotation metadata is normalized to the rendered orientation.
- Visual fidelity depends on PDF.js/PDFium rendering and fonts available to them.
- Large or complex pages may produce large image-only PDFs.
- Redaction removes only selected regions; the user must mark all sensitive areas.
- XFA is rejected, not edited.
- Encrypted PDFs must be unlocked first.
- Existing digital signatures are not preserved; output is a new document.
- No guarantee against a malicious PDF parser exploit or against screenshots/caches of the source.
- No forensic-erasure claim is made for browser memory, OS swap or the original source file.
- The API is local-only; the browser path does not require it.

---

## 13. Stop point

P1.4 is complete. Document Passport is the next P1 milestone.
