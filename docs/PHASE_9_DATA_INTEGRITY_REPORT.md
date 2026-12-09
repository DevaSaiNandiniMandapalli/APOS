# APOS Phase 9 — Data Integrity and Reliability Report

**Date:** 22–23 November 2026  
**Result:** No source-file modification, output corruption or stale-job exposure was observed. Temporary files are single-use/expiring and now have an orphan cleanup path.

---

## 1. Source-file integrity

SHA-256 hashes were recorded before and after processing in the phase suites and
in the Phase 9 stress audit.

| Suite | Source fixtures checked | Result |
| --- | ---: | --- |
| Phase 3 PDF tools | Merge/split/rotate/extract fixtures | Unchanged |
| Phase 4 conversion | 10 PDF/image/Markdown/Office fixtures | Unchanged |
| Phase 5 editor | 6 PDF/image fixtures | Unchanged |
| Phase 6 security | Source PDFs and certificate material | Unchanged |
| Phase 7 image/document | Image, DOCX, XLSX, PPTX, CSV fixtures | Unchanged |
| Phase 8 AI/automation | Summary, batch, workflow, compare, JSON, inspector | Unchanged |
| Phase 9 stress | 28 fixtures, including 20 batch images | Unchanged |

No tool reads a source file in a write mode. Browser-local tools load bytes into
memory; local-service tools copy the upload into an isolated temporary input
directory. The original user file is not opened for writing.

---

## 2. Output validation

Outputs were independently reopened, not accepted merely because a download
started.

| Operation | Validation |
| --- | --- |
| Merge | Reopened PDF; 5 pages |
| Split | ZIP opened; 2 entries; page counts 2 and 1 |
| Rotate | Reopened PDF; rotations 90/0/0 |
| Extract | Reopened PDFs; selected pages and dimensions |
| PDF to Word | DOCX reopened with python-docx; 15 paragraphs, 2 tables, 1 image |
| PDF to Excel | XLSX reopened; 3 sheets; typed cells, currency/percentage formats |
| PDF to PowerPoint | PPTX reopened; 3 slides, 12 text shapes, 1 picture |
| PDF to Images | PNG/JPEG decoded; dimensions checked; ZIP entries valid |
| Images to PDF | PDF reopened; 3 pages; embedded image counts checked |
| Protect | PDF reopened; AES-256 V=5/R=6/AESV3; wrong password rejected |
| Unlock | Encryption removed; text and page count preserved |
| Sign | Signature field present; cryptographic validation intact |
| Repair | Damaged xref repaired; 3 pages reopen |
| Optimize | 3 pages preserve; actual byte count reported |
| Flatten | AcroForm fields removed; visible field text preserved |
| OCR | Searchable PDF reopened; text extracted; 25-page order preserved |
| Word/Excel/PPTX to PDF | Reopened PDF; content, page count and dimensions checked |
| Batch Convert | ZIP contains only successful PDFs; retry does not duplicate successes |
| Workflow | Ordered steps applied; output reopens |
| Compare | 101-page report for 100-page inputs; changed pixels present |
| PDF to JSON | JSON parsed; schema/version and 300 page objects verified |
| PDF Inspector | JSON structure returned; no document text returned |
| API Playground | Bounded JSON response; invalid JSON rejected |

No output was accepted solely because it had a `.pdf`, `.docx`, `.xlsx`,
`.pptx` or `.json` extension.

---

## 3. Temporary-file lifecycle

| Behaviour | Verified |
| --- | --- |
| Inputs written under isolated temp workspaces | Yes |
| Outputs written under isolated temp workspaces | Yes |
| Download token is single-use | Yes; second request returns 404 |
| Tampered token rejected | Yes; 404 |
| Token TTL | 600 seconds |
| Download response has `Cache-Control: no-store` | Yes |
| Download response has `X-Content-Type-Options: nosniff` | Yes |
| Output deleted after successful download | Yes; job store consumes it |
| Expired jobs swept periodically | Yes; cleanup loop every 60 seconds |
| Orphan output directories swept after restart | Yes; Phase 9 fix; older than 1 hour |
| Active jobs preserved by orphan sweep | Yes |
| No new temp-directory growth in stress run | Yes; 28 before, 28 after |

The orphan sweep removed 12 directories older than the cutoff on API restart and
preserved 16 newer directories. It is deliberately conservative to avoid racing
a job that is still being created.

Deletion is normal filesystem deletion. It is not guaranteed forensic erasure.

---

## 4. Batch and workflow reliability

- Batch Convert isolates files: a failed file does not discard successful
  outputs.
- Retry re-runs only failed items; successful outputs remain and are not
  duplicated.
- PDFs already in PDF form are skipped, not re-encoded.
- A cancelled batch returns processing items to `pending` so a later retry is
  not blocked.
- Adding files while a batch is running is disabled.
- ZIP archives contain only successful outputs; the 20-file stress ZIP had
  exactly 20 valid PDFs.
- Workflow Builder executes a fixed ordered list. No arbitrary command, URL or
  script execution is possible.

---

## 5. Filenames, duplicate names and MIME types

- Output basenames are sanitized; path separators, control characters and
  Windows reserved names are handled.
- Duplicate source filenames produce unique output names in multi-file results.
- Download MIME type is set from the operation output type.
- Filename traversal attempts are sanitized; tested with `../../CON.pdf`.
- Archive entries use safe relative names.
- No internal filesystem path is exposed in API responses or download URLs.

---

## 6. Repeated operations and nondeterminism

The Phase 9 stress suite was executed twice during remediation. Both runs
completed the same scenarios after correcting a test selector; no document
corruption or nondeterministic output failure was observed. Outputs were
validated independently on the final run.

This is not a long-duration soak test. Repeated-use memory behaviour over hours,
concurrent mixed-format batches larger than the measured six API jobs, and
production-scale resource limits remain unverified.

---

## 7. Failures and their classification

During the regression pass, two tests failed because the new accessibility
group label duplicated a field label and made the test locator ambiguous. This
was a test/accessibility integration defect, not document corruption. It was
fixed by applying the group role only to multi-control fields; Phase 4 returned
to 175/175 and Phase 7 to 139/139.

No confirmed data-loss, silent-overwrite, corrupted-output or stale-result bug
remains open.

---

## 8. Conclusion

The audited APOS operations preserve source files, produce reopenable outputs,
handle failures without discarding successful results, and clean up their
temporary workspaces. The orphan-directory leak was the only confirmed
lifecycle defect and was fixed with a regression test. Deletion semantics are
documented honestly and are not described as forensic erasure.
