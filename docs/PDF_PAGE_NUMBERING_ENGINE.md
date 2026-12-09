# APOS Page Numbering Engine

**Tool ID:** `page-numbers`
**Route:** `/tools/page-numbers`
**Mode:** Browser-local
**Engine:** pdf-lib 1.17.1 + PDF.js 6.5.438
**Status:** Available

---

## 1. Features

- Add real text page numbers to all or selected pages.
- Page selection:
  - all pages,
  - first page,
  - last page,
  - custom ranges,
  - individual thumbnail toggles.
- Starting number.
- Numbering offset.
- Prefix and suffix.
- Formats:
  - current number,
  - current / total pages,
  - custom template using `{n}`, `{total}` and `{page}`.
- Standard fonts: Helvetica, Times, Courier.
- Font size.
- Colour.
- Opacity.
- Alignment: left, centre, right.
- Position: top-left, top-centre, top-right, bottom-left, bottom-centre,
  bottom-right.
- Margin in PDF points.
- Skip cover page.
- Live preview on the rendered page.
- Export a new PDF and validate by reopening.

---

## 2. Numbering semantics

For selected pages sorted ascending:

```text
number = startNumber + ordinalInSelection + offset
```

- `startNumber` applies to the first numbered page.
- `offset` is added to every selected page.
- `ordinalInSelection` is 0-based within the selected list.
- Total pages is the full document page count, not the selection count.
- “Skip cover page” removes page 1 from the effective selection.
- Prefix is prepended, suffix appended.

Example: selected pages 2–3, start 1, offset 0, custom format `P{n}/{total}`,
total 3 → page 2 gets `P1/3`, page 3 gets `P2/3`.

---

## 3. Placement

For each page:

1. Read crop-box-aware geometry.
2. Build the display string.
3. Measure text width with the embedded standard font.
4. Horizontal x:
   - left: margin,
   - centre: (displayWidth - width) / 2,
   - right: displayWidth - margin - width.
5. Vertical baseline:
   - top: margin + fontSize,
   - bottom: displayHeight - margin.
6. Map display point to unrotated PDF coordinates.
7. Draw with pdf-lib rotation `pageRotation` so the number appears horizontal on
   rotated pages.

Different page sizes are handled per page. Mixed portrait/landscape/rotated pages
were tested.

Preview uses the same display-space calculation with a DOM text overlay, so its
placement matches export. Browser font measurement is approximate relative to
PDF standard font metrics.

---

## 4. Page selection and cover

- `PdfPageSelection` parses 1-based ranges with the shared range parser.
- Invalid/out-of-range ranges are rejected.
- “Skip cover page” filters page 1 from effective preview/export even if it is
  still present in the thumbnail selection; the UI notes the effective count.
- Numbering is applied to selected pages only; unselected pages are untouched.

---

## 5. Processing pipeline

```text
PDF
  → pdf-lib load
  → validate selected page indices
  → embed font
  → for each selected page:
      geometry → text → placement → drawText
  → save new PDF
```

Filename: `<source>-numbered.pdf`.

No original content is removed or overwritten.

---

## 6. Validation evidence

Unit tests:

- Selected pages `[0,2]`, start 10, prefix “Page ”, `current-total`.
- Custom format `{n}/{total}`, offset 5, Times, top-right, opacity 0.8.
- Output page count reopened.

E2E:

- 3-page rotated fixture (90°, 180°, 270°).
- Start 10, prefix “Page ”.
- Reopened text ended with `Page 10`, `Page 11`, `Page 12`.
- Rotations remained `90,180,270`.
- Export rendered with PDFium showed the number horizontal at the displayed bottom
  centre, despite page rotation.
- Second export with custom `P{n}/{total}` and skip cover:
  - page 1 untouched,
  - page 2 `P1/3`,
  - page 3 `P2/3`.
- No console/page errors.

Security:

- No `/api/convert` request.
- 0 external HTTP(S) requests.
- No script execution.

---

## 7. Limitations

- Standard fonts only (Latin/WinAnsi).
- Selected-page order is ascending; drag-order selection is not supported.
- Page numbers are overlay content; existing text is not modified.
- Total page count is full document count.
- No Bates numbering or section-based numbering yet.
- Margin is a single value for all edges of the chosen position.
- Up to 500 pages.
- Font metrics can differ slightly between preview and export.

---

## 8. Source

```text
apps/apos-web/src/features/pdf-editor/PageNumbersTool.tsx
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-geometry.ts
apps/apos-web/src/components/pdf-editor/PdfDocumentViewer.tsx
apps/apos-web/src/components/pdf-editor/PdfPageSelection.tsx
apps/apos-web/src/core/workers/pdf.worker.ts
```
