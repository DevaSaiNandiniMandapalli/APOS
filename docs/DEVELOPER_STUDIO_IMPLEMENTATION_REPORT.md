# Developer Studio Implementation Report

**Phase:** 8
**Date:** 22 November 2026
**Tools:** PDF to JSON, PDF Inspector, API Playground
**Status:** All Available

---

## 1. Tools and routes

| Tool | ID | Route | Mode |
| --- | --- | --- | --- |
| PDF to JSON | `pdf-to-json` | `/tools/pdf-to-json` | Browser-local |
| PDF Inspector | `pdf-inspector` | `/tools/pdf-inspector` | Local APOS service |
| API Playground | `api-playground` | `/tools/api-playground` | Local API, allowlisted |

---

## 2. PDF to JSON

### Source

`apps/apos-web/src/core/developer/pdf-to-json.ts`
`apps/apos-web/src/features/developer-studio/PdfToJsonTool.tsx`

### Behavior

- PDF.js opens the PDF locally.
- Exports metadata, page width/height/rotation, text items with x/y/width/
  height/font name.
- Schema version 1.
- Limits: 50 MB, 300 pages, 100,000 text items, 10 MB JSON.
- Encrypted PDFs rejected.
- Copy/download JSON.

### Evidence

`phase4-report.pdf` → 3 pages, 36 text items on page 1, schema v1. Source
unchanged; no upload/external request.

### Limitations

- PDF.js coordinates, not a semantic layout tree.
- No OCR; scanned pages have no text items.
- No raw object/xref dump (that is PDF Inspector).

---

## 3. PDF Inspector

### Source

`apps/apos-api/app/inspect/pdf_inspector.py`
`apps/apos-api/app/inspect/router.py`
`apps/apos-web/src/core/inspector/inspector-client.ts`
`apps/apos-web/src/features/developer-studio/PdfInspectorTool.tsx`

### API

`POST /api/inspect/pdf` — multipart PDF, 50 MB limit, loopback only.

### Result fields

- Header/PDF version, page count, page sizes/rotations.
- Encryption filter/version/revision/key length/stream method.
- Metadata allowlist (title, author, subject, creator, producer, dates, keywords).
- Xref entry count.
- Font names/subtypes/encoding/embedded state.
- Image dimensions/filter/color space.
- Annotation/form/attachment/outline counts.
- JavaScript presence, detected only.
- Linearized hint.

### Security

- No page text and no raw object contents returned.
- Encrypted files return encryption metadata only.
- JavaScript is never executed.
- Temp directory, streaming upload cap, rate limit, semaphore, 60-second timeout.
- No external request or persistent file.
- Path-traversal filename neutralized.
- Test asserts fixture text is absent from the JSON.

### Evidence

Form fixture: 1 page, 2 form fields, 1 font. Encrypted fixture: AES-256,
V5/R6, 256-bit, `encrypted=true`, no page content. Invalid file → 422.

### Limitations

- Structural summary, not a full object browser.
- Does not extract or display text content.
- Some compressed object streams may not be enumerated individually.
- Encrypted PDFs require unlocking for page/font/image details.

---

## 4. API Playground

### Source

`apps/apos-web/src/core/developer/api-playground.ts`
`apps/apos-web/src/features/developer-studio/ApiPlaygroundTool.tsx`
`apps/apos-api/app/main.py` (`POST /api/dev/echo`)

### Allowlist

GET:

- `/api/health`
- `/api/dev/status`
- `/api/convert/capabilities`
- `/api/security/capabilities`

POST:

- `/api/dev/echo` (64 KB JSON body)

### Security

- No URL text field; endpoint fixed by selector.
- No arbitrary method/header/credential input.
- No file upload.
- Same-origin fetch.
- Echo validates JSON and rejects invalid/oversized bodies.
- Response body capped at 200,000 characters in the UI.
- Development-only label.

### Evidence

- Health GET returned `{"status":"ok"}`.
- Echo POST returned the submitted JSON.
- Invalid JSON rejected in the UI before transmission.
- API test covers valid echo, invalid JSON and 70 KB body rejection.

### Limitations

- Not a general HTTP client or proxy.
- Cannot test multipart conversion/upload endpoints.
- No saved requests, environments or authentication.
