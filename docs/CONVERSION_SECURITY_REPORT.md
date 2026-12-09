# APOS Conversion Security Report

**Phase:** 4
**Scope:** browser conversion tools, local APOS conversion service, temporary
files, downloads, Markdown rendering and Office adapter.
**Result:** browser security **13/13 passed**; API security tests **18/18 total
pytest tests passed** (including adversarial cases).

Evidence:

- `docs/verification/phase4-security-results.json`
- `apps/apos-api/tests/test_api.py`
- `apps/apos-api/tests/test_converters.py`

---

## 1. Trust boundaries

```text
User file
  ├── Browser-local tools: File API → PDF.js/Canvas/pdfmake → Blob download
  └── Local-service tools: multipart POST → loopback FastAPI → temp dirs → download token
```

- Browser-local tools do not send document bytes over the network.
- Local-service tools send bytes only to `127.0.0.1:8000` through the APOS Vite
  dev proxy, after an explicit disclosure checkbox.
- No cloud service, CDN conversion API, analytics upload or hidden fallback is
  configured.

---

## 2. Upload validation

| Control | Implementation |
| --- | --- |
| Filename sanitization | `Path(raw).name`, control/special character removal, reserved Windows name handling, 100-char stem |
| Extension allowlist | `.pdf` for PDF tools; Office allowlist for Office tool |
| MIME trust | Browser MIME is not trusted; bytes are validated |
| PDF signature | `%PDF-\d\.\d` in the first 1024 bytes |
| Office signature | ZIP `[Content_Types].xml` + expected `word/`/`xl/`/`ppt/`/`content.xml`, or OLE2 header for legacy |
| Empty file | Rejected |
| Per-file size | 50 MB PDF/Office; 25 MB image; 2 MB Markdown |
| Total size | 150 MB images; request-level middleware rejects oversized conversion bodies |
| Page count | 300 server pages; 100 image-export pages; 2,000 Phase 3 preview pages |
| Encrypted PDF | pypdf `is_encrypted` → clear `encrypted-pdf` error |
| Malformed PDF | pypdf/pdfplumber parser errors → `invalid-pdf` |
| Request body limit | `Content-Length` checked before multipart parsing; stream reader enforces actual bytes |

No user-supplied filename becomes a filesystem path. Output names are generated
from a sanitized stem inside a server-created temporary directory.

---

## 3. Local service hardening

- Binds to `127.0.0.1` (development launcher).
- CORS allows only `127.0.0.1`/`localhost` on ports 5173 and 4173; methods limited
  to GET/POST/OPTIONS.
- No wildcard origin.
- Per-client rate limit: 20 conversion jobs per 60 seconds.
- Concurrency semaphore: 2 jobs; bounded timeout (default 120 s).
- Isolated input `TemporaryDirectory` and output job directory under the OS temp
  root or `APOS_CONVERSION_TEMP`.
- Input is deleted immediately after the conversion finishes.
- Output is deleted after the first successful download or after the 10-minute
  token TTL.
- Download token is 32-byte URL-safe randomness, compared with
  `hmac.compare_digest`.
- Download response includes `Cache-Control: no-store` and
  `X-Content-Type-Options: nosniff`.
- No endpoint accepts a filesystem path.
- No arbitrary file open/reveal endpoint.
- Error responses contain a stable code and message, not internal paths or stack
  traces.
- Logs use a generic message; document content is never logged.

The in-memory job registry is process-local. The documented service runs one
Uvicorn worker; horizontal scaling would require a shared job store, which is
outside this phase and not implemented.

---

## 4. Output hardening

- DOCX/XLSX/PPTX/PDF are reopened by independent parsers before return.
- Generated files with zero content fail validation.
- Spreadsheet values that begin with `=`, `+`, `@` are written as strings, not
  formulas, preventing formula injection from PDF content.
- PDF text is never evaluated as code.
- Office conversion output is validated with pypdf.
- Browser PDFs are reopened with pdf-lib.
- Markdown output is reopened with pdf-lib.

---

## 5. Markdown rendering security

- `markdown-it` configured with `html: false`.
- Raw HTML is displayed as plain text, never executed.
- Unsafe link schemes (`javascript:`, `data:`, `file:`, `vbscript:`) are not
  converted to clickable links.
