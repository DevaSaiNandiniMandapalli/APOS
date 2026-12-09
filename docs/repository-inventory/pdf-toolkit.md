# Repository inventory — PDF Toolkit

- **Repository:** https://github.com/DavidMarsanic/pdf-toolkit.git
- **Local path:** `acquisitions/pdf-toolkit`
- **Commit:** `b21aee4958671ab84b566e34d8595c6f03448efb` (`main`, 2026-08-22)
- **Licence:** MIT (`LICENSE` preserved)
- **Purpose:** single Go binary that serves a local UI for PDF operations using
  embedded pdfcpu.
- **Observed tool count:** 6
- **Local status:** binary server on `127.0.0.1:5177`; all 6 operations verified.

## Technology and structure

| Area | Details |
| --- | --- |
| Language | Go 1.25 (built with portable Go 1.27.4) |
| PDF engine | pdfcpu v0.15.0 (Apache-2.0), compiled into the binary |
| HTTP | `net/http` with SSE job progress |
| UI | Vanilla HTML/CSS/JS served from `web/static` |
| Package manager | Go modules (`go.mod`, `go.sum`) |
| CLI entry | `cmd/pdf-toolkit/main.go` |
| Engine | `internal/engine/engine.go` |
| Server | `internal/server/server.go`, `handlers.go` |
| Output paths | `internal/paths/output.go` |
| Browser integration | `internal/browser` |

## Tools

| Tool | Operation | Engine | Verified |
| --- | --- | --- | --- |
| Merge | `merge` | pdfcpu | Yes |
| Split | `split` | pdfcpu | Yes |
| Reorder / rotate / delete | `export` with page ops | pdfcpu | Yes |
| Compress | `compress` | pdfcpu | Yes |
| Protect | `protect` | pdfcpu | Yes |
| Unprotect | `unprotect` | pdfcpu | Yes |

The UI exposes these as drag/drop pages, merge, split, compress, and password
actions.

## API and IPC

- `POST /api/jobs` — multipart upload (`operation`, `params`, files) returns a job ID.
- `GET /api/jobs/{id}/events` — Server-Sent Events progress stream.
- `POST /api/reveal` — reveal an output in the OS file manager.
- `POST /api/open` — open an output file with the OS default app.
- Loopback-only HTTP server; optional automatic Chromium app window.

## Storage and cleanup

- Uploads are streamed to a temporary directory under `os.TempDir()/pdf-toolkit/<jobID>`.
- Outputs are written to `-output` if supplied; APOS uses
  `.apos/output/pdf-toolkit`. Without an override, the user's Downloads folder is used.
- The binary exits after 30 minutes of inactivity (upstream behaviour).
- No database, no cloud, no telemetry. The UI and API are local only.

## Environment and commands

| Variable | Purpose |
| --- | --- |
| `SECUREXE_HOSTED=1` | Suppress automatic Chromium window (used by APOS). |

```powershell
cd acquisitions/pdf-toolkit
go build -o .apos/build/pdf-toolkit.exe ./cmd/pdf-toolkit
.\bin\pdf-toolkit.exe -port 5177 -output ..\..\.apos\output\pdf-toolkit
```

APOS launcher target: `npm run dev:pdf-toolkit`.

## Verification

- `go vet ./...`: clean.
- `go test ./...`: no test files in the upstream repository.
- `go build`: pass, 20,954,112-byte binary.
- API tests: merge, split, compress, protect, unprotect, rotate/reorder — 6/6 pass.
- The initial rotate test failed because the test used 0-based page numbers; the
  engine expects 1-based `sourcePage`. Corrected and re-run successfully.

## Security observations

- The server is loopback-only and has no authentication. `OPTIONS /api/jobs`
  returns 405 and no CORS headers; direct cross-origin browser integration is not
  possible without a proxy or upstream changes. It buffers up to 512 MB per
  multipart request and has no concurrency/timeout/cancel endpoint. It is suitable
  for a local desktop session, not for exposing on a network.
- `/api/open` and `/api/reveal` act on paths supplied by the client. A malicious
  local page could try to trigger OS file-open actions; the loopback binding and
  browser/CSRF protections are the only barriers. APOS opens the upstream UI
  rather than calling these endpoints.
- pdfcpu parses untrusted PDFs in-process. Resource limits should be added before
  any shared/remote deployment.
- Do not commit the build binary; use `.apos/build` or a packaging pipeline.

## Licence

All resolved Go modules are permissive (Apache-2.0 / BSD-3-Clause / MIT). See
`docs/licenses/pdf-toolkit-go.md` for the module table. This is the safest
acquisition for a future APOS server-side adapter, subject to adding tests and
resource limits.
