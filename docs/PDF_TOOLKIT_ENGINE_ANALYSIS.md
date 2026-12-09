# PDF Toolkit — Engine Analysis

**Repository:** `acquisitions/pdf-toolkit`
**Commit:** `b21aee4958671ab84b566e34d8595c6f03448efb`
**Licence:** MIT
**Engine:** pdfcpu v0.15.0, Apache-2.0, compiled into a Go binary
**Verdict:** **Best first candidate for APOS server-side integration**, subject to adding APOS-level validation, limits and an orchestration proxy.

---

## 1. Go architecture

```text
cmd/pdf-toolkit/main.go        CLI flags, signal handling, idle server
internal/engine/               pdfcpu wrapper (UI-agnostic)
internal/jobs/                 in-memory job registry + SSE event replay
internal/server/               loopback HTTP API + static UI
internal/paths/                scratch and output directories
internal/browser/              optional Chromium app window
web/static/                    vanilla HTML/CSS/JS UI
```

The engine layer is deliberately small and has no knowledge of HTTP or the UI.
`engine.PageCount`, `Merge`, `Split`, `Export`, `Compress`, `Protect` and
`Unprotect` call pdfcpu with a default or AES configuration. This separation is
the most reusable part of the project.

## 2. Operations and implementation details

| Operation | Source | pdfcpu call | Notes |
| --- | --- | --- | --- |
| Page count | `internal/engine/engine.go:18` | `api.PageCountFile` | Used to validate export; not exposed as its own API route. |
| Merge | `engine.go:27` | `api.MergeCreateFile` | Requires at least two files. |
| Split | `engine.go:39` | `api.SplitFile` | Writes one PDF per `span` pages to a job directory, then ZIPs them. `span < 1` becomes 1. |
| Reorder / delete / duplicate / rotate | `engine.go:66` | `api.CollectFile` + `api.RotateFile` | `PageOp.SourcePage` is **1-based**; slice order is output order. Rotation groups are chained through a temp file. |
| Compress | `engine.go:107` | `api.OptimizeFile` | **Lossless only.** Deduplicates resources and drops redundant objects. It does not recompress images, so scans may barely shrink. |
| Protect | `engine.go:115` | `api.EncryptFile` with `model.NewAESConfiguration(password, password, 256)` | AES-256; empty password rejected. |
| Unprotect | `engine.go:127` | `api.DecryptFile` with `conf.UserPW` | Removes a known password; wrong password is classified as `ErrWrongPassword`. |

No OCR, Office conversion, rendering, image extraction, watermark, page numbers,
N-up, crop, signature or PDF/A is exposed by this project.

## 3. File-processing pipeline

1. `POST /api/jobs` with multipart fields `file` (one or more), `operation`, `params`.
2. `r.ParseMultipartForm(512 MB)`.
3. A job ID is created; a scratch directory is created under
   `os.TempDir()/pdf-toolkit/<jobID>`.
4. Uploaded names are reduced with `filepath.Base` and `.`/`..`/empty names are
   rejected (`sanitizeFilename`).
5. Files are streamed to the scratch directory with `io.Copy`.
6. A goroutine calls `dispatch`, which invokes the engine and writes outputs to
   the configured output directory (or Downloads).
7. Progress is published to the in-memory job registry and streamed over SSE
   (`GET /api/jobs/{id}/events`).
8. Scratch is removed with `defer os.RemoveAll(scratch)`; outputs are not deleted.
9. Output names use `uniqueOutputPath` to avoid overwriting an existing file.

APOS currently starts the binary with:

```text
pdf-toolkit.exe -port 5177 -output .apos/output/pdf-toolkit
SECUREXE_HOSTED=1
```

## 4. Limits and resource behaviour

| Limit | Actual behaviour | Assessment |
| --- | --- | --- |
| Request size | `maxUploadBytes = 512 << 20` (512 MB) | Too high for a public/shared service; acceptable for local desktop. |
| File count | No explicit cap in the handler | A multipart request could contain many files. |
| Page count | No explicit cap | pdfcpu may consume large CPU/memory on huge documents. |
| Concurrency | One goroutine per job, no semaphore/queue | Multiple uploads can run simultaneously and exhaust CPU/RAM. |
| Job timeout | None | A pathological PDF can run until the process dies. |
| Cancellation | `Job.Cancel` exists but no HTTP cancel endpoint | Client disconnect does not cancel the job. |
| Upload memory | `ParseMultipartForm` buffers up to 512 MB; large parts spill to temp | High peak memory. |
| Idle shutdown | 30 minutes with no activity and no active job | Good for a desktop app; not a service lifecycle. |
| Output retention | Outputs persist until the user deletes them | APOS must manage download/cleanup; upstream does not. |

