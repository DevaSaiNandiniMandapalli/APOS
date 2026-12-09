# APOS PDF Editor Security Report

**Phase:** 5
**Scope:** Edit PDF Text, Watermark PDF, Add Page Numbers, Reorder Pages, N-up
Layout, Crop PDF.
**Result:** browser security **24/24 passed**; all six tools browser-local.

Evidence:

- `docs/verification/phase5-security-results.json`
- `docs/verification/phase5-tools-results.json`
- `apps/apos-web/src/core/pdf/pdf-editor-processor.test.ts`
- `apps/apos-web/src/core/pdf/pdf-geometry.test.ts`

---

## 1. Trust boundary

All Phase 5 tools run in the browser tab:

```text
File API → PDF.js canvas → pdf-lib in Web Worker → Blob download
```

No Phase 5 tool calls `/api/convert`, the local APOS Python service, an external
conversion API or analytics.

The security suite recorded 101–114 requests per run (Vite assets, PDF.js worker,
local dev status/HMR); every HTTP(S) request was loopback, **0 external**.

---

## 2. Input validation

| Control | Implementation |
| --- | --- |
| Extension | Phase 3 `validatePdfFile` requires `.pdf` |
| MIME/type | PDF content type or empty accepted; bytes checked |
| Magic signature | `%PDF-x.y` in first 1024 bytes |
| Empty file | Rejected |
| File size | 100 MB per PDF |
| Page count | 500 editor pages; 2,000 preview page limit |
| Encrypted PDF | clear `encrypted-pdf` error |
| Malformed PDF | pdf-lib page-tree validation; typed error |
| Image watermark | magic/decoder validation through image validator; PNG/JPEG only |
| Overlay count | 200 |
| Tile count | 400 per page |
| N-up pages | 500 |
| Crop | rejects a crop that leaves ≤1 pt |

No arbitrary paths are accepted. Output filenames are sanitized and generated
locally.

---

## 3. Browser-local guarantees

Security test performed one real operation per tool:

| Tool | `/api/convert` requests | External HTTP(S) |
| --- | ---: | ---: |
| Edit PDF Text | 0 | 0 |
| Watermark PDF | 0 | 0 |
| Add Page Numbers | 0 | 0 |
| Reorder Pages | 0 | 0 |
| N-up Layout | 0 | 0 |
| Crop PDF | 0 | 0 |

Each tool also displayed the APOS **Browser-local** badge and “Private by default”
disclosure.

No hidden upload, telemetry, cloud conversion or third-party resource was observed.

---

## 4. Output safety

- Source files are never overwritten.
- Export creates new Blobs; object URLs are revoked by the shared download panel.
- PDFs are reopened by pdf-lib in unit tests.
- E2E reopens every output with pypdf before recording success.
- Unsupported characters are rejected with `unsupported-character`; no silent
  encoding corruption.
- N-up embeds vector pages; no screenshots.
- Crop changes CropBox, not content; it is not described as redaction.
- Text editor is explicitly overlay-only; not described as original text
  replacement.
- Watermark/image text is real PDF content or an embedded image.
- No document content is logged to the console.

---

## 5. State and resource controls

- Undo history stores only small overlay/order arrays, max 50.
- Thumbnails are capped at 80 and re-rendered only when the file changes.
- Full-resolution pages are rendered one at a time at the current zoom.
- PDF processing runs in the existing dedicated Web Worker.
- Canvas and PDF.js loading tasks are cleaned up on unmount.
- Small-image/watermark object URLs are revoked on replacement/unmount.
- `beforeunload` warning is registered when unsaved edits exist.
- Text editor confirm prompt guards discarding unsaved overlays.
- Reorder reset/clear warns before discarding order changes.

---

## 6. Coordinate/rotation safety

The geometry utility is unit-tested for:

- 0/90/180/270 rotation,
- CropBox origin,
- display→PDF point/rectangle mapping,
- text rotation,
- crop inset mapping.

A coordinate error cannot silently place content outside the page? The overlay is
clamped on drag; width/height fields can exceed page bounds, but PDF drawing still
writes within the page content stream and viewers clip to page media. The UI
clamps drag/resize to page display bounds.

Visual verification rendered rotated-page outputs with test-only PDFium and
confirmed upright overlays/page numbers.

---

## 7. Dependency/licence boundary

No new dependency was added in Phase 5.

- pdf-lib 1.17.1 — MIT.
- PDF.js 6.5.438 — Apache-2.0.
- Existing React/TypeScript/Tailwind stack.

No PyMuPDF, MuPDF, pdf2docx, Ghostscript, Poppler, AGPL/GPL component or external
API.

The test-only PDFium renderer comes from the already-installed `pypdfium2`
transitive dependency and is not used in the APOS editor runtime.

---

## 8. Residual risks

1. PDF parsers (pdf-lib/PDF.js) process untrusted files in the browser tab; a
   parser bug could crash the tab but not escape the browser sandbox.
2. Browser memory exhaustion remains possible within 100 MB/500-page caps.
3. Standard fonts reject non-Latin; users may see a clear error rather than a
   conversion.
4. CropBox is not redaction; hidden content remains recoverable.
5. Overlay editing can obscure original text visually without removing it; the UI
   states this.
6. No production CSP/HTTPS yet.
7. Real iOS/Android hardware memory behavior is not benchmarked.
8. Undo/redo state is not persisted; refreshing loses unsaved edits (a warning is
   shown).

---

## 9. Verdict

The six Phase 5 tools satisfy the APOS privacy requirements:

- browser-local,
- no document upload,
- no external service,
- signature/size/page validation,
- bounded memory/state,
- clean object URLs,
- real output validation,
- honest limitations.

No hidden data flow was found.
