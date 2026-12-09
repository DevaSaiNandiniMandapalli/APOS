# APOS — Native Architecture Proposal

**Status:** proposal for approval. Nothing in this document is integrated.
**Boundary:** Phase 3 may implement adapters and tools only after approval.

---

## 1. Design goals

1. APOS-owned UI, identity, tool catalogue and data model.
2. Privacy-first: browser-local processing wherever practical.
3. No database, no accounts, no permanent document storage.
4. One reusable tool contract for every operation.
5. Engines are replaceable adapters, not the architecture.
6. Honest capability labels: Browser / Server / Unavailable.
7. Mobile, keyboard and touch friendly from the first tool.
8. No AGPL/GPL in the default distributable build without a recorded decision.

## 2. Layered architecture

```text
A. APOS UI (React/TS)
   ├── tool workspace, file picker, preview, thumbnails
   ├── progress, cancel, errors, download
   ├── mode badge: Browser / Local server
   └── responsive shell + accessible controls

B. Tool orchestration
   ├── tool registry + capability metadata
   ├── input validation + file signatures
   ├── mode selection (browser vs server)
   ├── job state/progress/cancel
   ├── error taxonomy + retry
   └── per-tool acceptance tests

C. Browser processing
   ├── Web Worker: PDF.js parsing/rendering
   ├── pdf-lib transformations
   ├── optional WASM (pdfcpu/pdfium/tesseract) after evaluation
   ├── transferable buffers + memory budget
   └── fallback prompt to server

D. Local server processing (optional)
   ├── FastAPI APOS API (same origin via dev proxy)
   ├── bounded worker pool
   ├── engine adapters (pdfcpu, qpdf, LibreOffice, Tesseract)
   ├── isolated temp workspace per job
   ├── output validation + expiring token
   └── automatic cleanup + audit metadata

E. Shared components
   ├── upload/drop zone + mobile picker
   ├── PDF/page preview and virtualized thumbnails
   ├── touch drag/reorder
   ├── progress + cancel + retry
   ├── download/ZIP handling
   └── privacy/mode disclosure + error messages
```

## 3. Tool contract

Every APOS tool must declare a manifest before UI work begins:

```ts
type ProcessingMode = "browser" | "server" | "native";

interface ToolManifest {
  id: string;                    // existing APOS tool id
  name: string;
  studioId: StudioId;
  input: {
    mime: string[];
    signatures: string[];        // %PDF-, PNG, JPEG, ZIP, ...
    maxFiles: number;
    maxBytesPerFile: number;
    maxTotalBytes: number;
    maxPages?: number;
  };
  output: { mime: string[]; multiple: boolean; archive?: "zip" };
  modes: ProcessingMode[];       // browser and/or server
  defaultMode: ProcessingMode;
  engine: {
    id: string;                  // "pdf-lib", "pdfcpu", "qpdf", ...
    version: string;
    licence: string;             // SPDX
    distribution: "allowed" | "conditional" | "prohibited" | "unknown";
  };
  limits: {
    timeoutMs: number;
    maxConcurrency: number;
    maxOutputBytes: number;
  };
  privacy: {
    uploadsToServer: boolean;
    externalNetwork: false;
    retention: "memory-only" | "temp-job";
  };
  tests: string[];               // fixture/test ids
}
```

A tool cannot appear as **Available** until:
- its manifest validates;
- an engine adapter passes contract tests;
- browser/server modes are disclosed;
- cleanup and limits are tested;
- the licensing gate allows the adapter in the build.

## 4. Engine adapter interface

```ts
interface PdfEngineAdapter {
  id: string;
  licence: EngineLicence;
  capabilities: Set<Operation>;
  run(operation: Operation, input: JobInput, options: unknown, signal: AbortSignal): Promise<JobOutput>;
  health?(): Promise<{ ok: boolean; detail?: string }>;
}
```

Adapters:

- `BrowserPdfLibAdapter` — page copy/rotate/watermark/page numbers/metadata.
- `BrowserPdfJsAdapter` — render, text extraction, thumbnails, page count.
- `PdfCpuAdapter` — merge/split/reorder/rotate/compress/encrypt/decrypt.
- `QpdfAdapter` — validation/repair/structural inspection/encryption.
- `LibreOfficeAdapter` — Office→PDF (conditional).
- `TesseractAdapter` — OCR (conditional).
- `PdfPlumberAdapter` — text/table extraction (server).
- `Pptx/Image/CSV` original adapters — only if APOS builds them.

Adapters must not leak upstream UI, file names, or assumptions into the tool
layer. The UI sees only operation results and typed errors.

## 5. Processing-mode selection

```text
if file size <= browserBudget && pages <= browserPageBudget
   and operation has a browser adapter:
       Browser mode (default)
else:
       show "This operation needs the local APOS server" + explicit action
```

