# APOS — Advanced Professional Office Suite

A privacy-first document workspace. APOS has a 15-studio / 56-tool product
directory, a verified local development environment, a native browser-local PDF
engine, and a working PDF Conversion Studio.

> **P2/P3 status:** fifty-two tools are **Available**, one is **Conditional**
> and four are **Planned**. Office to PDF remains Conditional because LibreOffice
> is not installed. Planned tools are Translate Document, AI Assistant,
> Generative Summary and AI Document Agent. P1.1 added page operations; P1.2
> Compress PDF; P1.3 PDF Forms; P1.4 Secure Redact PDF; P1.5 Document Passport.
> P2 prepared a dormant AI provider contract but did not integrate AI. P3
> completed feature-gap audits and roadmaps. P3.2A added the browser-local PDF
> to Markdown converter; P3.3 added browser-local PDF to HTML with browser verification and documented limits.
> Public deployment to `apos.nxtgensec.org` is not approved or performed because
> the domain currently serves a different live APOS deployment. Local production
> URL: `http://127.0.0.1:8080`. See `docs/PHASE_10_COMPLETION_REPORT.md`. The
> acquired projects are independent upstream repositories, not APOS modules, and
> are not embedded in these tools.

> **Deployment decision (24 November 2026): Option C — both deployments stay
> independent.** The live Next.js site remains unchanged at
> `https://apos.nxtgensec.org`; this repository remains local unless a future
> Option A/B is explicitly approved. No DNS, Cloudflare, TLS, public deployment
> or code copy was performed. See `docs/APOS_OPTION_C_DECISION_REPORT.md`,
> `docs/APOS_DUAL_DEPLOYMENT_OPERATIONS.md` and
> `docs/APOS_OWNERSHIP_AND_LICENSE_REVIEW.md`.
>
> **P0 readiness (24 November 2026):** ownership/licensing, Git, AI architecture
> and P1 technical designs are documented but no license was assigned, no Git
> repository was created and no AI provider was integrated. See
> `docs/APOS_P0_READINESS_REPORT.md`.
>
> **P2.0 governance (25 November 2026):** all eight owner decisions (D1–D8)
> remain pending. See `docs/APOS_P2_0_OWNER_DECISION_DASHBOARD.md` and
> `docs/APOS_P2_0_GOVERNANCE_READINESS_REPORT.md`.

## Quick start

```powershell
npm install
npm run dev:all
```

Open http://127.0.0.1:5173. Stop with `npm run stop:all`; inspect with
`npm run status`.

On Windows, if the terminal cannot stay open:

```powershell
npm run dev:all:background
npm run dev:all:background:status
npm run stop:all
```

## What is running

| App | URL |
| --- | --- |
| APOS workspace | http://127.0.0.1:5173 |
| APOS API | http://127.0.0.1:8000/api/docs |
| S-PDF | http://127.0.0.1:5174 |
| Parchment | http://127.0.0.1:5175 |
| PDF Master | http://127.0.0.1:5176 |
| PDF Toolkit | http://127.0.0.1:5177 |
| OffPDF UI (native tools blocked) | http://127.0.0.1:1420 |

S-PDF also starts an Express API on 4000 and an AGPL-tainted converter on 8001
(research only).

## Product structure

- 15 studios: PDF Essentials, PDF Conversion, PDF Editor, PDF Organizer &
  Layout, PDF Security & Signature, PDF Repair & Optimization, Image, OCR &
  Scanning, Document, Spreadsheet, Presentation, AI, Automation, Utility,
  Developer.
- 57 tools: 52 available, 1 conditional and 4 planned. No fake buttons: planned
  tools are specifications; available tools perform real operations and pass
  tests. P1.1 added Delete, Duplicate and Add Blank page tools; P1.2 added
  Compress PDF; P1.3 added Fill, Create and Edit PDF Forms; P1.4 added Secure
  Redact PDF; P1.5 added Document Passport; P3.2A added PDF to Markdown; P3.3 added PDF to HTML.
  P3.4 added browser-local HTML to PDF with a strict sanitizer.
  P2/P3 added architecture and roadmap documentation for AI and advanced
  editor/conversion work.
