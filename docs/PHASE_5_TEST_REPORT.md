# APOS Phase 5 Test Report

**Date:** 22 November 2026
**Scope:** six editor/organizer tools, coordinate math, undo/redo, real outputs,
security, responsive layouts and all previous phases.

---

## 1. Results summary

| Suite | Command | Result |
| --- | --- | --- |
| Frontend unit tests | `npm run test:unit` | **57/57 passed** |
| Local service tests | `npm run test:api` | **18/18 passed** |
| Phase 5 editor E2E | `npm run test:editor` | **152/152 passed** |
| Phase 5 security | `npm run test:editor:security` | **24/24 passed** |
| Phase 3 E2E | `npm run test:tools` | **138/138 passed** |
| Phase 3 security | `npm run test:security` | **3/3 passed** |
| Phase 4 conversion E2E | `npm run test:conversion` | **175/175 passed** |
| Phase 4 security | `npm run test:conversion:security` | **13/13 passed** |
| TypeScript | `npm run typecheck` | Pass |
| Production build | `npm run build` | Pass |
| Repository verifier | `npm run verify` | **173/174 passed, 0 failed, 1 N/A** |
| Existing browser suite | `npm run verify:browser` | **84/84 APOS + 7/7 Parchment** |

Raw evidence:

- `docs/verification/phase5-tools-results.json`
- `docs/verification/phase5-security-results.json`
- `docs/verification/phase5-performance.json`
- `docs/verification/phase3-tools-results.json`
- `docs/verification/phase4-tools-results.json`

---

## 2. Phase 5 fixture corpus

`scripts/verification/create-phase5-fixtures.mjs`:

| Fixture | Structure |
| --- | --- |
| `phase5-rotated.pdf` | 3 pages: 400×600 @90°, 600×400 @180°, 300×500 @270° |
| `phase5-long.pdf` | 20 pages, 400×600, distinct page text |
| `phase4-mixed.pdf` | 3 pages with different sizes |
| `phase4-report.pdf` | 3 pages, text, tables, image, landscape page |
| `phase3-order.pdf` | 3 pages with distinct dimensions |
| `sample.png` | Image watermark fixture |

Outputs are written to `.apos/output/phase5/`.

---

## 3. Unit tests (57 total, 21 new)

### Geometry (`pdf-geometry.test.ts`)

- Rotation normalization.
- Display dimensions for 90°.
- Display→PDF point mapping.
- 90° rectangle mapping.
- Clockwise display rotation around a centre.
- PDF text rotation.
- Crop inset mapping for 0/90/180/270.
- Non-zero CropBox origin.

### Editor processor (`pdf-editor-processor.test.ts`)

- Text overlay output page count and filename.
- Empty overlay rejection.
- Unsupported emoji character error.
- Styled Times bold/italic rotated overlay.
- Text watermark on 3 pages.
- PNG image watermark.
- Repeated tiled text watermark.
- Page numbers on selected pages.
- Custom format/offset/Times/top-right.
- Asymmetric crop insets.
- Reorder `[2,0,0]` with 90° delta, independent duplicate.
- N-up 2/4/6/8/9/16 on 20 pages; page counts and A4 landscape dimensions.
- Crop rotated page CropBox + MediaBox preservation.

### Performance

- 100-page fixture timings written to `phase5-performance.json`.

Existing Phase 3/4 unit tests remain included (merge, split, rotate, extract,
metadata, Markdown builder, 100-page fixtures).

---

## 4. Phase 5 E2E (152 checks)

### Edit PDF Text

- Add overlay.
- Drag 36×28 px; verified bounding-box movement.
- Resize 77→113 px with the handle.
- Delete → undo → redo → undo.
- Export; reopen: 3 pages, “APOS overlay test” present.
- Source hash unchanged.
- No console/page errors.
- Mobile 390 px export with “Mobile overlay”: 3 pages.

### Watermark

