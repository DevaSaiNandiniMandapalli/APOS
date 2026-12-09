# APOS PDF Repair Engine

**Engine:** pypdf 7.1.1 structural reader/writer
**License:** BSD-3-Clause
**Mode:** Local APOS service (`/api/security/repair`)
**UI:** `apps/apos-web/src/features/pdf-repair/RepairPdfTool.tsx`

---

## 1. Actual recovery scope

Repair PDF rebuilds a PDF's cross-reference/object structure when the document
still contains recoverable objects. It does not fabricate pages, blank content
or fake metadata.

Supported recovery path:

- Damaged or incorrect `startxref` pointer.
- Missing/invalid cross-reference table that pypdf can reconstruct by scanning
  objects.
- Recoverable object references and page tree.
- Rewriting the recovered document into a new, clean PDF structure.

Not supported:

- Reconstructing deleted page content.
- Repairing corrupted embedded images or font programs that no longer exist.
- Password recovery.
- Rebuilding a document whose page objects are unrecoverable.

---

## 2. Source map

```text
apps/apos-api/app/security/pdf_ops.py   _structure_warnings(), repair_pdf()
apps/apos-api/app/security/router.py    POST /api/security/repair
apps/apos-web/src/features/pdf-repair/RepairPdfTool.tsx
scripts/verification/create-phase6-fixtures.mjs
```

Detection includes:

- Missing `%%EOF` near the end of the file.
- Absence of any `startxref`.
- `startxref` offset outside the file.
- Missing `/Root` catalog marker in the raw bytes.

The reader uses `strict=False` and pypdf's recovery path. The output is written
with `PdfWriter(clone_from=reader)`.

---

## 3. Output validation

After writing:

1. Reopen the output with pypdf.
2. Require a non-zero page count.
3. Require the output page count to equal the recovered source page count.
4. Delete the output and return `output-invalid` if validation fails.

The response includes `pagesBefore`, `pagesAfter`, `structureRebuilt`,
`errorsDetected` codes and a warning that repair is structural, not content
reconstruction.

---

## 4. Test fixture and result

`phase6-damaged-xref.pdf` is a valid 3-page report whose final `startxref`
pointer was replaced with `999999`.

Observed API result:

- `pagesBefore: 3`
- `pagesAfter: 3`
- `errorsDetected: ["invalid-startxref", "rebuild-scope"]`
- Output reopened by pypdf: 3 pages
- Output size: 11,241 bytes
- Source file unchanged

The unrecoverable fixture (`%PDF-1.7` plus an invalid object graph) is rejected
with a 422 error rather than producing a PDF of empty pages.

Performance (`phase6-performance.json`): 64 ms end-to-end for the damaged
8,983-byte fixture.

---

## 5. Errors

| Condition | Code |
| --- | --- |
| Not a valid PDF signature | `invalid-file-signature` |
| Parser cannot recover | `unrecoverable-pdf` or `invalid-pdf` |
| Writer fails | `repair-failed` |
| Page count changes / no pages | `output-invalid` |

Error responses do not contain document text or passwords.

---

## 6. Limitations

- Repair is best-effort.
- A valid PDF can be rewritten even when no damage is detected; the UI does not
  claim it "fixed" anything.
- pypdf recovery differs from qpdf/pdfcpu recovery paths; neither qpdf nor
  pdfcpu CLI is available in this deployment.
- If pypdf cannot parse the file, APOS refuses it instead of attempting unsafe
  data carving.
