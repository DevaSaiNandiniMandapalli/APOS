# Existing APOS Feature Inventory

**Live site:** `https://apos.nxtgensec.org`  
**Inventory date:** 23 November 2026  
**Source of record:** exact live-source candidate at commit `1c42d965f71f2af819c3017af76b75e765c06f17`  
**Public registry:** 43 tools, 15 studios, all 43 marked `available`

> This inventory describes the **existing live Next.js implementation**. It is separate from the new Vite/FastAPI repository. No code was copied or merged.

---

## 1. Summary

| Item | Count |
| --- | ---: |
| Studios | 15 |
| Registered tools | 43 |
| Status `available` | 43 |
| Status `planned` / `in-development` / `unavailable` | 0 |
| Browser-local tools | 38 |
| AI tools (Sarvam 105B) | 3 |
| Browser tools with optional server engine | 2 |
| Public API routes | 1 (`POST /api/ai`) |
| Public FastAPI processing routes | 0 (not deployed) |
| User accounts | 0 |
| Application databases | 0 claimed in source |

The live catalogue is broader than the older local 39-tool snapshot. The exact live source adds:

- `pdf-forms`
- `pdf-to-markdown`
- `verify-compare`
- `document-passport`

---

## 2. Studios

| # | Studio | ID | Tools |
| ---: | --- | --- | ---: |
| 1 | PDF Essentials | `pdf-essentials` | 5 |
| 2 | PDF Conversion | `pdf-conversion` | 6 |
| 3 | PDF Editor | `pdf-editor` | 2 |
| 4 | PDF Organizer & Layout | `pdf-organizer-layout` | 5 |
| 5 | PDF Security & Signature | `pdf-security-signature` | 4 |
| 6 | PDF Repair & Optimization | `pdf-repair-optimization` | 4 |
| 7 | Image Studio | `image-studio` | 1 |
| 8 | OCR & Scanning Studio | `ocr-scanning-studio` | 2 |
| 9 | Document Studio | `document-studio` | 2 |
| 10 | Spreadsheet Studio | `spreadsheet-studio` | 2 |
| 11 | Presentation Studio | `presentation-studio` | 2 |
| 12 | AI Studio | `ai-studio` | 4 |
| 13 | Automation Studio | `automation-studio` | 1 |
| 14 | Utility Studio | `utility-studio` | 2 |
| 15 | Developer Studio | `developer-studio` | 1 |
| | **Total** | | **43** |

---

## 3. Tool inventory

### 3.1 PDF Essentials — 5 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Merge PDF | `/tools/merge-pdf` | Browser | Combine up to 10 PDFs with page counts, thumbnails and drag-to-reorder |
| Split PDF | `/tools/split-pdf` | Browser | Extract pages, split every page, custom ranges or equal groups; ZIP download |
| Rotate PDF | `/tools/rotate-pdf` | Browser | Preview and rotate all, selected or individual pages |
| PDF Watermark | `/tools/pdf-watermark` | Browser | Text or image watermark with live preview, colour and scale |
| PDF Page Numbers | `/tools/pdf-page-numbers` | Browser | Position, colour, format, margins and skip-cover controls |

### 3.2 PDF Conversion — 6 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| PDF to Office | `/tools/pdf-to-office` | Browser + optional server | Rebuild text, detected tables and pictures into Word or Excel; image-only pages need OCR; optional self-hosted layout engine |
| PDF to Images | `/tools/pdf-to-images` | Browser | Render all/selected pages as PNG or JPG at 72–300 DPI, previews and ZIP |
| PDF to Text | `/tools/pdf-to-text` | Browser | Selectable text to UTF-8, page ranges, previews, batch conversion and empty-page reporting |
| PDF to HTML | `/tools/pdf-to-html` | Browser | Reading or approximate-layout HTML with pictures and tables; complete ZIP package |
| PDF to Markdown | `/tools/pdf-to-markdown` | Browser | Clean Markdown with headings, paragraphs and tables; page ranges and optional pictures |
| Images to PDF | `/tools/images-to-pdf` | Browser | JPG/PNG to PDF with reordering, A3–A5/Letter/Legal/custom pages, margins, fitting and compression |

### 3.3 PDF Editor — 2 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Edit PDF | `/tools/edit-pdf` | Browser | Annotate, cover and replace text visually; download a flattened copy |
| Fill PDF form | `/tools/pdf-forms` | Browser | Fill standard AcroForm fields, optionally flatten, download locally |

