# APOS Page Reorder Engine

**Tool ID:** `reorder-pages`
**Route:** `/tools/reorder-pages`
**Mode:** Browser-local
**Engine:** pdf-lib 1.17.1 + PDF.js 6.5.438
**Status:** Available

---

## 1. Features

- Upload and inspect a PDF.
- Render page thumbnails with PDF.js (up to 80 cached thumbnails).
- Show output position and source page number.
- Desktop drag-and-drop reordering.
- Touch-friendly explicit controls:
  - move selected up/down,
  - move selected to start/end,
  - duplicate selected,
  - delete selected,
  - rotate selected,
  - per-card rotate button.
- Multi-selection by clicking cards.
- Select all, clear selection, reverse order, reset order.
- Undo/redo (toolbar, Ctrl/Cmd+Z, Ctrl/Cmd+Y).
- Unsaved-change badge and beforeunload warning.
- Export a rebuilt PDF and validate page count.

---

## 2. State model

Each output item:

```ts
interface OrderItem {
  id: string;          // unique, including duplicated pages
  sourceIndex: number; // 0-based source page
  rotation: number;    // additional rotation, 0/90/180/270
}
```

The array order is the output page order. Duplicate items share `sourceIndex` but
have different `id`s, so they can be moved/deleted independently.

History stores only this small array, not PDF bytes. Maximum 50 snapshots.

---

## 3. Interactions

### Desktop

- HTML5 drag start stores the item index.
- Drop accepts `dataTransfer` text and rebuilds the order.
- Each drop records one history state.
- A per-card rotate button rotates one page without toggling selection.

### Touch/mobile

There is no dependency on HTML5 drag. After selecting cards:

- Move up / Move down shifts the selected group past unselected neighbours.
- To start / To end moves the selected items as a block.
- Rotate, Duplicate and Delete operate on the selection.
- The grid is two columns at 360 px and scales up responsively.

### Undo/redo

- Move, duplicate, delete, rotate, reverse, reset and drag-drop record history.
- Undo/redo restores the previous order array.
- History is capped at 50 entries.

---

## 4. Processing pipeline

```text
OrderItem[]
  → validate source indices and output count ≤ 500
  → load source PDF
  → create output PDF
  → for each item:
      copyPages(source, [sourceIndex])
      apply base rotation + additional rotation
      addPage
  → save new PDF
```

Filename: `<source>-reordered.pdf`.

- Source pages are copied with pdf-lib, preserving page content/resources.
- Existing page rotation is retained, then the additional rotation is applied.
- Duplicate pages are independent copies in the output.
- Original page count/order in the source is unchanged.

Validation by reopening:

- output page count equals the number of order items,
- page dimensions/order match the fixture,
- rotation is present.

---

## 5. Validation evidence

Unit tests:

- Reorder `[2, 0, 0]` with a 90° delta on the second item.
- Output page count 3.
- First page size 300×500; second 400×600 with rotation 90; third 400×600.
- Duplicate page copied independently.

E2E:

- Uploaded a 3-page mixed-size fixture (400×600, 700×400, 300×500).
- Selected first page → Move down → Undo → Redo.
- Duplicate → Undo (card count 3→4→3).
- Delete → Undo (3→2→3).
- Selected first page → Rotate 90° → Export.
- Reopened: 3 pages, sizes `700×400, 400×600, 300×500`, first rotation 90°.
- Source SHA-256 unchanged.
- No console/page errors.

Security:

- No `/api/convert` request.
- 0 external HTTP(S) requests.

---

## 6. Limitations

- Thumbnails beyond 80 pages use numbered placeholders; reordering still works.
- No page-range bulk selection beyond Select all/clear.
- Drag-and-drop is desktop-only by design; explicit controls are the mobile path.
- Duplicate creates copied page content; it does not create links.
- Rotating a page changes its `/Rotate`, not the underlying page geometry.
- Up to 500 output pages.
- Undo history capped at 50.

---

## 7. Source

```text
apps/apos-web/src/features/pdf-editor/ReorderPagesTool.tsx
apps/apos-web/src/core/pdf/pdf-editor-types.ts
apps/apos-web/src/core/pdf/pdf-editor-processor.ts
apps/apos-web/src/core/pdf/pdf-thumbnails.ts
apps/apos-web/src/components/pdf-preview/usePdfThumbnails.ts
apps/apos-web/src/core/editor/useEditorHistory.ts
apps/apos-web/src/core/workers/pdf.worker.ts
```
