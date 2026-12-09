# APOS Performance Report

**Phase:** 3
**Status:** measured fixture operations; no production benchmark claim.

Evidence: `docs/verification/phase3-performance.json`.

---

## 1. Architecture performance choices

- pdf-lib transformations run in a **dedicated Web Worker**, not the React main
  thread.
- PDF.js uses its own rendering worker for thumbnails.
- The tool workspace is lazy-loaded (`React.lazy` + `Suspense`), so the initial
  APOS bundle stays small.
- Files are read only when needed; output Blobs are created once and object URLs
  are revoked.
- Limits prevent unbounded queues: one job per tool page, max 20 merge/counter
  files, max 100 split outputs, max 500 extracted pages, 120 s worker timeout.
- No server calls and no network payloads for document content.

## 2. Measured engine timings

Measured in Node with the same APOS engine functions, not a browser benchmark:

| Operation | Fixture | Time |
| --- | --- | ---: |
| Merge | 2 × 100 pages → 200 pages | **311.67 ms** |
| Split | 100 pages, 10 pages per file → 10 PDFs | **70.85 ms** |
| Rotate | 100 pages, all +90° | **137.20 ms** |
| Extract | 50 selected pages | **113.07 ms** |
| Inspect | 100 pages (count/dimensions) | **35.43 ms** |

Fixture: A4 595 × 842 pt, one text line per page, Node v24.21.0, pdf-lib 1.17.1.
These numbers include PDF loading, transformation, save, and (for split) ZIP
creation. They are **not** a browser, mobile, memory or large-file benchmark.

The browser E2E suite processed the generated fixtures successfully but did not
record wall-clock timings; no browser performance claim is made.

## 3. Bundle measurements

Production build after Phase 3:

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial app JS | 404.78 kB | 117.40 kB |
| Tool workspace chunk (lazy) | 984.18 kB | 342.84 kB |
| PDF.js worker | 1,271.92 kB | — |
| APOS PDF worker | 449.46 kB | — |
| CSS | 36.34 kB | 7.66 kB |

The initial app stays around 405 kB because PDF tools are lazy-loaded. The
workspace chunk contains pdf-lib/PDF.js integration; it loads only when a user
opens one of the six tools.

## 4. Limits and resource behavior

| Resource | Limit | Behavior |
| --- | ---: | --- |
| File | 100 MB | Rejected before processing |
| Selection | 250 MB | Rejected |
| Pages/in | 2,000 | Rejected during inspection |
| Merged pages | 5,000 | Rejected |
| Extract pages | 500 | Rejected |
| Split outputs | 100 | Rejected |
| Thumbnails | 80 | Preview capped; processing still uses pages/ranges |
| Worker time | 120 s | Worker terminated; typed error |
| Concurrent jobs | one per tool page | No shared global queue in Phase 3 |

## 5. Memory characteristics

- pdf-lib loads the input document and builds the output document in worker
  memory.
- Merge loads source PDFs one at a time and copies pages into the output, but the
  output holds all pages.
- Split loads one source and creates each output sequentially; the ZIP holds all
  output bytes.
- Rotate loads one document and saves it.
- Extract loads one source/output.
- PDF.js renders up to 80 thumbnails and holds data URLs; it destroys the loading
  task on unmount.
- No browser memory ceiling is claimed. The caps are conservative and are
  enforced; very large files within the caps can still pressure a low-memory
  phone.

## 6. Optimization opportunities

1. Virtualize thumbnails beyond the current 80-page cap.
2. Move page-counter/metadata inspection into a worker for very large PDFs.
3. Add a bounded global job queue if multiple tool tabs are opened.
4. Use `pdf-lib` incremental save where possible (not available for all
   operations).
5. Split the lazy workspace chunk by tool if startup of the first tool matters.
6. Add real Chrome DevTools memory profiles on mobile devices.
7. Add explicit browser performance tests once a stable device matrix exists.

## 7. Verdict

The browser-local architecture is responsive for the tested fixtures and keeps
heavy pdf-lib work off the main thread. The main unresolved performance question
is memory behavior on low-end mobile devices with large scanned PDFs; that
requires a real-device benchmark and is not claimed here.