- Text watermark all pages: 3 pages, one extracted “DRAFT COPY” per page.
- Original text preserved.
- Image watermark first page only: image counts `2,0,0` on the report fixture.
- No console/page errors.

### Page numbers

- Rotated fixture: start 10, prefix “Page ”.
- Reopened endings: `Page 10`, `Page 11`, `Page 12`.
- Rotations preserved `90,180,270`.
- Custom format `P{n}/{total}` + skip cover: page 1 untouched, page 2 `P1/3`,
  page 3 `P2/3`.
- No console/page errors.

### Reorder

- Move first page down.
- Undo restores source 1; redo moves it again.
- Duplicate → 4 cards; undo → 3.
- Delete → 2; undo → 3.
- Rotate first selected 90°; export.
- Reopened: 3 pages, sizes `700×400,400×600,300×500`, first rotation 90°.
- No console/page errors.

### N-up

- 20 pages → 4-up: 5 sheets, 842×595 pt.
- 20 pages → 16-up: 2 sheets; second sheet starts at source page 17.
- Reopened text contains source text on both sheets.
- No console/page errors.

### Crop

- Rotated fixture, 24 pt all sides.
- CropBoxes `352×552`, `552×352`, `252×452`.
- MediaBoxes unchanged `400×600`, `600×400`, `300×500`.
- Rotations `90,180,270`.
- Source hash unchanged.
- No console/page errors.

### Cross-cutting

- 12 theme checks (6 tools × light/dark).
- 108 responsive checks (6 tools × 9 widths × overflow/file-picker).
- 1 mobile text-editor export.
- 6 source fixture SHA-256 checks.

---

## 5. Security (24/24)

Per tool:

- Browser-local badge/disclosure visible.
- 0 `/api/convert` requests.
- 0 external HTTP(S) requests.
- 0 dialogs/script execution.

Request totals were 101–114 per tool, all loopback.

---

## 6. Output validation

`scripts/verification/phase5-inspect.py` reopens each PDF with pypdf and reports:

- page count,
- MediaBox,
- CropBox,
- rotation,
- extracted text,
- image count.

No test counts a successful button click as success. Downloads are saved, reopened
and asserted.

---

## 7. Failures found and fixed

| Issue | Fix |
| --- | --- |
| Worker passed `{overlays}` to a function expecting an array | Unwrap `options.overlays` in `pdf.worker.ts` |
| Download event waited on a link instead of the actual button | E2E uses the correct “Download PDF” button |
| Page-number start input selected the wrong number field | Added `Starting number` / `Numbering offset` labels |
| Second page-number export inherited start 10/prefix | Test resets start/prefix before the custom-format run |
| Crop overlay right/bottom shading used top/left sizes | Split into four correct inset values |
| Geometry test initially assumed top-left→bottom-left mapping | Corrected to verified PDF rotation semantics |

No fake success was recorded.

---

## 8. Build

- `tsc -b --noEmit`: pass.
- Vite production build: pass.
- 2,148+ modules transformed.
- Initial JS: 417.81 kB (120.55 kB gzip).
- CSS: 42.02 kB.
- Phase 5 chunks: 8.09–17.73 kB each.
- Worker: 463.06 kB (editor processor included).
- PDF.js worker: 1,271.92 kB.

---

## 9. Not tested / limitations

1. Real iOS Safari/Android Chrome hardware.
2. 500-page/large-image memory pressure on low-end devices.
3. Microsoft Word/Acrobat visual comparison of overlays (PDFium render used).
4. Original embedded text replacement (not implemented).
5. Standard-font Unicode outside WinAnsi.
6. CropBox behavior across every third-party PDF viewer.
7. Multi-user/local API (Phase 5 is browser-only).
8. Accessibility audit beyond labels/keyboard controls.

---

## 10. Verdict

All six Phase 5 tools generate real PDFs that reopen with expected page counts,
page order, boxes, rotations and content. Security and responsive checks pass.
Phase 3/4 regression suites remain green. Limitations are documented.