Rules:

- Never call the server silently.
- Show a persistent mode badge before processing.
- Server results must be downloaded through an expiring token.
- Browser mode must not claim server-side work.
- If the browser budget is exceeded, offer server mode rather than crashing.
- The user can explicitly choose server mode for a supported tool.

Initial budgets (proposal, to be tuned by tests):

| Resource | Browser default | Server default |
| --- | ---: | ---: |
| File size | 50 MB | 200 MB |
| Total files | 10 | 30 |
| Pages | 300 | 2,000 |
| Concurrent jobs | 1 per tab | 2–4 global |
| Timeout | 60 s | 120 s |
| Output | 100 MB | 500 MB |

These are product limits, not measured performance claims. They require
fixture/benchmark validation.

## 6. File lifecycle

```text
select
  → signature + size + page validation
  → job id (in-memory)
  → browser buffers OR server temp workspace
  → process (worker/subprocess, timeout, cancel)
  → validate output (header, size, page count, no overwrite)
  → issue download (browser Blob or expiring token)
  → delete temp input/output/intermediate
  → retain only metadata in memory for job history
```

- The original upload is never modified.
- Server temp root is outside the web root.
- Names are sanitized; paths are generated, not client-supplied.
- Outputs are validated before being offered.
- Cleanup runs on success, failure, timeout, cancel, and process shutdown.
- If cleanup cannot be guaranteed, the UI must not claim forensic erasure.

## 7. Security design

| Risk | Control |
| --- | --- |
| Fake/malicious extension | Magic-byte signature validation, MIME cross-check. |
| Oversized files | Per-file and total caps; streaming where possible. |
| Zip bomb / decompression | Page/object/stream caps; no archive extraction of user ZIPs. |
| Path traversal | Generated job IDs; `path.basename`; containment checks. |
| Original overwrite | Always write a new output; never open original for write. |
| Local API misuse | Loopback only, origin check, per-session token, CSRF protection. |
| Arbitrary OS open | Do not expose upstream `open/reveal` endpoints; allowlist outputs. |
| Resource exhaustion | Worker pool, queue, timeouts, memory/page limits, rate limits. |
| External calls | Deny by default; no analytics; explicit AI/provider consent. |
| Log leakage | Log job ids/status only; never document text or file names in URLs. |
| Stale temp files | TTL sweeper + startup cleanup; test kill/crash paths. |
| Licence bypass | Adapter licence registry; release gate. |

## 8. Server deployment shape

Phase 3 can keep the modular monolith:

```text
apps/apos-web        React UI
apps/apos-api        FastAPI orchestration + upload/download
apps/apos-worker     optional Go/Python worker process (pdfcpu/qpdf)
```

The APOS API is the only browser-facing server. Engine processes listen on
loopback or use stdio/worker queues. No engine port is exposed to the browser.
No database; jobs live in memory; files are temporary and deleted.

If a Go worker is used, `pdf-toolkit/internal/engine` is a reference, not a
dependency to import blindly. Extract/rewrite under APOS ownership with tests.

## 9. Responsive and accessible tool UI

Every tool workspace must include:

- Single-column mobile layout; full-width drop zone; mobile file picker.
- 44 px minimum touch targets.
- Thumbnail grid with virtual scrolling; touch reorder with buttons as fallback.
- Sticky primary action that does not cover content.
- Preview that scales to viewport; no horizontal overflow.
- Progress with text + percentage; cancel; retry.
- Error panel with a plain-language cause and next action.
- Keyboard: focus order, Escape, arrow-key page reorder, Enter to process.
- Dark/light/system themes via existing APOS tokens.
- No hover-only affordances.

## 10. Testing strategy

1. **Unit**: validation, page ranges, filenames, limits, error mapping.
2. **Adapter contract**: each adapter runs the same fixture suite for its
   capabilities; output header/page count/size asserted.
3. **Browser E2E**: Playwright at 360/390/768/1024/1440; file selection,
   processing, download, cancel, errors.
4. **Security**: malformed PDFs, wrong passwords, oversized files, path
   traversal, concurrent requests, temp cleanup after failure.
5. **Licence gate**: CI checks adapter distribution status; prohibited adapters
   cannot be enabled in a release build.
6. **Regression**: no APOS tool count inflation; unavailable tools remain
   unavailable.

## 11. What Phase 2 does not decide

- Whether APOS buys a PyMuPDF/Ghostscript commercial licence.
- Whether APOS accepts AGPL for a separate service.
- Whether LibreOffice is bundled or installed separately.
- Exact browser memory budgets (require benchmarks).
- Whether native desktop is part of the product.
- Whether AI features use local models or a provider.

These are approval and legal/product decisions, not implementation details.
