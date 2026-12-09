# APOS PDF Optimization Engine

**Engine:** pypdf 7.1.1
**License:** BSD-3-Clause
**Mode:** Local APOS service (`/api/security/optimize`)
**UI:** `apps/apos-web/src/features/pdf-repair/OptimizePdfTool.tsx`

---

## 1. Implemented profiles

| Profile | Implementation | Lossy? |
| --- | --- | --- |
| `lossless` | Content-stream compression + structural rewrite | No |
| `compact` | Lossless plus duplicate/unreferenced object cleanup | No |

Only these profiles are exposed. "Balanced" and "Smaller file" profiles that
would require image downsampling/JPEG recompression are **not enabled** and are
rejected with `invalid-options`.

The tool previously described itself as linearizing PDFs. The current registry
description and UI do not claim linearization; pypdf's writer does not
linearize in this implementation.

---

## 2. Source map

```text
apps/apos-api/app/security/pdf_ops.py   optimize_pdf()
apps/apos-api/app/security/router.py    POST /api/security/optimize
apps/apos-web/src/features/pdf-repair/OptimizePdfTool.tsx
apps/apos-web/src/lib/tools.ts          optimize-pdf description
```

Core steps:

```python
writer = PdfWriter(clone_from=reader)
for page in writer.pages:
    page.compress_content_streams()
if profile == "compact":
    writer.compress_identical_objects(
        remove_duplicates=True,
        remove_unreferenced=True,
    )
```

---

## 3. Validation and measurement

Before processing:

- Read the source and record `originalBytes`.
- Record page count and each page's `MediaBox` width/height.
- Count unique embedded image XObjects and content streams without a `/Filter`
  (reported as `imagesDetected` and `uncompressedContentStreams`).

After processing:

1. Reopen the output.
2. Require the same page count.
3. Require every page width/height to match the source.
4. Reject and delete the output if either check fails.

Measurement:

- `outputBytes` = actual filesystem size of the generated PDF.
- `bytesSaved` = `originalBytes - outputBytes` (can be negative).
- `percentReduction` = `bytesSaved / originalBytes * 100` (rounded to 2 dp).
- `outputLarger` is true when the output grew.

The UI displays original size, output size, bytes saved and percentage. When the
output is larger it explicitly says so instead of claiming compression.

---

## 4. Real results

For `phase4-report.pdf` (8,981 bytes, 3 pages):

| Profile | Output | Bytes saved | Reduction |
| --- | ---: | ---: | ---: |
| Lossless | 11,353 bytes | -2,372 | -26.41% |
| Compact | 11,291 bytes | -2,310 | -25.72% |

Both outputs are larger. The UI reported `outputLarger: true` and a warning
`no-size-reduction`. This is the expected honest behavior for a small,
already-compact fixture; it is not presented as a successful compression.

Performance (`phase6-performance.json`): 61 ms end-to-end for compact
optimization of the 3-page fixture.

---

## 5. Limits

- 50 MB upload limit.
- 300 pages per request.
- 120-second local service timeout.
- Output is a new file; source is untouched.
- No image downsampling, JPEG recompression, color conversion, font subsetting
  or linearization is implemented in Phase 6.
- Object deduplication may not be beneficial for already-optimized PDFs.
