# APOS Conversion Test Report

**Phase:** 4
**Date:** 22 November 2026
**Principle:** a successful API response or button click is not proof. Every
generated file is reopened and structurally inspected.

---

## 1. Results summary

| Suite | Command | Result |
| --- | --- | --- |
| Frontend unit tests | `npm run test:unit` | **36/36 passed** |
| Local service tests | `npm run test:api` | **18/18 passed** |
| Phase 4 browser/E2E | `npm run test:conversion` | **175/175 passed** |
| Phase 4 security | `npm run test:conversion:security` | **13/13 passed** |
| Phase 3 E2E | `npm run test:tools` | **138/138 passed** |
| Phase 3 security | `npm run test:security` | **3/3 passed** |
| TypeScript | `npm run typecheck` | Pass |
| Production build | `npm run build` | Pass |
| Existing APOS browser suite | `npm run verify:browser` | **84/84 APOS + 7/7 Parchment** |
| Repository verifier | `npm run verify` | **139/140 passed, 0 failed, 1 N/A** |

Raw evidence:

- `docs/verification/phase4-tools-results.json`
- `docs/verification/phase4-security-results.json`
- `docs/verification/phase3-tools-results.json`
- `docs/verification/phase3-security-results.json`
- `docs/verification/responsive-results.json`
- `docs/verification/parchment-browser-results.json`
- `.apos/output/phase4/`

---

## 2. Test corpus

Generated or stored under `.apos/fixtures/`:

| Fixture | Purpose |
| --- | --- |
| `phase4-report.pdf` | 3 pages, heading, paragraph, image, 2 tables, 2 columns, landscape page |
| `phase4-table.pdf` | 2 ruled tables, numeric/currency/percent/identifier cells |
| `phase4-unicode.pdf` | Accented Latin, Greek, Cyrillic, currency, punctuation |
| `phase4-scanned.pdf` | Image-only page for OCR limitation |
| `phase4-mixed.pdf` | 400×600, 700×400, 300×500 page sizes |
| `phase4-malformed.pdf` | Invalid PDF body with a PDF header |
| `phase4-markdown.md` | Headings, list, table, code, quote, rule |
| `sample.png` / `.jpg` / `.webp` | Image-to-PDF formats |
| `phase4-office.docx` | Conditional Office adapter input |
| `sample-3page.pdf`, `sample-2page.pdf`, `sample-protected.pdf` | Existing Phase 3 fixtures |

`scripts/verification/create-phase4-fixtures.mjs` regenerates the PDF corpus;
`phase4-tools-check.mjs` creates the Markdown/image/Office samples if missing.

---

## 3. Unit tests (36)

Files:

- `apps/apos-web/src/core/files/file-validation.test.ts`
- `apps/apos-web/src/core/pdf/pdf-processor.test.ts`
- `apps/apos-web/src/core/pdf/performance.test.ts`
- `apps/apos-web/src/core/conversion/markdown-document.test.ts`

Phase 4 additions check:

- Markdown headings, paragraphs, lists, tables, code.
- Safe link retained; unsafe scheme not linked.
- External image replaced by alt text.
- Raw HTML never becomes a script/link node.
- Summary counters.

Phase 3 tests still cover merge/split/rotate/extract/page count/metadata,
validation, ranges, 100-page fixtures and performance timings.

---

## 4. API tests (18)

`apps/apos-api/tests/`:

- Health/capabilities.
- Real PDF→DOCX HTTP lifecycle, downloaded DOCX reopened.
- PDF→XLSX endpoint.
- PDF→PPTX endpoint, downloaded PPTX reopened.
- No tables returns `no-tables`.
- Malformed PDF returns `invalid-pdf`.
- Invalid conversion options.
- Wrong extension.
- Office valid DOCX returns `engine-unavailable` with LibreOffice absent.
- Filename traversal is sanitized.
- Download token single-use.
- CORS allow/reject.
- DOCX paragraph/table/image counts.
- XLSX sheets/cells/number formats.
- PPTX slide/text/picture counts.
- PDF→Word page-preserving section count.
- Scanned PDF maps to `no-extractable-text`.
- Unicode text preserved.

---

## 5. Phase 4 E2E (175)

The suite uses Edge via Playwright, the real APOS UI and downloads.

### PDF to Images

- 3-page PDF → 3 PNGs in a ZIP.
- A4 150 DPI: 1240 × 1753 px.
- PNG signature/dimensions checked from IHDR.
- JPEG export at 96 DPI, one page, valid `FF D8` JPEG with SOF dimensions.
- Source hash unchanged.

### Images to PDF

- PNG + JPEG + WebP upload.
- Reordered JPEG to first, rotated 90°.
- Letter landscape, cover fit, small margin.
- Output reopened: 3 pages, each 792 × 612 pt, 1 image/page.
- Source hashes unchanged.

### Markdown to PDF

