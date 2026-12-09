# Utility Studio Implementation Report

**Phase:** 8
**Date:** 22 November 2026
**Tool:** Verify & Compare
**Status:** Available

---

## 1. Tool and route

| Tool | ID | Route | Mode |
| --- | --- | --- | --- |
| Verify & Compare | `verify-compare` | `/tools/verify-compare` | Browser-local |

Existing Utility Studio tools `pdf-metadata` and `page-counter` remain unchanged
and Available. No duplicate comparison or metadata tool was added.

---

## 2. Source map

```text
apps/apos-web/src/core/pdf/compare.ts
apps/apos-web/src/features/utility-studio/VerifyCompareTool.tsx
apps/apos-web/src/features/utility-studio/UtilityStudioWorkspace.tsx
apps/apos-web/src/features/utility-studio/ids.ts
```

---

## 3. Processing

1. Open both PDFs with PDF.js in the browser.
2. Reject encrypted or malformed files and files over 50 MB.
3. Render each page to a bounded canvas.
4. Compare RGB pixels with a configurable fixed threshold.
5. Mark changed pixels red on a white diff canvas.
6. Record changed-pixel count/percentage and page-size mismatch.
7. Build a PDF report with a cover page and one diff page per compared page.
8. Package the report and per-page PNG diffs in a ZIP.

Limits: 100 pages per file, 2 million render pixels per page.

---

## 4. Output

- Comparison PDF: cover with file names/page counts plus one page per compared
  page.
- Per-page diff PNGs.
- ZIP containing the report and all diff images.
- Summary: pages compared, page counts, changed pages, identical pages and total
  changed pixels.

### Real evidence

Fixtures `phase8-compare-a.pdf` and `phase8-compare-b.pdf`:

- Same two-page structure.
- Page 1 identical: **0.00% changed**.
- Page 2 changed: **2.11% changed**.
- Report: 3 pages (cover + two page reports).
- Source A unchanged.
- No upload, external request or console error.

---

## 5. Tests

| Check | Result |
| --- | --- |
| Two valid PDFs | Pass |
| Identical page | Pass (0.00%) |
| Changed page | Pass (2.11%) |
| Report PDF reopened | Pass (3 pages) |
| Page-count/size metadata | Pass |
| Encrypted rejection | Code path implemented; encrypted fixture rejected by loader |
| Invalid PDF rejection | Code path implemented |
| Source unchanged | Pass |
| Browser-local/no upload | Pass |
| Responsive/themes | Pass |

---

## 6. Limitations

- Raster comparison only; no semantic text diff.
- No automatic classification of inserted/deleted text.
- Page-size differences are reported but not reconstructed.
- Rendering resolution is bounded; tiny differences may be below threshold.
- Encrypted PDFs must be unlocked first.
- No persistent comparison history.