- White/black/red identity, light/dark/system themes, responsive from 360 px to
  1920 px.
- Development dashboard behind a dev-mode gate.

## Acquired projects

| Project | Path | Commit | Licence | Local state |
| --- | --- | --- | --- | --- |
| OffPDF | `acquisitions/offpdf` | `51cb4c4` | MIT | UI runs; Tauri blocked (no Rust) |
| S-PDF | `acquisitions/s-pdf` | `30624b5` | MIT | Web/API/converter run; 11 ops verified |
| PDF Master | `acquisitions/pdf-master` | `2f30324` | MIT | 20 ops verified; PyMuPDF AGPL |
| Parchment | `acquisitions/parchment` | `ef3f023` | MIT | 4 browser ops verified; CDN/analytics |
| PDF Toolkit | `acquisitions/pdf-toolkit` | `b21aee4` | MIT | 6/6 ops verified; permissive Go deps |

## Phase 3 native tools

```text
http://127.0.0.1:5173/tools/merge-pdf
http://127.0.0.1:5173/tools/split-pdf
http://127.0.0.1:5173/tools/rotate-pdf
http://127.0.0.1:5173/tools/extract-pages
http://127.0.0.1:5173/tools/page-counter
http://127.0.0.1:5173/tools/pdf-metadata
```

All six run browser-locally with pdf-lib/PDF.js in Web Workers. No document is
uploaded and no server fallback is configured. Password-protected PDFs are
rejected with a clear error in this phase.

## Phase 4 conversion tools

```text
http://127.0.0.1:5173/tools/pdf-to-word
http://127.0.0.1:5173/tools/pdf-to-excel
http://127.0.0.1:5173/tools/pdf-to-powerpoint
http://127.0.0.1:5173/tools/pdf-to-images
http://127.0.0.1:5173/tools/images-to-pdf
http://127.0.0.1:5173/tools/office-to-pdf
http://127.0.0.1:5173/tools/markdown-to-pdf
```

- PDF to Word/Excel/PowerPoint use the **local APOS service** on this computer and
  produce editable DOCX/XLSX/PPTX. The UI discloses the loopback upload.
- PDF to Word uses density-aware styling: it estimates the rendered height of
  each source page from the PDF geometry and tightens type, spacing and margins
  (normal → compact → tight → ultra) so dense single-page documents such as
  resumes stay on one page. The chosen level is reported as `styleLevel` in the
  conversion summary. Word remains a flow format, so pagination is fitted, not
  guaranteed pixel-exact.
- PDF to PowerPoint places each page's text as editable, positioned text boxes
  (including 90°/270° rotated columns such as vertical dates, with original
  per-run colors), extracted images in their detected regions, and detected
  tables as real editable PowerPoint tables. Single-row or single-column line
  patterns (card frames, cut lines) are treated as decoration, not tables, so
  their text is never swallowed into one cell. Fonts without a ToUnicode map
  produce `(cid:xx)` output and trigger an honest `font-unicode-missing`
  warning; OCR is required to recover such text.
- Word/Excel/PowerPoint to PDF use the APOS content renderers on large real
  documents. Documented behavior: special symbols the built-in PDF font cannot
  draw (arrows, checkboxes, box-drawing) are approximated as ASCII and
  disclosed with a `symbols-approximated` warning; PPTX text that exceeds its
  box is shrunk PowerPoint-style and may overflow rather than being dropped;
  workbooks over ~1.5 MB stream in read-only mode with a 10,000-cell per-sheet
  and 60,000-cell per-workbook render budget, and every shortened sheet is
  listed in `sheet-truncated`/`workbook-truncated` warnings. A PDF with no
  tables is refused by PDF to Excel (`no-tables`) instead of fabricating a
  spreadsheet.
- PDF to Images, Images to PDF and Markdown to PDF are **browser-local**.
- Office to PDF is **Conditional**: LibreOffice is not installed and the adapter
  is disabled. No fake conversion is provided.

