# Automation Studio Implementation Report

**Phase:** 8
**Date:** 22 November 2026
**Tools:** Batch Convert, Workflow Builder
**Status:** Both Available

---

## 1. Tools and routes

| Tool | ID | Route | Mode |
| --- | --- | --- | --- |
| Batch Convert | `batch-convert` | `/tools/batch-convert` | Browser + local service |
| Workflow Builder | `workflow-builder` | `/tools/workflow-builder` | Browser-local |

---

## 2. Batch Convert

### Source map

```text
apps/apos-web/src/core/automation/batch-convert.ts
apps/apos-web/src/core/conversion/text-to-pdf.ts
apps/apos-web/src/features/automation-studio/BatchConvertTool.tsx
apps/apos-web/src/features/automation-studio/AutomationStudioWorkspace.tsx
```

### Supported inputs and outputs

| Input | Output |
| --- | --- |
| PNG/JPEG/WebP/GIF/BMP | One PDF per image |
| TXT | One PDF per file |
| Markdown | One PDF per file |
| DOCX/XLSX/PPTX | One PDF per file via local service |
| PDF | Skipped: already PDF; reason shown |
| Unsupported | Skipped: reason shown |

### Execution model

- Bounded queue: 20 files / 200 MB.
- Per-file classification by extension and binary signature.
- Sequential processing with per-file status.
- Failures isolated: successful outputs remain.
- Retry failed files without redoing successes.
- Duplicate output names made unique.
- Multiple outputs offered individually and as a ZIP.
- Source files are never modified.

### Security

- No shell, eval, dynamic code or arbitrary URL.
- Image/text/Markdown conversions are browser-local.
- DOCX/XLSX/PPTX use only `/api/convert/*` local-service endpoints with
  existing upload/timeout/token/cleanup controls.
- No external conversion service.
- Hybrid UI disclosure states which files leave the browser.

### Evidence

- 3-file mixed batch produced 3 PDFs.
- Corrupt DOCX failed; PDF was skipped; successes survived.
- Retry kept the 3 successes and retried the failure.
- ZIP contained exactly the 3 successful PDFs.
- Source SHA-256 unchanged; no external request; no console errors.

### Limitations

- Sequential, not parallel.
- One operation: convert each file to PDF.
- PDFs are skipped rather than copied or processed.
- Per-file format-specific options are not exposed.
- No persistent workflow history.

---

## 3. Workflow Builder

### Source map

```text
apps/apos-web/src/core/automation/workflow.ts
apps/apos-web/src/features/automation-studio/WorkflowBuilderTool.tsx
apps/apos-web/src/core/pdf/pdf-editor-processor.ts (reused)
apps/apos-web/src/core/pdf/pdf-processor.ts (reused)
```

### Step allowlist

1. Rotate all pages 90/180/270.
2. Text watermark with configurable text and opacity.
3. Page numbers with position/start number.
4. Crop margins (top/bottom/left/right).

### Execution

- Validates PDF input and step count.
- Executes steps in the displayed order using existing pdf-lib processors.
- Each step output is reopened and page-count checked.
- A failed step stops later steps and reports which step failed.
- Output is a new PDF; source unchanged.
- Maximum 100 MB and 8 steps.

### Security

- Fixed step allowlist; no arbitrary scripts, shell commands, network calls or
  filesystem access.
- Step configuration is validated before/while executing.
- No document text is evaluated as instructions.
- UI clearly states the restrictions.

### Evidence

- Rotate + watermark + page numbers + crop produced 2 pages.
- Page rotation 90°, crop box narrower than media box.
- Page number `1 / 2` and watermark text present.
- Source unchanged.
- No upload/external request/console error.

### Limitations

- PDF only.
- No merge, split, compress, OCR or external actions in a workflow.
- No conditional branches, loops or saved workflow definitions.
- No persistent history.
- A failed step produces no downloadable partial pipeline result.

---

## 4. Tests

| Check | Result |
| --- | --- |
| Mixed batch successes | Pass |
| Per-file failure isolation | Pass |
| PDF skip | Pass |
| Retry failed | Pass (successes preserved) |
| ZIP contents | Pass (3 PDFs) |
| Source unchanged | Pass |
| No external requests | Pass |
| Workflow step order | Pass |
| Rotation/watermark/page number/crop | Pass |
| Workflow output reopen | Pass |
| Workflow cancellation between steps | Code path supported; not timing-tested |
| Responsive/themes | Pass |