### 3.4 PDF Organizer & Layout — 5 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Reorder PDF pages | `/tools/organize-pages` | Browser | Arrange every page into a new order |
| Delete PDF pages | `/tools/delete-pdf-pages` | Browser | Remove selected pages |
| Extract PDF pages | `/tools/extract-pdf-pages` | Browser | Create a PDF from selected pages |
| Duplicate PDF pages | `/tools/duplicate-pdf-pages` | Browser | Append copies of selected pages |
| Add blank PDF pages | `/tools/add-blank-pdf-pages` | Browser | Insert blank pages matching neighbouring page size |

### 3.5 PDF Security & Signature — 4 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Sign PDF | `/tools/sign-pdf` | Browser | Type a signature and place it on any page; **visual signature, not a certificate signature** |
| Protect PDF | `/tools/protect-pdf` | Browser | Encrypt with separate opening and owner passwords using AES-256 |
| Redact PDF | `/tools/redact-pdf` | Browser | Draw boxes over sensitive areas and burn them into the page permanently |
| Unlock PDF | `/tools/unlock-pdf` | Browser | Open a locked PDF with the user’s password and save a copy without it |

### 3.6 PDF Repair & Optimization — 4 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Compress PDF | `/tools/compress-pdf` | Browser | Rewrite PDF structure and report measured size change |
| Repair PDF | `/tools/repair-pdf` | Browser | Rebuild damaged structure and recover readable pages |
| Optimize PDF | `/tools/optimize-pdf` | Browser | Rewrite structure with optional clean-ups and a size report |
| Verify & Compare | `/tools/verify-compare` | Browser | Compare original vs result: page count, text similarity and visual difference per page |

### 3.7 Image Studio — 1 tool

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Image converter | `/tools/image-converter` | Browser | Convert and resize common image formats |

### 3.8 OCR & Scanning Studio — 2 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Image OCR | `/tools/ocr-image` | Browser | Extract text from a scanned image in the browser |
| OCR PDF | `/tools/ocr-pdf` | Browser | Recognise scanned PDF pages; download searchable PDF or plain text |

### 3.9 Document Studio — 2 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Document editor | `/tools/document-editor` | Browser + optional server | Rich-text writing, import and formatting; export PDF |
| Document to PDF | `/tools/document-to-pdf` | Browser + optional server | Word/text/Markdown to PDF; optional server engine preserves original layout |

### 3.10 Spreadsheet Studio — 2 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Spreadsheet Editor | `/tools/spreadsheet-editor` | Browser | Build a sheet with formulas; export CSV |
| Spreadsheet to PDF | `/tools/spreadsheet-to-pdf` | Browser | Print Excel or CSV as a paginated PDF |

### 3.11 Presentation Studio — 2 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Presentation Editor | `/tools/presentation-editor` | Browser | Build, present and export a slide deck as PDF |
| Presentation to PDF | `/tools/presentation-to-pdf` | Browser | Text-faithful slide export |

### 3.12 AI Studio — 4 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| AI assistant | `/tools/ai-assistant` | **AI — Sarvam 105B** | Summarize, rewrite, explain or chat over text; 12,000-character input cap |
| Document summary | `/tools/document-summary` | **AI — Sarvam 105B** | Summarize a PDF, Word or text file; file is read locally, extracted text is sent |
| AI document agent | `/tools/ai-document-agent` | **AI — Sarvam 105B** | Turn a PDF/Word file into a new Word document following user instructions |
| Convert anything | `/tools/universal-converter` | Browser | Name the desired format; APOS selects a supported converter for the file |

### 3.13 Automation Studio — 1 tool

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| Workflow builder | `/tools/workflow-builder` | Browser | Design a sequence of PDF steps and run it on the user’s own files in the browser |

### 3.14 Utility Studio — 2 tools

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| File inspector | `/tools/file-inspector` | Browser | Review basic document-file properties |
| Document Passport | `/tools/document-passport` | Browser | Fingerprint a document; reveal metadata, attachments, forms, hidden objects and sharing risks; create a clean PDF copy |

### 3.15 Developer Studio — 1 tool