- External images are not loaded; alt text is shown.
- `react-markdown` does not use `rehype-raw` or `dangerouslySetInnerHTML`.
- pdfmake receives a local document definition with bundled fonts.
- Security test filled the editor with `<script>alert('xss')</script>` and a
  remote image URL:
  - 0 external HTTP(S) requests.
  - 0 script dialogs.
  - No `/api/convert` request.
- Generated PDF still reopened successfully.

---

## 6. Browser privacy tests (13/13)

`npm run test:conversion:security`:

| Check | Result |
| --- | --- |
| PDF to Images makes no `/api/convert` request | Pass |
| PDF to Images contacts no external origin | Pass (97 requests, 0 external) |
| PDF to Images executes no content scripts | Pass |
| Images to PDF makes no `/api/convert` request | Pass |
| Images to PDF contacts no external origin | Pass (76 requests, 0 external) |
| Images to PDF executes no embedded scripts | Pass |
| Markdown to PDF makes no `/api/convert` request | Pass |
| Markdown does not fetch remote images | Pass (82 requests, 0 external) |
| Markdown raw HTML does not execute | Pass |
| PDF to Word discloses the local service before upload | Pass |
| PDF to Word uses only local conversion endpoints | Pass (1 upload, 1 download) |
| PDF to Word contacts no external origin | Pass (98 requests, 0 external) |
| Download token is path-scoped, not a filesystem path | Pass |

`blob:`/`data:` URLs are treated as local, not external; only HTTP(S) origins are
counted.

---

## 7. API security tests

`npm run test:api` includes:

- Malformed PDF rejected with `invalid-pdf`.
- Wrong extension rejected with `unsupported-format`.
- Invalid options rejected with `invalid-options`.
- No-tables result returned as `no-tables`, not an empty workbook.
- Office valid DOCX returns `engine-unavailable` (503) because LibreOffice is not
  enabled.
- Filename `../../CON.pdf` is sanitized; output name contains no path or `..`.
- Download token is single-use; second GET returns 404.
- CORS preflight:
  - Allowed origin `http://127.0.0.1:5173` receives the allow header.
  - `https://example.com` does not.
- Capability response reports Office as conditional.
- All generated outputs are reopened and structurally validated.

---

## 8. Office adapter security

The adapter is disabled, but its code still enforces:

- Extension allowlist and real signature checks.
- Isolated LibreOffice profile per job.
- Fixed argument array; no shell interpolation.
- Timeout and process-tree termination on Windows.
- Output directory restricted to the job temp directory.
- pypdf output validation.
- No arbitrary browser-provided path.
- No online fallback.

If enabled later, it must undergo the same tests plus real DOCX/XLSX/PPTX output
validation.

---

## 9. Residual risks

1. **No antivirus scanning.** Files are parsed by Python/JS libraries in a
   sandboxed process/tab. A parser vulnerability could crash the process or tab.
2. **Async timeout does not kill a Python thread.** The HTTP request returns 504,
   but a CPU-bound parser thread may finish later. Page/size caps reduce this.
3. **Single-process job registry.** Multiple Uvicorn workers are unsupported.
4. **No authentication on the local API.** Loopback binding and CORS are the
   controls. Any local process can reach the port; this is a local-development
   model, not a multi-user deployment.
5. **No production HTTPS.** Development runs on loopback HTTP. Deployment must
   add TLS and a stricter CSP.
6. **No full CSP.** The app does not yet define a production Content-Security
   Policy.
7. **Browser memory limits.** Large compressed images/PDFs can exhaust a tab
   within the configured caps.
8. **PDF parser surface.** pdfplumber/pdfminer, pypdf and PDF.js are non-trivial
   parsers; keep them patched.
9. **LibreOffice disabled but installed later.** Enabling it introduces a
   large native attack surface; keep the subprocess isolation and timeout.
10. **Real-device mobile memory** is not benchmarked.

---

## 10. Verdict

The implemented Phase 4 surface meets the phase requirements:

- Browser-local tools perform no document upload.
- Local-service tools disclose the local upload and use only loopback.
- No external conversion API.
- Uploads are signature-validated and bounded.
- Temporary files are isolated and cleaned.
- Downloads use expiring one-time tokens.
- Outputs are validated.
- Markdown cannot execute HTML/scripts or fetch remote images.
- Office conversion is not faked.

Residual risks are documented and are deployment/hardening items, not hidden
data flows.
