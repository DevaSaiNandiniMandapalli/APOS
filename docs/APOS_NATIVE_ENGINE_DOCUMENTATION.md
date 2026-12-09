# APOS Native Engine Documentation

**Phase:** 3
**Status:** implemented, browser-local, verified.
**Engine version:** APOS Browser PDF Engine 1.0.

---

## 1. What the engine does

The APOS native engine performs six real PDF operations entirely in the browser:

1. Merge PDF.
2. Split PDF.
3. Rotate PDF.
4. Extract Pages.
5. Page Counter.
6. PDF Metadata (read-only).

It does **not** embed any upstream application, iframe, server engine, or
restricted PDF library. The processing libraries are:

| Library | Version | Licence | Role |
| --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | Load, copy, rotate, save PDFs; metadata read. |
| PDF.js | 6.5.438 | Apache-2.0 | Page rendering and preview thumbnails. |
| fflate | 0.8.3 | MIT | ZIP archive creation for Split. |

The server adapter is **disabled** in Phase 3. There is no silent fallback.

---

## 2. Source map

```text
apps/apos-web/src/
├── core/
│   ├── engine/
│   │   ├── engine-adapter.ts        manifest + result/progress contracts
│   │   ├── engine-registry.ts       browser engine registration and lookup
│   │   ├── processing-mode.ts       browser/server mode labels
│   │   ├── processing-errors.ts     typed APOS errors
│   │   ├── processing-limits.ts     size/page/time budgets
│   │   ├── processing-progress.ts   progress shape
│   │   ├── usePdfJob.ts             React job hook
│   │   └── worker-types.ts          worker request/response types
│   ├── files/
│   │   ├── file-types.ts            PDF MIME/signature/version helpers
│   │   ├── file-validator.ts        extension, MIME, signature, size checks
│   │   └── file-naming.ts           sanitized + unique output names
│   ├── pdf/
│   │   ├── pdf-loader.ts            pdf-lib loading + encrypted/malformed errors
│   │   ├── pdf-inspector.ts         page count, sizes, metadata, version
│   │   ├── pdf-metadata.ts          metadata type re-exports
│   │   ├── page-ranges.ts           1-based range/boundary parsing
│   │   ├── pdf-processor.ts         merge/split/rotate/extract + ZIP
│   │   └── selected-pdf.ts          UI file selection + inspection
│   └── workers/
│       ├── pdf.worker.ts            pdf-lib transformations in a Web Worker
│       └── pdf-worker-client.ts     per-job worker lifecycle + cancel
├── components/
│   ├── files/PdfDropzone.tsx        accessible drag/drop + mobile picker
│   ├── pdf-preview/PdfThumbnailGrid.tsx
│   ├── processing/ToolShell.tsx
│   ├── processing/ProcessingProgressPanel.tsx
│   ├── processing/ToolErrorPanel.tsx
│   └── downloads/DownloadPanel.tsx
└── features/pdf-tools/
    ├── MergePdfTool.tsx
    ├── SplitPdfTool.tsx
    ├── RotatePdfTool.tsx
    ├── ExtractPagesTool.tsx
    ├── PageCounterTool.tsx
    ├── PdfMetadataTool.tsx
    ├── ToolWorkspace.tsx
    └── ids.ts
```

---

## 3. Processing contract

Every operation follows the same flow:

```text
File selection
  → extension + MIME + magic-byte signature
  → file size / total size / count limits
  → PDFDocument.load (encrypted/malformed error mapping)
  → page count / page limit
  → user options validation
  → Web Worker (pdf-lib)
  → output PDF validation by reopening
  → Blob download with a sanitized name
  → object URL revoked
```

The worker receives file bytes and options, emits progress events, returns output
bytes and optional ZIP, or returns a typed error. The main UI never performs a
pdf-lib transformation.

### Mode disclosure

The tool page always shows **Browser-local** and a privacy notice. No server
button, hidden proxy, or automatic fallback exists.

### Cancellation