| Tool | Route | Mode | What it does / notable limits |
| --- | --- | --- | --- |
| PDF metadata | `/tools/pdf-metadata` | Browser | Inspect and edit supported standard PDF document-information fields |

---

## 4. AI functionality — Sarvam 105B

### 4.1 Provider and endpoint

| Item | Value |
| --- | --- |
| Provider | Sarvam AI |
| Model | `sarvam-105b` (default; overridable by `SARVAM_MODEL`) |
| Endpoint | `https://api.sarvam.ai/v1/chat/completions` (default; overridable by `SARVAM_API_URL`) |
| Auth header | `api-subscription-key` |
| Key location | Server-side Cloudflare Worker secret `SARVAM_API_KEY` |
| Browser exposure | Key never sent to the browser |
| Live endpoint | `POST /api/ai` on the same origin |
| Public configuration evidence | `POST {}` returned 400 “Text is required”, not 503 “not configured” |

### 4.2 Tasks

| Task | Purpose | Input cap |
| --- | --- | --- |
| `summarize` | Summarize text in a few clear sentences | 12,000 characters |
| `rewrite` | Rewrite clearly and concisely | 12,000 characters |
| `explain` | Explain in plain language | 12,000 characters |
| `chat` | Answer a question based on provided text | 12,000 characters |
| `document` | Transform a source document into Markdown/Word-oriented output using instructions | 12,000 characters + 2,000-character instructions |

### 4.3 Request controls

| Control | Value |
| --- | --- |
| HTTP method | `POST` only |
| Origin check | Same origin, plus optional `ALLOWED_ORIGINS` |
| Maximum body | 128 KiB |
| Input cap | 12,000 characters |
| Instruction cap | 2,000 characters for document mode |
| Rate limit | 20 requests per IP per 600 seconds (configurable via `AI_RATE_LIMIT` / `AI_RATE_WINDOW_SECONDS`) |
| Rate-limit scope | In-memory, **per Worker isolate** — not a global quota |
| Upstream timeout | 120 seconds |
| Response parsing | OpenAI-style `choices[].message.content`, or `answer` / `output` / `text` |
| Retry behavior | Retries once if the first answer is empty; a shorter document request is attempted if needed |

### 4.4 Data flow and privacy disclosure

The live UI/source discloses that:

- Files are read inside the browser.
- Only the text the user chooses to process — typed text or text extracted from a file — is sent to the configured Sarvam service.
- The API key stays server-side.
- AI tools require no account.

Not independently verified:

- Sarvam’s retention and training policy.
- Whether every AI tool extracts exactly the disclosed text in all file types.
- Actual model answer quality or availability.
- Actual request/response logging at Cloudflare or Sarvam.

---

## 5. API surface

| Route | Methods | Behavior | Status |
| --- | --- | --- | --- |
| `/api/ai` | `POST` | Origin check, body cap, rate limit, Sarvam proxy | **Live** |
| `/api/ai` | `GET`, `OPTIONS` | 405 with `Allow: POST` | **Live** |
| `/api/*` (other) | Any | JSON 404 `{"error":"Not found."}` | **Live** |
| `/api/v1/health` | `GET` | 404 | **Not deployed** |
| `/api/v1/tools` | `GET` | 404 | **Not deployed** |
| `api.nxtgensec.org` | Any | DNS NXDOMAIN | **Not deployed** |

There are **no** public batch, upload, download-token or job-status endpoints on the live domain.

---

## 6. Authentication, accounts and persistence

| Area | Finding |
| --- | --- |
| Login / registration | None observed or claimed |
| User accounts | None |
| Server-side user profile | None claimed |
| Application database | None claimed; no DB dependency in source |
| Uploaded-document persistence | None claimed; browser-local by default |
| AI conversation history | No persistence found in source |
| Preferences | Browser LocalStorage (theme, sidebar) |
| Cookies | No account/session cookie observed |
| Payment / subscription | None observed |

The live product is an anonymous, browser-first tool suite. This is consistent with the repository’s stated database-free design, but runtime storage cannot be fully proven from the public surface.

---

## 7. External dependencies

| Dependency | Purpose | User impact |
| --- | --- | --- |
| Sarvam AI | Generative AI for 3 tools | AI tools fail if key/quota/service unavailable |
| Cloudflare | Edge, TLS, Worker, cache | Site unavailable if Cloudflare/Worker fails |
| Google Fonts | Typography | Font requests go to Google unless cached |
| jsDelivr | Permitted script CDN in CSP | External script origin trust |
| Cloudflare Insights origins | Permitted by CSP | Possible edge analytics/challenge injection |
| Optional FastAPI + LibreOffice/etc. | Optional server engines | **Not deployed**; no public dependency today |