Phase 4 reports start at `docs/PHASE_4_COMPLETION_REPORT.md`.

## P3.4 HTML to PDF

```text
http://127.0.0.1:5173/tools/html-to-pdf
```

Browser-local HTML to PDF with a strict sanitizer. HTML is parsed with
DOMParser, reduced to a whitelisted element set, and rendered with pdfmake and
bundled fonts. Scripts, CSS, forms, iframes and embedded objects are removed
and never executed; every attribute except safe http/https/mailto hrefs is
dropped; images become alt text and no external resource is fetched. The live
preview uses the same sanitized DOM as the PDF output. Limits: 400,000
characters, 2 MB per file and 50,000 elements. Unit tests: 11 in
`html-document.test.ts` (vitest, happy-dom environment).

## P3.2A PDF to Markdown

```text
http://127.0.0.1:5173/tools/pdf-to-markdown
```

Browser-local PDF.js conversion of selectable text into structured Markdown:
paragraphs, H1-H3 headings, ordered/unordered lists, simple tables, safe
external links, image references and page markers. Scanned PDFs require OCR;
image binaries, internal links and complex layouts are not included. See
`docs/APOS_P3_2A_IMPLEMENTATION_REPORT.md` and
`docs/APOS_P3_2A_LIMITATIONS.md`.

## Phase 5 editor and organizer tools

```text
http://127.0.0.1:5173/tools/edit-pdf-text
http://127.0.0.1:5173/tools/watermark-pdf
http://127.0.0.1:5173/tools/page-numbers
http://127.0.0.1:5173/tools/reorder-pages
http://127.0.0.1:5173/tools/nup-layout
http://127.0.0.1:5173/tools/crop-pdf
http://127.0.0.1:5173/tools/fill-pdf-form
http://127.0.0.1:5173/tools/create-pdf-form
http://127.0.0.1:5173/tools/edit-pdf-form
```

All six original tools run **browser-locally** with pdf-lib/PDF.js in the
existing Web Worker. Edit PDF Text is overlay-based: APOS adds non-destructive
text overlays but does not replace original embedded text. Crop PDF changes the
CropBox and preserves the MediaBox/content. N-up embeds vector pages, not
screenshots. The P1.3 form tools operate on real AcroForm text, checkbox, radio
and dropdown fields; XFA is detected and rejected, unsupported fields are
preserved, and fields remain editable unless the user explicitly flattens them
with Flatten PDF.

Phase 5 reports start at `docs/PHASE_5_COMPLETION_REPORT.md`.

## Phase 6 security, repair, optimization and OCR tools

```text
http://127.0.0.1:5173/tools/protect-pdf
http://127.0.0.1:5173/tools/unlock-pdf
http://127.0.0.1:5173/tools/sign-pdf
http://127.0.0.1:5173/tools/document-doctor
http://127.0.0.1:5173/tools/repair-pdf
http://127.0.0.1:5173/tools/optimize-pdf
http://127.0.0.1:5173/tools/flatten-pdf
http://127.0.0.1:5173/tools/ocr-pdf
http://127.0.0.1:5173/tools/redact-pdf
http://127.0.0.1:5173/tools/privacy-guardian
```

- Document Doctor is an original APOS feature: it scores a PDF's structural
  and security health (header/EOF/xref damage, object balance, unembedded
  fonts, oversized images, auto-run JavaScript/Launch actions, XFA,
  encryption, metadata leaks) and applies targeted repairs in the browser.
  Encrypted files are diagnosed but refused for repair; unreadable objects
  are reported, never replaced with blank pages. Core:
  `apps/apos-web/src/core/doctor/doctor.ts` with unit tests in
  `doctor.test.ts`.
- Privacy Guardian is an original APOS feature: a hidden-content scanner
  that walks every page's pdf.js operator stream and text layer to reveal
  invisible render-mode-3 text, white-on-white text and off-page text,
  plus the structural privacy surface (metadata, XMP, attachments,
  auto-run scripts, XFA, signatures). It reveals content; it does not
  remove it - pair with Redact PDF. Core:
  `apps/apos-web/src/core/privacy/privacy.ts`.