**Measured fixture timings** from the Phase 1 smoke suite (2–3 page generated
PDFs, not a benchmark):

- merge: 16–127 ms
- split: 36–241 ms
- compress: 15–57 ms
- protect: 9–41 ms
- unprotect: 19–113 ms
- rotate/reorder: 44–74 ms

These timings must not be extrapolated to large or malformed PDFs.

## 5. HTTP API and browser integration

Routes:

```text
POST /api/jobs
GET  /api/jobs/{id}/events
POST /api/reveal
POST /api/open
GET  /                        (static UI)
```

- Binds **127.0.0.1 only** (`internal/server/server.go:51`).
- No CORS headers. `OPTIONS /api/jobs` returns **405** in the current binary.
- No authentication, CSRF token, or origin check.
- `/api/open` and `/api/reveal` accept any client-supplied path and pass it to
  the OS opener/revealer. There is no allowlist or ownership check.
- The static UI is same-origin, so it works without CORS. An APOS page at
  another origin cannot read responses directly.

### Browser-local interface feasibility

A browser page can communicate with the engine only if one of these is true:

1. **APOS server proxy (recommended).** APOS exposes a same-origin
   `/api/tools/...` endpoint, adds session/token validation, limits, validation,
   cleanup, and calls the local engine. The browser never talks to 5177.
2. Same-origin hosting of the engine UI under the APOS origin (not appropriate
   for APOS's own UI).
3. Add CORS, authentication, CSRF protection and allowlists to the engine
   (requires modifying upstream; not proposed in Phase 2).

The engine is transport-agnostic enough to be embedded as a Go library in a
future APOS worker, but Phase 2 does not do that.

## 6. Security review

Strengths:

- Loopback binding.
- argv arrays, no shell command construction.
- Job IDs are random 16-hex strings; scratch paths are derived, not user paths.
- Upload filenames are based and sanitised.
- Output collision avoidance prevents silent overwrite.
- `qpdf`-like output validation is not present here, but pdfcpu returns errors
  for invalid input.
- No telemetry or cloud calls.

Risks:

1. No file-signature validation; extension/MIME is not checked. pdfcpu parses
   arbitrary bytes.
2. No request authentication; any local process/browser page can create jobs.
3. No CORS/origin policy; a malicious page might submit a simple request
   (response is unreadable but processing still occurs).
4. `/api/open` and `/api/reveal` are path-confused local capabilities.
5. 512 MB multipart buffering and no concurrency cap are denial-of-service
   vectors on a shared machine.
6. No per-job cancellation route or timeout.
7. `SECUREXE_HOSTED=1` suppresses the browser window, but nothing prevents the
   binary being bound to another interface if launched manually; only the
   hard-coded loopback listener protects it.
8. No encryption of temporary files at rest. They are removed after a job, but
   filesystem recovery is outside the app's control.

## 7. Safely exposable operations for APOS

Recommended first adapter surface:

- Merge.
- Split by page span.
- Reorder/delete/duplicate/rotate pages.
- Protect (AES-256).
- Unlock (known password only).
- Compress as **lossless optimization**, clearly labelled (not a promise of
  large size reductions).

Not suitable without a different engine:

- Image-heavy compression / target-size compression.
- PDF→image, OCR, Office conversion, PDF/A.
- N-up, crop, watermark, page numbers, signatures, metadata editing.

## 8. Integration recommendation

Use PDF Toolkit as the **reference implementation for a Go worker**, not as a
drop-in APOS UI:

1. Keep it loopback-only.
2. Put APOS's own API in front of it or extract `internal/engine` into an APOS
   worker package.
3. Add content-signature checks, page/size/time limits, a bounded worker pool,
   per-job cancellation, origin/auth checks, and deterministic temp cleanup.
4. Return a short-lived download token, not a filesystem path.
5. Add contract tests against the same fixtures used in Phase 1.
6. Preserve MIT/Apache notices.

This is the lowest-licence-risk path to real APOS PDF operations.
