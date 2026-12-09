# APOS Phase 8 Tool Inventory

**Date:** 22 November 2026
**Exact remaining Planned tools:** 9 (including one outside Phase 8 scope).

---

## 1. Summary

| Tool | ID | Studio | Route | Mode | Decision |
| --- | --- | --- | --- | --- | --- |
| Compress PDF | `compress-pdf` | PDF Essentials | `/tools/compress-pdf` | — | Out of Phase 8 scope; remains Planned |
| Summarize Document | `summarize-document` | AI | `/tools/summarize-document` | Browser | Implement |
| Translate Document | `translate-document` | AI | `/tools/translate-document` | Provider-dependent | Blocked; remains Planned |
| Batch Convert | `batch-convert` | Automation | `/tools/batch-convert` | Browser + local service | Implement |
| Workflow Builder | `workflow-builder` | Automation | `/tools/workflow-builder` | Browser | Implement |
| Verify & Compare | `verify-compare` | Utility | `/tools/verify-compare` | Browser | Implement |
| PDF to JSON | `pdf-to-json` | Developer | `/tools/pdf-to-json` | Browser | Implement |
| PDF Inspector | `pdf-inspector` | Developer | `/tools/pdf-inspector` | Local service | Implement |
| API Playground | `api-playground` | Developer | `/tools/api-playground` | Local service (GET/POST allowlist) | Implement restricted |

---

## 2. AI Studio

### 2.1 Summarize Document — `summarize-document`

- **Input:** PDF, DOCX, TXT; 2 MB text / 500,000 characters, 300 PDF pages.
- **Output:** TXT or Markdown extractive summary.
- **Engine:** PDF.js text extraction; `fflate` + `DOMParser` for DOCX; APOS
  sentence scorer.
- **Mode:** Browser-local.
- **Behavior:** Selects the highest-scoring source sentences, preserves original
  order and page/paragraph references, labels output as extractive.
- **No external service. No model. No document upload.**
- **Limitations:** Extractive only; no abstractive rewriting; may miss
  cross-sentence context; CJK sentence splitting is limited; encrypted PDFs
  rejected; image-only PDFs require OCR.
- **Tests:** PDF/DOCX/TXT summary validity, source sentences retained, empty and
  oversized input, encrypted PDF rejection, no external requests, themes,
  responsive.

### 2.2 Translate Document — `translate-document`

- **Input:** PDF, DOCX, TXT.
- **Output:** PDF, DOCX, TXT per registry.
- **Decision:** **Blocked / remains Planned.**
- **Reason:** No local translation model is bundled; no approved external
  provider, credentials, consent flow or rate-limit contract exists. A
  dictionary-only or hard-coded mapping would be misleading and would not meet
  the requested quality or privacy standard.
- **What would be required:** An approved provider abstraction with server-side
  credentials, explicit consent, per-request disclosure, data-retention review,
  timeout/rate-limit handling, and real translation tests against a configured
  provider.

---

## 3. Automation Studio

### 3.1 Batch Convert — `batch-convert`

- **Input:** mixed queue of PDF, PNG/JPEG/WebP/GIF/BMP, DOCX, XLSX, PPTX, TXT,
  Markdown.
- **Output:** one PDF per successful file, plus a ZIP of all PDFs.
- **Engine:** browser image-to-PDF and text/Markdown-to-PDF; existing local
  DOCX/XLSX/PPTX renderers.
- **Mode:** Mixed browser-local + local APOS service, disclosed per file.
- **Behavior:** bounded queue, per-file status, retry failed file, skip
  unsupported, global progress, duplicate-safe names, ZIP.
- **Limits:** 20 files / 200 MB total; per-format limits from existing engines.
- **Security:** no arbitrary command/script; local-service files use existing
  `/api/convert` controls; no external network.
- **Tests:** mixed batch, per-file failure isolation, retry, unsupported skip,
  ZIP, source unchanged, no external requests.

### 3.2 Workflow Builder — `workflow-builder`

- **Input:** one PDF.
- **Output:** one processed PDF.
- **Steps (fixed allowlist):**
  - Rotate all pages 90/180/270.
  - Text watermark.
  - Page numbers.
  - Crop margins.
- **Engine:** existing pdf-lib editor processors.
- **Mode:** Browser-local.
- **Behavior:** add/remove/reorder steps, validate each, execute sequentially,
  per-step status, output validation by reopening.
- **Security:** no eval, scripts, shell, arbitrary URLs or filesystem access.
- **Limits:** 100 MB / 500 pages, 10 steps, 200 overlays equivalent.
- **Tests:** step order, each step type, invalid config, failure isolation,
  cancellation between steps, output reopen, source unchanged, no external
  requests.

---

## 4. Utility Studio

### 4.1 Verify & Compare — `verify-compare`

- **Input:** two PDFs.
- **Output:** comparison PDF report + ZIP of per-page diff PNGs.
- **Engine:** PDF.js rendering, Canvas pixel diff, pdf-lib report, fflate ZIP.
- **Mode:** Browser-local.
- **Behavior:** page count comparison; per-page changed percentage; red diff
  overlay; identical/changed page report.
- **Limits:** 50 MB each, 100 pages each, bounded render resolution/pixels.
- **Limitations:** visual comparison only; text semantic changes not classified;
  page-size differences handled by common canvas dimensions; encrypted PDFs
  rejected.
- **Tests:** identical PDFs, changed page, page count mismatch, output reopen,
  source unchanged, encrypted rejection, no external requests.

---

## 5. Developer Studio

### 5.1 PDF to JSON — `pdf-to-json`

- **Input:** PDF up to 50 MB / 300 pages.
- **Output:** versioned JSON.
- **Engine:** PDF.js metadata and text-content items.
- **Mode:** Browser-local.
- **Schema:** `schemaVersion`, metadata, page count, per-page width/height/
  rotation, text items (`str`, x/y, width/height, font), page text summary.
- **Limits:** 100,000 text items, 10 MB JSON cap.
- **Tests:** valid PDF, malformed/encrypted rejection, JSON schema, UTF-8 text,
  copy/download, no external requests.

### 5.2 PDF Inspector — `pdf-inspector`

- **Input:** PDF up to 50 MB / 300 pages.
- **Output:** structural JSON.
- **Engine:** pypdf 7.1.1 in the local APOS service.
- **Mode:** Local service.
- **Fields:** PDF header/version, pages, encryption, metadata, object counts and
  types, streams, fonts, images, attachments, form fields, outlines, JavaScript
  presence (detected, never executed).
- **Security:** no document text returned; temp workspace; no object content
  dump; signature validation; single request; no persistent storage.
- **Tests:** valid PDF, encrypted PDF, malformed rejection, no text leakage,
  cleanup, no external requests.

### 5.3 API Playground — `api-playground`

- **Input:** selected allowlisted endpoint; optional JSON body for echo.
- **Output:** response status, duration, headers (safe subset), formatted JSON.
- **Mode:** Local service/browser fetch to same origin.
- **Allowed GET:** `/api/health`, `/api/dev/status`, `/api/convert/capabilities`,
  `/api/security/capabilities`.
- **Allowed POST:** `/api/dev/echo` with JSON only.
- **Security:** no arbitrary URL/method/headers/file upload/credentials; body
  size limit; no external host; development-only label.
- **Tests:** GET endpoints, JSON echo, invalid JSON, oversized body, blocked
  external URL (UI cannot select one), no secrets, responsive/themes.

---

## 6. Out-of-scope tool

**Compress PDF — `compress-pdf`** belongs to PDF Essentials, not the four Phase 8
studios. It remains Planned. Implementing it would exceed the authorized scope.