- More original APOS tools built on the same read-only introspection core:
  - File DNA (`/tools/file-dna`, `src/core/dna/dna.ts`): SHA-256
    fingerprint, page geometry histograms, font/image/annotation/link
    census, exportable JSON.
  - Document Timeline (`/tools/document-timeline`,
    `src/core/timeline/timeline.ts`): dates, producers, byte-level
    revision markers and date anomalies, every event labelled fact or
    inference.
  - Batch Intelligence (`/tools/batch-intelligence`,
    `src/core/batch-intel/batch-intel.ts`): byte-signature classification
    of mixed batches with per-file flags and route advice before any
    conversion runs.
  - Conversion Lab (`/tools/conversion-lab`,
    `src/core/lab/conversion-lab.ts`): runs several verified compression
    presets on one input and compares measured sizes with page-count
    verification per preset.

- Protect uses real AES-256 encryption (AESV3/R6) and verifies the output.
- Unlock is authorized decryption only; it does not crack or guess passwords.
- Sign uses pyHanko PKCS#7 signatures with a user-supplied PKCS#12 certificate.
  Self-signed and expired certificates are reported honestly as untrusted.
- Repair rebuilds PDF structure; it does not fabricate missing pages.
- Optimize is lossless-only and reports actual output growth or reduction.
- Flatten is AcroForm forms-only; non-widget annotations are preserved.
- OCR runs browser-locally with bundled Tesseract.js English data and creates a
  rasterized searchable PDF plus a text export.

Phase 6 reports start at `docs/PHASE_6_COMPLETION_REPORT.md`.

## Phase 7 Image, Document, Spreadsheet and Presentation tools

```text
http://127.0.0.1:5173/tools/image-convert
http://127.0.0.1:5173/tools/image-compress
http://127.0.0.1:5173/tools/image-resize
http://127.0.0.1:5173/tools/word-to-pdf
http://127.0.0.1:5173/tools/extract-text
http://127.0.0.1:5173/tools/excel-to-pdf
http://127.0.0.1:5173/tools/csv-to-pdf
http://127.0.0.1:5173/tools/powerpoint-to-pdf
```

- Image Converter/Compressor/Resize are browser-local Canvas operations with
  batch ZIP, transparency and EXIF orientation handling.
- Word to PDF is an APOS DOCX content renderer using python-docx + ReportLab.
  It is not LibreOffice and does not claim Word-identical pagination.
- Extract Text is browser-local PDF.js text extraction to TXT or Markdown.
- Excel to PDF uses openpyxl + ReportLab. Formulas are never recalculated;
  cached values or formula text are displayed.
- CSV to PDF is browser-local and repeats the header across pages.
- PowerPoint to PDF renders slide order, size, text, pictures and simple tables;
  animations, charts, media and notes are not preserved.

Phase 7 reports start at `docs/PHASE_7_COMPLETION_REPORT.md`.

## Phase 8 AI, automation, utility and developer tools

```text
http://127.0.0.1:5173/tools/chat-convert
http://127.0.0.1:5173/tools/summarize-document
http://127.0.0.1:5173/tools/batch-convert
http://127.0.0.1:5173/tools/workflow-builder
http://127.0.0.1:5173/tools/verify-compare
http://127.0.0.1:5173/tools/document-passport
http://127.0.0.1:5173/tools/pdf-to-json
http://127.0.0.1:5173/tools/pdf-inspector
http://127.0.0.1:5173/tools/api-playground
```

- Chat Convert is a chat-style command interface: attach files and type
  commands such as "convert this to PDF", "PDF to Word", "merge these",
  "split every page" or "compress". A rule-based parser running in this
  browser (`src/core/ai-chat/intent.ts`) maps the message onto the same
  verified engines the individual tools use. It is not a generative AI
  model - unsupported commands are refused with an explanation, never
  simulated. Browser-local engines run in the tab; Office and
  PDF-to-Office conversions are sent to the local APOS service (loopback,
  disclosed per run). Parser unit tests: `src/core/ai-chat/intent.test.ts`.