---

## 8. User-facing features beyond tools

- 15-studio catalogue with descriptions and tool counts.
- Searchable/filterable tool directory.
- Individual tool pages with processing-mode disclosures.
- Light/dark theme and collapsible sidebar (LocalStorage).
- Responsive navigation and keyboard-accessible controls (per source/tests).
- Downloadable outputs for browser-local tools.
- ZIP packages for multi-output operations.
- `llms.txt`, `robots.txt`, sitemap, manifest and Open Graph metadata.
- Privacy/FAQ/server-tools pages explaining browser vs AI vs optional server processing.

These are product claims from the live pages/source. This audit did not re-run every interaction.

---

## 9. Limitations and risks

| Limitation | Impact |
| --- | --- |
| Sign PDF is a visual signature, not a cryptographic certificate signature | Not suitable for certificate-based signing workflows |
| AI depends on one external provider and one secret | Three tools stop working if Sarvam/key/quota fails |
| AI rate limit is per isolate, not global | Not a hard abuse ceiling |
| AI answer was not exercised | Model availability/quality unproven in this audit |
| Optional FastAPI backend is not deployed | No public server-side conversion, batch or native layout engine |
| Browser processing limits | Large files/pages are constrained by device memory |
| 43 “available” status is a registry claim | Individual tools were not re-tested against live documents |
| No accounts or persistent workspace | No cross-device history or saved jobs |
| No server-side document storage | Users must keep/download outputs themselves |
| External fonts/CDN and inline scripts in CSP | Larger trust surface than a self-only policy |
| Route IDs are not stable across implementations | Replacement requires redirects; see comparison report |

---

## 10. Features present only in the live implementation

These have no direct equivalent in the new Vite/FastAPI repository:

- Fill PDF form (`pdf-forms`)
- Delete PDF pages (`delete-pdf-pages`)
- Duplicate PDF pages (`duplicate-pdf-pages`)
- Add blank PDF pages (`add-blank-pdf-pages`)
- Redact PDF (`redact-pdf`)
- PDF to HTML (`pdf-to-html`)
- PDF to Markdown (`pdf-to-markdown`)
- Image OCR (`ocr-image`)
- Document editor (`document-editor`)
- Spreadsheet editor (`spreadsheet-editor`)
- Presentation editor (`presentation-editor`)
- AI assistant (`ai-assistant`)
- AI document agent (`ai-document-agent`)
- Convert anything (`universal-converter`)
- Document Passport (`document-passport`)

In addition, the live `Compress PDF` is `available`, while the new repository has it as `planned`. The live `Document summary` is generative Sarvam AI; the new `Summarize Document` is a local extractive summarizer with no external model.

---

## 11. Features present only in the new repository

The new repository adds capabilities the live site does not expose:

- N-up page layout
- Crop PDF
- Flatten PDF
- Image compressor
- Image resize
- Batch conversion engine
- PDF to JSON
- PDF Inspector
- API Playground
- Page counter
- Cryptographic certificate signing and signature verification (server API)
- Separate PDF-to-Word, PDF-to-Excel and PDF-to-PowerPoint tools

Some of these overlap functionally with live tools, but they are not identical implementations.

---

## 12. Evidence

- `backups/existing-live-apos/20261123T073821Z/meta/audit-summary.json`
- `backups/existing-live-apos/20261123T073821Z/public/llms.txt`
- `backups/existing-live-apos/20261123T073821Z/public/tools.html`
- `backups/existing-live-apos/20261123T073821Z/public/studios.html`
- Exact source: `.apos/existing-live-source-remote/src/lib/registry.ts`
- Exact source: `.apos/existing-live-source-remote/worker/index.ts`
- Exact source: `.apos/existing-live-source-remote/src/lib/ai.ts`
- Exact source: `.apos/existing-live-source-remote/public/_headers`

---

## 13. Actions not performed

- No live tool was run against a user document.
- No AI completion was requested.
- No authenticated area was accessed.
- No code was copied from the live repository into the new repository.
- No live feature was changed, removed or redeployed.
