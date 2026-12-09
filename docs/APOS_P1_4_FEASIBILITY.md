# APOS P1.4 - Secure Redaction Feasibility Assessment

**Date:** 25 November 2026  
**Scope:** Secure PDF redaction in the new APOS repository  
**Decision:** Implement **full-page raster redaction** with PDF.js in the browser and an optional PDFium local-API parity path.  
**Status:** Feasibility approved for the declared content types and limitations below.

---

## 1. Question

Can APOS securely remove sensitive text, raster images, vector graphics, form XObjects, annotations and appearance streams using only the existing approved dependencies, without introducing AGPL/GPL or commercial-only engines?

A black rectangle drawn over the page is **not** acceptable. The original content must not remain recoverable from the output.

---

## 2. Existing capabilities reviewed

| Dependency | Version | License | Existing use |
| --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | PDF load/save, page operations, forms |
| PDF.js (`pdfjs-dist`) | 6.5.438 | Apache-2.0 | Page rendering, thumbnails, text extraction |
| pypdf | 7.1.1 | BSD-3-Clause | Optional local API, output inspection |
| pypdfium2 / PDFium | 5.15.2 | BSD-3-Clause / Apache-2.0 | Already present transitively through pdfplumber; used for independent rendering verification and optional local-API parity |
| ReportLab | 5.1.0 | BSD-3-Clause | Existing server-side PDF generation |
| Pillow | 13.0.0 | HPND | Image processing |

No AGPL/GPL or commercial-only engine is required.

### Structural-editing option

pdf-lib exposes low-level content streams, resources and operators. A structural engine could try to:

- Delete text-showing operators that intersect a region.
- Delete image and form XObject paint operators.
- Delete vector path operators.
- Remove annotations and metadata.

**Rejected for P1.4 secure redaction.** Reasons:

1. Text can be painted by multiple operators, clipping paths, Form XObjects, Type 3 fonts, patterns, or shared resources used by other pages.
2. Simply deleting a nearby operator can leave the same text in a shared resource or in an unreferenced object.
3. Images can be referenced by multiple pages or nested forms; deleting one paint call does not prove the image bytes are gone.
4. Vector graphics can be split across multiple paths and clipping states.
5. Appearance streams, optional content groups, hidden text and attachments need separate handling.
6. A partial implementation would be easy to over-claim and difficult to verify against adversarial PDFs.

A structural mode could be added later only with a documented whitelist and independent adversarial testing. It is not claimed in P1.4.

### Raster-redaction option

Render each page’s visible output, paint opaque black over the chosen normalized rectangles, and build a **new** PDF containing only one image per page.

**Accepted.** This provides a strong guarantee for supported content:

- No original text operators, fonts, images, vector paths, form XObjects, annotations, appearance streams, attachments, JavaScript, optional content or metadata are carried into the output.
- Sensitive pixels under black regions are replaced before the image is encoded.
- Unrelated visible content remains visually intact.
- Page count and displayed page dimensions are preserved.
- Output can be independently reopened and checked for original text, forms, annotations, attachments and sensitive stream markers.

### Trade-off

The output is intentionally **image-only**:

- Text is not selectable or searchable.
- Vector graphics become raster.
- Forms are non-interactive.
- Links, comments and annotations are removed.
- Page-rotation metadata is normalized to the rendered orientation.
- File size may increase.
- Accessibility text is not preserved.

These limitations are disclosed in the UI, registry and documentation. The tool is accepted as **Available for secure raster redaction**, not as a text-preserving structural redactor.

---

## 3. Supported content types

| Content | Secure removal claim | Mechanism |
| --- | --- | --- |
| Visible text | Yes | Original text operators/fonts excluded from rebuilt output |
| Raster images | Yes | Rendered pixels only; original image objects excluded |
| Vector graphics | Yes | Rendered pixels only; original path objects excluded |
| Form XObjects | Yes | Rendered appearance only; original XObjects/forms excluded |
| Widget appearances / forms | Yes | Rendered appearance only; output has no AcroForm |
| Annotations and appearance streams | Yes | Rendered visible appearance only; no annotation dictionaries in output |
| Hidden text / OCR layers | Yes | Not rendered; no text layer in output |
| Optional content | Yes | Only rendered visible state is captured; no optional-content groups retained |
| Attachments / embedded files | Yes | New output has no embedded-file name tree |
| Document metadata | Configurable | Removed by default; optional basic Info-field copy when sanitization is disabled |
| JavaScript / actions | Yes | Not executed and not carried into the new PDF |
| XFA | Rejected | Detection is best-effort; XFA is not edited or evaluated |
| Encrypted PDFs | Rejected | Must be unlocked first |
| Malformed PDFs | Rejected / fail closed | PDF.js/PDFium parse errors mapped to safe errors |

---

## 4. Security boundary

The security guarantee is for **visible page content** and for the absence of the original PDF object graph in the output. It does not guarantee:

- That the user selected every sensitive region.
- That a third-party viewer’s rendering matches PDF.js/PDFium exactly.
- That screenshots, caches, swap files, browser memory or the original file are erased.
- That a PDF with malicious parser exploits is safe merely because APOS renders it.
- That the output preserves accessibility, selectable text, forms or links.

The source file is never overwritten. Output validation rejects an output that retains text, forms, annotations, attachments or metadata when sanitization is enabled.

---

## 5. Limits

- Browser: 100 MB, 100 pages, 500 regions.
- Optional API: existing 50 MB / 300-page upload cap; redaction limited to 100 pages and 500 regions.
- Render target: approximately 200 DPI, capped by page pixel budget.
- One output image per page; PNG lossless.
- At least one region is required before applying.
- All pages are rasterized, including pages without regions, to avoid retaining any original object graph.

---

## 6. Independent verification plan

Fixtures with known markers will cover:

- Text-only PDFs.
- Image-only PDFs.
- Mixed text/image/vector PDFs.
- Rotated pages.
- Multi-page PDFs.
- Multiple and overlapping regions.
- Forms, annotations and embedded files.
- Metadata.
- Malformed and encrypted PDFs.

Verification will use pypdf and pypdfium2 independently of the browser engine:

1. Reopen output and compare page count/dimensions.
2. Extract text and search decompressed streams for markers.
3. Count image/form XObjects and forms/annotations.
4. Inspect metadata and attachments.
5. Render output and sample redacted/unredacted pixels.
6. Save visual screenshots for review.

---

## 7. Decision

**Proceed with full-page raster redaction.** The tool may be marked **Available** only after independent verification confirms:

- Sensitive marker text is absent.
- Original form/annotation/attachment objects are absent.
- Metadata is absent when sanitization is enabled.
- Redacted regions render black.
- Unrelated content renders intact.
- P1.1, P1.2, P1.3 and broader APOS suites remain green.

If any of these checks fail, the tool must remain Conditional/Planned and the limitation must be documented.