- Summarize Document is a browser-local extractive summarizer. No model or
  external AI provider is used.
- Batch Convert processes mixed image/text/Office queues with per-file status,
  retry and ZIP output.
- Workflow Builder executes a fixed PDF step allowlist locally.
- Verify & Compare produces a visual diff report and per-page PNGs.
- PDF to JSON exports versioned PDF.js structure.
- PDF Inspector uses the local pypdf service and does not return document text.
- API Playground is a restricted allowlisted local API explorer, not a proxy.
- Translate Document remains Planned because no approved provider/model exists.

Phase 8 reports start at `docs/PHASE_8_COMPLETION_REPORT.md`.

## Phase 9 audit and production-readiness reports

Phase 9 was an audit and remediation phase. It did not add tools, start Phase 10
or deploy APOS.

- `docs/PHASE_9_PRE_AUDIT_INVENTORY.md`
- `docs/PHASE_9_TOOL_BY_TOOL_QA_REPORT.md`
- `docs/PHASE_9_SECURITY_AUDIT_REPORT.md`
- `docs/PHASE_9_PRIVACY_AND_NETWORK_AUDIT.md`
- `docs/PHASE_9_DEPENDENCY_AND_LICENSE_AUDIT.md`
- `docs/PHASE_9_PERFORMANCE_AND_STRESS_REPORT.md`
- `docs/PHASE_9_RESPONSIVE_AND_ACCESSIBILITY_REPORT.md`
- `docs/PHASE_9_DATA_INTEGRITY_REPORT.md`
- `docs/PHASE_9_BUG_REMEDIATION_LOG.md`
- `docs/PHASE_9_SKIPPED_TEST_REGISTER.md`
- `docs/PHASE_9_PRODUCTION_READINESS_GAP_ANALYSIS.md`
- `docs/PHASE_9_TEST_REPORT.md`
- `docs/PHASE_9_COMPLETION_REPORT.md`

## Phase 10 — production preparation (public deployment blocked)

Phase 10 added a production Docker/Compose stack, nginx reverse proxy, CSP and
security headers, production environment gating, readiness checks, private temp
volume, deployment/rollback scripts, backup/restore and a local TLS simulation.

```bash
# Local production simulation only
APOS_ALLOW_LOCAL=1 APOS_RELEASE=phase10-local deploy/scripts/deploy.sh
deploy/scripts/status.sh
APOS_BASE_URL=http://127.0.0.1:8080 deploy/scripts/smoke-test.sh
```

Production details: `deploy/README.md` and `docs/PHASE_10_*`.

**Public deployment is not complete.** The existing live Next.js APOS site must
be backed up and explicitly approved for replacement/re-routing. No DNS, TLS,
firewall or hosting change was made. Do not expose the local development or
container services to an untrusted network.

Phase 10 reports:

- `docs/PHASE_10_PRE_DEPLOYMENT_AUDIT.md`
- `docs/PHASE_10_PRODUCTION_ARCHITECTURE.md`
- `docs/PHASE_10_INFRASTRUCTURE_CONFIGURATION.md`
- `docs/PHASE_10_TLS_AND_SECURITY_HEADERS.md`
- `docs/PHASE_10_API_AND_BACKEND_HARDENING.md`
- `docs/PHASE_10_STORAGE_AND_RETENTION_POLICY.md`
- `docs/PHASE_10_BACKUP_AND_RECOVERY.md`
- `docs/PHASE_10_DEPLOYMENT_RUNBOOK.md`
- `docs/PHASE_10_ROLLBACK_RUNBOOK.md`
- `docs/PHASE_10_PRODUCTION_TEST_REPORT.md`
- `docs/PHASE_10_MONITORING_AND_OPERATIONS.md`
- `docs/PHASE_10_COMPLETION_REPORT.md`

Phase 3 reports start at:

- `docs/PHASE_3_IMPLEMENTATION_REPORT.md`
- `docs/APOS_NATIVE_ENGINE_DOCUMENTATION.md`
- `docs/APOS_ENGINE_ADAPTER_REFERENCE.md`
- `docs/APOS_FIRST_SIX_TOOLS_REPORT.md`
- `docs/APOS_PDF_SECURITY_REPORT.md`
- `docs/APOS_PERFORMANCE_REPORT.md`
- `docs/APOS_PHASE_3_TEST_REPORT.md`
- `docs/APOS_RESPONSIVE_VERIFICATION.md`
- `docs/PHASE_3_COMPLETION_REPORT.md`

## Verification

```powershell
npm run test:unit
npm run test:api
npm run test:tools
npm run test:conversion
npm run test:editor
npm run test:security
npm run test:conversion:security
npm run test:editor:security
npm run test:phase6
npm run test:phase7
npm run test:phase7:performance
npm run test:phase8
npm run test:phase8:performance
npm run test:phase9:routes
npm run test:phase9:a11y
npm run test:phase9:network
npm run test:phase9:security
npm run test:phase9:performance
npm run test:phase10:production
npm run test:phase10:performance
npm run verify
npm run verify:browser
npm run test:pdf
```

### Historical Phase 10 verification snapshot (23 November 2026)

The following results are preserved as the historical Phase 10 baseline, not as
the current post-P3.2A count:

- unit 68/68, API 46/46;
- Phase 3 138/138 + 3/3, Phase 4 175/175 + 13/13, Phase 5 152/152 + 24/24;
- Phase 6 121/121, Phase 7 139/139, Phase 8 123/123;
- main verify 304/305 (1 intentional Parchment skip);
- Phase 10 production 27/27, production route 58/58;
- responsive/accessibility 708/708 + 177/177 + 118/118 + 2/2;
- production network 0 external requests; deploy/rollback/backup verified locally.

### Current P3.2A verification snapshot (25 November 2026)

- Unit: **152/152** (includes 18 P3.2A + 4 P3.3 tests).
- API: **75/75**.
- P3.2A Docker E2E: **33/33**.
- P3.3 PDF to HTML E2E: **12/12** on the production preview build; 0 external requests.
- P3.2A independent verification: **PASS**.
- P3.2A owner acceptance audit: **36/36 VERIFIED**.
- P1.1–P1.5 and Phase 3–8 regressions: passed on the current implementation.
- Local Docker web/API: healthy.
- Live APOS: HTTP 200; authoritative backup: PASS.

Public deployment is pending approval; no public URL is claimed.

Manual owner acceptance has **not** been performed. Use
`docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md` and
`docs/APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md`.

## Licensing warning

PyMuPDF is AGPL-3.0/commercial and underpins S-PDF's converter and most of PDF
Master. Those projects are isolated research installations. Do not embed them in
a distributable APOS build without a licence decision. PDF Toolkit (pdfcpu,
Apache-2.0) is the safest first engine candidate.

See `docs/LICENSE_AUDIT.md`, `docs/DEPENDENCY_AUDIT.md`, and
`docs/repository-inventory/`.

## Repository layout

```text
apps/apos-web        APOS React workspace
apps/apos-api        local FastAPI conversion/security/inspection service
acquisitions/        five independent upstream clones
scripts/             launcher, setup doctor, verification suites
docs/                reports, inventories, licences
packages/            reserved for Phase 2 shared code
backups/             local pre-flight backup
```

## Phase 2 — tool intelligence (investigation only)

Phase 2 inspected every upstream implementation and produced the 43-tool source
mapping, engine/licence analyses, architecture proposal and roadmap. At that
time no engine was integrated and all 43 tools were planned; Phases 3 and 4
later implemented and verified the tools listed above.

Start with:

- `docs/PHASE_2_TOOL_INTELLIGENCE_REPORT.md`
- `docs/APOS_43_TOOL_SOURCE_MAPPING.md`
- `docs/PDF_TOOLKIT_ENGINE_ANALYSIS.md`
- `docs/PARCHMENT_BROWSER_ENGINE_ANALYSIS.md`
- `docs/OFFPDF_RUST_ENGINE_ANALYSIS.md`
- `docs/AGPL_DEPENDENCY_IMPACT_REPORT.md`
- `docs/LICENSE_COMPATIBILITY_MATRIX.md`
- `docs/PROCESSING_ENGINE_COMPARISON.md`
- `docs/APOS_NATIVE_ARCHITECTURE_PROPOSAL.md`
- `docs/APOS_INTEGRATION_ROADMAP.md`
- `docs/PHASE_2_COMPLETION_REPORT.md`

## Documentation

Master completion evidence (25 November 2026):

- `docs/APOS_MASTER_CURRENT_STATE_AUDIT.md`
- `docs/APOS_MASTER_FEATURE_COMPLETION_TRACKER.md`
- `docs/APOS_TOOL_BY_TOOL_QA_REPORT.md`
- `docs/APOS_OWNER_ACCEPTANCE_GUIDE.md`
- `docs/APOS_MASTER_SECURITY_AUDIT.md`
- `docs/APOS_MASTER_PERFORMANCE_REPORT.md`
- `docs/APOS_MASTER_TEST_AND_REGRESSION_REPORT.md`
- `docs/APOS_MASTER_GOVERNANCE_COMPLETION_REPORT.md`
- `docs/APOS_PHASE_10_PUBLIC_LAUNCH_READINESS.md`
- `docs/APOS_MASTER_FINAL_EXECUTION_ROADMAP.md`
- `docs/APOS_MASTER_FINAL_COMPLETION_AND_LAUNCH_REPORT.md`
- `docs/APOS_P3_3_TO_P3_9_IMPLEMENTATION_DESIGN_PACKAGE.md`
- `docs/APOS_P3_3_PDF_TO_HTML_IMPLEMENTATION_REPORT.md`
- `docs/APOS_P3_3_TEST_REPORT.md`
- `docs/APOS_P3_3_SECURITY_REVIEW.md`
- `docs/APOS_P3_3_LIMITATIONS.md`
- `docs/APOS_AI_IMPLEMENTATION_READINESS_PACKAGE.md`

Release stabilization (25 November 2026):

- `docs/APOS_RELEASE_STABILIZATION_TOOL_AUDIT.md`
- `docs/APOS_RELEASE_STABILIZATION_SECURITY_REPORT.md`
- `docs/APOS_OWNER_TESTING_ENVIRONMENT_REPORT.md`
- `docs/APOS_RELEASE_REGRESSION_REPORT.md`
- `docs/APOS_OWNER_ACCEPTANCE_PROGRESS_REGISTER.md`
- `docs/APOS_RELEASE_STABILIZATION_FINAL_REPORT.md`
- `docs/APOS_PDF_TO_WORD_DEFECT_CLOSURE_REPORT.md`
- `docs/APOS_PDF_TO_WORD_REGRESSION_REPORT.md`

Historical/source documents:

- `docs/PHASE_1_ACQUISITION_REPORT.md`
- `docs/REPOSITORY_INVENTORY.md`
- `docs/LICENSE_AUDIT.md`
- `docs/DEPENDENCY_AUDIT.md`
- `docs/LOCAL_SETUP_GUIDE.md`
- `docs/DEVELOPMENT_COMMANDS.md`
- `docs/ARCHITECTURE_OVERVIEW.md`
- `docs/RESPONSIVE_TEST_REPORT.md`
- `docs/PDF_FUNCTIONALITY_TEST_REPORT.md`
- `docs/PHASE_1_COMPLETION_REPORT.md`

## Safety

- No application database, accounts or cloud document storage.
- The local API receives temporary uploads only on loopback and returns
  single-use, expiring downloads.
- All development services bind to `127.0.0.1`.
- Parchment's analytics beacon is blocked by the local static server CSP.
- No real user documents were used in testing.
- Do not expose these development services to an untrusted network.
- Temporary deletion is normal filesystem deletion, not forensic erasure.
