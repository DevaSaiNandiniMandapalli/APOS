# APOS Engine Adapter Reference

**Phase 3 engine:** `apos-browser-pdf`
**Status:** browser adapter enabled; server adapter intentionally absent.

## 1. Core types

`apps/apos-web/src/core/engine/engine-adapter.ts` defines:

```ts
type ProcessingMode = "browser" | "server";
type ProcessingOperation = "merge" | "split" | "rotate" | "extract";

interface EngineManifest {
  id: string;
  name: string;
  version: string;
  license: string;
  mode: ProcessingMode;
  operations: ProcessingOperation[];
  supportedInputFormats: string[];
  maxFileBytes: number;
  maxTotalBytes: number;
  maxPagesPerFile: number;
  knownLimitations: string[];
}

interface ProcessedFile {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

interface ProcessedArchive {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

interface ProcessingResult {
  files: ProcessedFile[];
  archive?: ProcessedArchive;
}
```

## 2. Registry

`engine-registry.ts` registers the browser adapter and resolves an engine by
operation:

```ts
export function getEngineForOperation(
  operation: ProcessingOperation,
): EngineAdapter
```

Current manifest:

| Field | Value |
| --- | --- |
| id | `apos-browser-pdf` |
| name | APOS Browser PDF Engine |
| version | 1.0.0 |
| licence | MIT (pdf-lib) + Apache-2.0 (PDF.js) |
| mode | `browser` |
| operations | merge, split, rotate, extract |
| inputs | application/pdf |
| limits | shared `PROCESSING_LIMITS` |

`Page Counter` and `PDF Metadata` use `core/pdf/pdf-inspector.ts` directly; they
are read-only inspection operations and do not need a transformative adapter.
The manifest's operation list is intentionally the transformation surface, not
every inspection helper.

## 3. Worker protocol

`core/engine/worker-types.ts`:

```ts
interface WorkerFileInput {
  name: string;
  bytes: ArrayBuffer;
  size: number;
}

interface WorkerRequest {
  id: string;
  operation: ProcessingOperation;
  files: WorkerFileInput[];
  options: unknown;
}

type WorkerResponse =
  | { type: "progress"; id: string; progress: ProcessingProgress }
  | { type: "result"; id: string; result: ProcessingResult }
  | { type: "error"; id: string; error: {...} };
```

`PdfWorkerClient` creates one worker per job, transfers cloned input buffers,
listens for progress, resolves output, times out after 120 s, and cancels by
terminating the worker.

## 4. Operation options

### Merge

```ts
{ } // order is the file array order
```

### Split

```ts
type SplitOptions =
  | { mode: "every-page" }
  | { mode: "ranges"; ranges: string }
  | { mode: "every-n"; pagesPerFile: number }
  | { mode: "boundaries"; boundaries: string };
```

### Rotate

```ts
interface RotateOptions {
  rotations: Record<number, number>; // 0-based page index -> delta 0/90/180/270
}
```

The UI stores 1-based page numbers and converts at the adapter boundary.

### Extract

```ts
interface ExtractOptions {
  pages: number[]; // 0-based indices in output order
}
```

## 5. Adding another browser operation

1. Add the operation to `ProcessingOperation`.
2. Add a pure function to `core/pdf/pdf-processor.ts`.
3. Add a worker dispatch case.
4. Add UI controls and validation.
5. Add a manifest operation and known limitations.
6. Add unit tests that reopen output.
7. Add E2E acceptance at 360/390/768/1440.
8. Do not mark the tool available until all tests pass.

## 6. Future server adapter rules

A server adapter must not be enabled until it has:

- Loopback-only binding.
- Explicit session/job token authentication.
- CORS restricted to the APOS origin.
- Request origin/CSRF checks.
- File signature, size and page validation.
- Isolated temporary job directories.
- Bounded concurrency and hard timeout.
- Cancellation.
- Output validation.
- Automatic cleanup.
- No arbitrary open/reveal endpoint.
- A licence decision recorded in the adapter manifest.

The existing PDF Toolkit API must not be exposed directly. It is a reference for
a future APOS worker, not a production APOS server.

## 7. Failure classification

The worker catches any thrown error and maps it through
`toProcessingError`. Unknown errors become `worker-failed` or `invalid-pdf`;
encrypted errors become `encrypted-pdf`. The UI never turns an engine failure
into a success message.

## 8. Test contract

For every adapter operation:

- Produce a real output.
- Reopen the output with pdf-lib.
- Assert page count, page order, dimensions, rotation or metadata.
- Assert the source hash is unchanged.
- Assert no external request.
- Test malformed/empty/wrong-extension/oversized inputs.
- Test encrypted input behavior.
- Test duplicate output names.
- Test mobile layout and download.