- Uploaded `.md` fixture.
- Header “APOS Phase 4”, page numbers enabled.
- Output reopened; extracted text contains headings, table, code, blockquote,
  list and footer.
- No console errors.

### PDF to Word

- Convert button disabled before local-service acknowledgment.
- After acknowledgment: downloaded DOCX.
- Reopened: 15 paragraphs, 2 tables, 1 image.
- Text contains “APOS Quarterly Report” and “Summary”.
- Source hash unchanged.

### PDF to Excel

- Downloaded XLSX.
- Sheets: `Summary`, `P1 T1`, `P2 T1`.
- `North`, `120`, `1240.5`, `0.185`, `00123` verified.
- `$#,##0.00` currency format verified.
- No-tables PDF reports a clear error instead of an empty workbook.

### PDF to PowerPoint

- Downloaded PPTX.
- 3 slides, 12 text shapes, 1 picture.
- Text contains report title and two-column heading.
- Shapes are editable text/pictures, not full-page screenshots.

### Office to PDF

- Page reports **Conditional**.
- Reason names the missing LibreOffice prerequisite.
- Uploaded valid DOCX still leaves the convert control disabled.
- No fake output.

### Invalid inputs

- PDF selected in Images to PDF → clear unsupported-image error.
- Malformed PDF in PDF to Word → blocked by local PDF validation.

### Responsive/themes/mobile

- 7 tools × 9 widths × 2 checks = **126 checks**.
- 7 tools × 2 themes = **14 checks**.
- Mobile Markdown generation at 390 px = **1 check**.
- No horizontal overflow; file inputs present; no console errors.

### Fixture integrity

- SHA-256 before/after for 10 fixtures: all unchanged.

---

## 6. Output validation details

Independent inspector: `scripts/verification/phase4-inspect.py`.

| Output | Inspector | Assertions |
| --- | --- | --- |
| DOCX | python-docx | paragraphs, tables, inline shapes, text, sections |
| XLSX | openpyxl | sheet names, rows/cols, sample values, number formats |
| PPTX | python-pptx | slides, text shapes, pictures, text, slide size |
| PDF | pypdf | pages, page sizes, rotation, text, embedded image count |
| PNG | buffer header | signature, width, height |
| JPEG | buffer markers | `FF D8`, SOF width/height |

No test treats a successful click as a successful conversion.

---

## 7. Failures found and fixed during Phase 4

| Failure | Fix |
| --- | --- |
| pdfmake rejected `Courier` font | Registered pdfmake's standard Courier font container |
| Markdown character count displayed en-IN grouping | Use `en-US` grouping in UI limits |
| E2E expected PNG height 1754, actual 1753 | Corrected to canvas floor rounding |
| E2E selected “JPEG” exact but accessible name includes hint | Use accessible-name prefix |
| Expected API 422 was counted as console error | Ignore expected HTTP resource-failure console messages in assertion |
| Download role mismatch (button vs link) | Tests use the correct role per output type |
| Initial test suite had a ZIP dimension bug | Convert `Uint8Array` to `Buffer` before `readUInt32BE` |

These were test/UI integration issues; the conversion engines produced valid
files. No false success was recorded.

---

## 8. Build/type results

- `tsc -b --noEmit`: pass.
- Vite production build: pass.
- 2,148 modules transformed.
- Initial JS: 413.71 kB (119.59 kB gzip).
- Markdown tool lazy chunk: 2,012.94 kB (885.01 kB gzip) with pdfmake.
- PDF selection/pdf-lib chunk: 508.43 kB (152.86 kB gzip).
- PDF to Images: 22.99 kB (10.01 kB gzip).
- Images to PDF: 15.65 kB (5.96 kB gzip).
- PDF.js worker: 1,271.92 kB.
- APOS PDF worker: 449.46 kB.
- CSS: 38.57 kB (8.02 kB gzip).

---

## 9. Not tested / limitations

1. Real LibreOffice DOCX/XLSX/PPTX conversion — engine absent. Office to PDF
   remains Conditional.
2. Real iOS Safari / Android Chrome hardware; headless Edge mobile viewports were
   used.
3. Very large scanned/image-heavy PDFs near the 50 MB/300-page cap; bounded, not
   benchmarked.
4. OCR/scanned PDF text reconstruction.
5. Complex merged-cell tables and multi-column reading order beyond the fixtures.
6. PDF→PowerPoint complex z-order/layout fidelity.
7. Actual PowerPoint/Word/Excel desktop rendering; files are reopened with
   python-docx/openpyxl/python-pptx, not visually compared in Microsoft Office.
8. Production CSP/HTTPS deployment.
9. Multiple Uvicorn workers (job registry is process-local).

---

## 10. Verdict

All six enabled Phase 4 conversion tools perform real conversions, produce real
downloadable files, and their outputs reopen successfully. Office to PDF is
honestly blocked and not counted as Available. Phase 3 regression suites pass.
The remaining gaps are documented, led by the unavailable LibreOffice engine.