`PdfWorkerClient.cancel()` terminates the worker and rejects with
`ProcessingError("cancelled")`. This is intentionally a hard cancel: the worker
and all intermediate bytes are discarded. Cancellation is wired into the shared
progress panel. It was not separately E2E-timed because the fixture operations
finish faster than a human cancel action.

---

## 4. Limits

Configured in `core/engine/processing-limits.ts`:

| Limit | Value |
| --- | ---: |
| Per-file size | 100 MB |
| Total selection size | 250 MB |
| Merge files | 20 |
| Total merged pages | 5,000 |
| Pages per input PDF | 2,000 |
| Split outputs | 100 |
| Extract pages | 500 |
| Preview thumbnails | 80 |
| Worker timeout | 120 s |
| Filename length | 120 chars |

Limits are enforced in the UI and again in the engine. They are product limits,
not claims of unlimited processing.

---

## 5. Error model

| Code | Meaning |
| --- | --- |
| `invalid-extension` | Not a `.pdf` / PDF content type |
| `invalid-signature` | Missing `%PDF-x.y` header |
| `empty-file` | Zero-byte file |
| `file-too-large` | Per-file cap exceeded |
| `total-too-large` | Total selection cap exceeded |
| `too-many-files` | File/output cap exceeded |
| `invalid-pdf` | Malformed PDF / page tree cannot be read |
| `encrypted-pdf` | Password-protected PDF |
| `page-limit` | Page/output cap exceeded |
| `invalid-page-range` | Bad range/boundary/rotation |
| `no-pages` | Empty selection or no page|
| `no-output` | Split produced no output |
| `worker-failed` | Worker/engine failure/timeout |
| `cancelled` | User terminated the job |

Errors are rendered by `ToolErrorPanel`; details are not sent to a server and
document content is never logged.

---

## 6. Preview pipeline

`PdfThumbnailGrid`:

- Reads the selected `File` as an ArrayBuffer.
- Uses PDF.js in its own worker (`GlobalWorkerOptions.workerSrc` bundled by Vite).
- Renders up to 80 pages at a bounded scale.
- Destroys the PDF loading task on unmount/file change.
- Handles encrypted/malformed PDFs without taking down the page.
- Uses `loading="lazy"` thumbnails.
- For rotate, applies CSS rotation for preview while the actual page geometry is
  changed later by the worker.
- For extract/rotate, the preview is selection-aware; for merge/split it is
  preview-only.

---

## 7. File lifecycle and privacy

- Source files are read from the browser file picker; no upload request.
- Worker input bytes are cloned and transferred; the original `File` remains
  untouched.
- Output is a new Blob; originals are never written or modified.
- Download URLs are revoked after 30 seconds.
- No LocalStorage/IndexedDB document storage.
- No analytics, CDN, or third-party document service.
- No internal filesystem path is exposed.

The security test confirmed all requests stayed on the APOS dev origin and no
pdfcpu/S-PDF/PDF Master port was contacted.

---

## 8. Current tool routes

| Tool | Route | Registry id |
| --- | --- | --- |
| Merge PDF | `/tools/merge-pdf` | `merge-pdf` |
| Split PDF | `/tools/split-pdf` | `split-pdf` |
| Rotate PDF | `/tools/rotate-pdf` | `rotate-pdf` |
| Extract Pages | `/tools/extract-pages` | `extract-pages` |
| Page Counter | `/tools/page-counter` | `page-counter` |
| PDF Metadata | `/tools/pdf-metadata` | `pdf-metadata` |

`ToolDetailPage` lazy-loads the engine workspace, keeping the initial APOS
bundle at ~405 kB while the PDF workspace chunk loads only when needed.

---

## 9. Verification

```powershell
npm run test:unit       # 31 tests
npm run test:tools      # 75 browser checks
npm run test:security   # 3 network/security checks
npm run typecheck
npm run build
```

Reports:

- `docs/verification/phase3-tools-results.json`
- `docs/verification/phase3-security-results.json`
- `docs/verification/phase3-performance.json`
- `docs/APOS_PHASE_3_TEST_REPORT.md`
