# APOS Phase 8 Performance Report

**Date:** 22 November 2026
**Environment:** Windows, Node v24.21.0, Python 3.12.10, Microsoft Edge via
Playwright, APOS services on `127.0.0.1`.
**Raw data:** `docs/verification/phase8-performance.json`.

---

## 1. Measurements

| Operation | Mode | Input | Output | Duration |
| --- | --- | ---: | ---: | ---: |
| Summarize TXT | Browser | 517 B | 794 B | 344 ms |
| Batch Convert (3 files) | Hybrid | 39,775 B | 3 PDFs | 320 ms |
| Workflow (rotate + watermark + page numbers) | Browser | 2,465 B | 3,151 B | 232 ms |
| Compare (2 pages) | Browser | 4,995 B | 14,312 B report | 1,604 ms |
| PDF to JSON (3 pages) | Browser | 8,981 B | 15,705 B | 1,004 ms |
| PDF Inspector | Local service | 3,043 B | 878 B JSON | 247 ms |
| API Playground GET health | Local service | 0 B | JSON | 80 ms |

The batch measurement waited for the queue result but did not download the ZIP;
the compare measurement downloaded the PDF report.

---

## 2. Build impact

Production build passed.

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial JS | 430.17 kB | 123.59 kB |
| Summarize Document tool chunk | 13.68 kB | 5.25 kB |
| Batch Convert tool chunk | 15.24 kB | 5.63 kB |
| Workflow Builder tool chunk | 20.35 kB | 7.08 kB |
| Verify & Compare tool chunk | 12.84 kB | 4.88 kB |
| PDF to JSON tool chunk | 8.66 kB | 3.44 kB |
| PDF Inspector tool chunk | 7.58 kB | 2.99 kB |
| API Playground tool chunk | 5.46 kB | 2.27 kB |
| Workspace chunks | 1.15–1.56 kB | — |
| PDF.js selection/pdf-lib | 500.15 kB | 149.79 kB |
| PDF.js worker | 1,271.92 kB | — |
| APOS PDF worker | 463.20 kB | — |
| CSS | 43.74 kB | 8.71 kB |

The existing pdfmake/Markdown chunk remains >2 MB and triggers Vite's 500 kB
warning. Phase 8 adds lazy-loaded tool chunks only.

---

## 3. Limits with performance impact

| Limit | Value |
| --- | ---: |
| Summary source | 10 MB / 500,000 characters |
| Summary PDF text | 300 pages via existing extractor |
| Batch queue | 20 files / 200 MB |
| Workflow | 100 MB / 8 steps |
| Compare | 50 MB each / 100 pages each / 2M pixels per rendered page |
| PDF to JSON | 50 MB / 300 pages / 100,000 items / 10 MB output |
| PDF Inspector | 50 MB / 60-second timeout |
| Playground echo | 64 KB |
| Inspector concurrency | 2 |
| Inspector rate limit | 20/min |

---

## 4. Not measured

- 100-page visual comparison at maximum render resolution.
- 20-file batch with 20 Office files.
- 300-page PDF to JSON at the 100,000-item cap.
- 500,000-character summary on mobile.
- Real iOS/Android hardware.
- Concurrent Inspector requests from multiple users (local single-user service).

The fixtures are small and synthetic; no broader performance claim is made.
