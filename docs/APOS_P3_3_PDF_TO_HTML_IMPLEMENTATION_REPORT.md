# APOS P3.3 - PDF to HTML Implementation Report

**Date:** 27 November 2026  
**Status:** **Implemented and browser-verified; owner manual acceptance pending**  
**Route:** `/tools/pdf-to-html`  
**Mode:** Browser-local  
**Registry:** `pdf-to-html` — Available

---

## 1. Scope delivered

A real browser-local PDF to HTML converter that:

- Loads selectable-text PDFs with the existing PDF.js worker.
- Reuses the verified P3.2A text/structure pipeline.
- Produces safe semantic HTML with:
  - `<section class="page" data-page="N">` page sections,
  - H1-H3 headings,
  - paragraphs,
  - ordered/unordered/nested lists,
  - simple tables with `<thead>`/`<tbody>`,
  - safe HTTP/HTTPS/mailto links,
  - image references (no binary image export),
  - page markers (comments, visible, or none).
- Escapes document text and drops unsafe URL schemes.
- Uses an inline screen/print stylesheet; no external CSS, scripts, fonts or images.
- Provides a sandboxed iframe preview.
- Downloads a standalone `.html` file.
- Enforces 50 MB / 300 pages / 5 MB output / 2M character limits.
- Processes entirely in the browser; no document upload, API call, AI or OCR.

---

## 2. Architecture

```text
PDF file
  → inspectSelectedPdf (signature/size/pages)
  → PDF.js worker (extractPdfPages)
  → buildMarkdownBlocks (shared P3.2A structure model)
  → renderHtml (escape, semantic mapping, page sections)
  → validateHtmlOutput (active content / unsafe links)
  → sandboxed preview + .html download
```

Files added:

- `apps/apos-web/src/core/html/pdf-html.ts`
- `apps/apos-web/src/core/html/pdf-html.test.ts`
- `apps/apos-web/src/features/conversion/PdfToHtmlTool.tsx`
- `scripts/verification/p3_3-html-check.mjs`

Files updated:

- `apps/apos-web/src/features/conversion/ids.ts`
- `apps/apos-web/src/features/conversion/ConversionWorkspace.tsx`
- `apps/apos-web/src/lib/tools.ts`
- `apps/apos-web/src/core/conversion/conversion-limits.ts`
- `package.json` (`test:pdf-to-html`)

No dependency was added.

---

## 3. Security design

- All document text is HTML-escaped (`& < > " '`).
- Only `http:`, `https:` and `mailto:` links are emitted.
- Generated output is rejected if it contains scripts, iframes, objects, embeds or unsafe link schemes.
- The preview uses `sandbox=""` and cannot execute scripts.
- The HTML includes a restrictive `Content-Security-Policy` meta tag.
- No external CSS, scripts, fonts or images are referenced.
- No PDF bytes, text or HTML are uploaded or sent to an AI provider.
- Source PDF is never modified.
- Output size/count limits are enforced before download.

---

## 4. Verification

| Check | Result |
| --- | ---: |
| Route and Available status | PASS |
| Browser-local disclosure | PASS |
| Report conversion | PASS — 3,858-byte HTML |
| Semantic heading/table/page structure | PASS |
| Safe output | PASS |
| UTF-8 content | PASS |
| Source preservation | PASS |
| Network privacy | PASS — 0 external requests |
| Injection escaping | PASS |
| Scanned PDF rejection | PASS |
| Encrypted PDF rejection | PASS |
| Mobile layout | PASS — 0 overflow |

**P3.3 E2E: 12/12.**  
**Unit tests: 152/152** (4 new HTML tests).  
**Typecheck: PASS.**  
**Production build: PASS.**

Evidence: `docs/verification/p3_3-html-results.json`, `.apos/output/p3_3/phase4-report.html`.

---

## 5. Limitations

- Scanned/image-only PDFs require OCR.
- HTML is semantic, not a visual PDF replica.
- Complex columns, absolute positioning and merged/borderless tables may differ.
- Image binaries are not exported; image references are textual only.
- Internal links, forms, comments, attachments and metadata are not preserved.
- Hidden/occluded text may be extracted; visual overlays are not secure redaction.
- Maximum 50 MB / 300 pages.

---

## 6. Owner acceptance

**OWNER ACCEPTANCE PENDING.**

The owner should open:

`http://127.0.0.1:8090/tools/pdf-to-html`

and verify real PDFs, headings, lists, tables, links, preview and download. Automated verification is not owner acceptance.

> Note: Docker Desktop was unable to start on this machine during P3.3 verification. The production Vite preview build at `127.0.0.1:8090` was used for the browser E2E; the Docker `:8080` route will be updated when Docker Desktop is available.
