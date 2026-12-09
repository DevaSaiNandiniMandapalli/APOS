# APOS Master Performance and Reliability Report

**Date:** 25 November 2026  
**Scope:** Local Docker production build, representative tools, API latency, memory and build size  
**Build:** `apos-web:p3.2a-local` / `apos-api:p3.2a-local`  
**Target:** `http://127.0.0.1:8080`  
**Rule:** Only measured results are reported. Historical results are labeled; no improvement is invented.

---

## 1. Executive summary

The current local build is responsive for representative operations:

- P3.2A PDF to Markdown: **288 ms** for 3 pages, **229 ms** for 20 pages, **891 ms** for 300 pages.
- Production first byte: **150 ms**; API health p50/p95: **5/7 ms**.
- Word→PDF local-service conversions: **321/114/103 ms** sequential; **568 ms** wall for four concurrent conversions.
- Merge of two small PDFs: **359 ms**; Document Passport: **98 ms**.
- Idle memory: web **12.86 MiB / 256 MiB**, API **139.8 MiB / 2 GiB**.

The largest gaps are:

- No current 20-file batch throughput benchmark; the Phase 9 all-scenario suite timed out after 40 minutes.
- No per-job peak-memory instrumentation.
- Large lazy chunks in the production bundle (Markdown-to-PDF 1.83 MB; PDF.js 500 kB; main index 446 kB).
- Route/home load can be ~0.8–1.5 s in headless cold navigation, dominated by JS/asset loading rather than server work.
- No sustained-load, soak or public-edge performance test.

**Reliability classification: STABLE FOR LOCAL REPRESENTATIVE USE; CAPACITY/LARGE-SCALE VALIDATION INCOMPLETE.**

---

## 2. Environment

| Item | Value |
| --- | --- |
| OS | Windows 11 Home Single Language, build 10.0.26300 |
| CPU | AMD Ryzen 5 5625U with Radeon Graphics, 6 cores / 12 threads |
| RAM | 7.3 GB |
| Free disk | ~256.8 GB (at measurement) |
| Node | v24.21.0 |
| Python | 3.12.10 |
| Browser | Microsoft Edge / Playwright headless (unless stated) |
| Docker | Web/API containers healthy |
| Web image | `apos-web:p3.2a-local` |
| API image | `apos-api:p3.2a-local` |
| Web exposure | `127.0.0.1:8080` only |
| API exposure | Internal Docker network only |

These are local consumer-hardware measurements, not production-host guarantees.

---

## 3. Startup and route loading

Measured with Playwright, `waitUntil: "networkidle"`, 1440×1000 viewport, Docker `:8080`.

| Page | Current duration |
| --- | ---: |
| Home `/` | **1,534 ms** |
| Merge PDF `/tools/merge-pdf` | **858 ms** |
| PDF to Markdown `/tools/pdf-to-markdown` | **800 ms** |

Interpretation:

- Home is slower because it loads the overview and tool directory.
- Tool routes lazy-load their modules; the measured route load includes the tool chunk.
- These are cold navigations in a headless browser without a warm HTTP cache. They are not server processing times.

Evidence: `.apos/master-performance-evidence.json`.

---

## 4. Representative tool operations

| Operation | Current duration | Notes |
| --- | ---: | --- |
| Merge two small PDFs (2 + 3 pages) | **359 ms** | Browser-local; click to ready |
| Document Passport generation | **98 ms** | Browser-local SHA-256 |
| P3.2A 3 pages | **288 ms** | Official E2E, target ≤2,000 ms |
| P3.2A 20 pages | **229 ms** | Official E2E, target ≤5,000 ms |
| P3.2A 300 pages | **891 ms** | Official E2E, target ≤30,000 ms |
| P3.2A 300 pages (independent audit) | **707 ms** | Separate audit run |
| Word→PDF sequential | **321 / 114 / 103 ms** | Production performance run |
| Four concurrent Word→PDF | **568 ms wall** | All outputs valid |

The 20-page P3.2A result being faster than 3 pages is a warm-up/caching effect and run-to-run variance, not evidence that larger inputs are inherently faster. Do not use these as a scaling curve; use the 300-page result as the bounded upper test.

Evidence:

- `docs/verification/p3_2-markdown-results.json`
- `.apos/p3_2a-audit-evidence.json`
- `docs/verification/phase10-production-performance.json`

---

## 5. API latency

### 5.1 Production performance run

| Metric | Current |
| --- | ---: |
| Frontend first byte | **150 ms** |
| API health p50 | **5 ms** |
| API health p95 | **7 ms** |
| Sequential conversions | **321 / 114 / 103 ms** |
| 4 concurrent conversions | **568 ms wall** |
| All conversions valid | **Yes** |

### 5.2 Master probe

| Metric | Current |
| --- | ---: |
| API health samples | 10 |
| p50 | **8 ms** |
| p95 | **182 ms** |

The p95 difference is explained by different sampling windows and cold-start/outlier behavior. The production performance run's p95 of 7 ms is the more representative warm local baseline; the 182 ms sample is retained as an observed tail latency, not hidden.

### 5.3 API tests

- 75/75 API tests pass in **19.61 s** on the current run.
- Conversion/security lifecycle tests include upload, validation, conversion, download, single-use token and cleanup.

---

## 6. Browser engine microbenchmarks

These are Node engine-function measurements, not browser E2E timings.

### PDF page operations (100–200 pages, one line per page)

| Operation | Current |
| --- | ---: |
| Merge 200 pages | **329.48 ms** |
| Split 100 pages / 10 per file | **183.63 ms** |
| Rotate 100 pages | **159.06 ms** |
| Extract 50 pages | **93.86 ms** |
| Inspect 100 pages | **53.80 ms** |

### PDF editor/organizer (100 pages)

| Operation | Current |
| --- | ---: |
| 20 text overlays | **174.00 ms** |
| Text watermark | **153.91 ms** |
| Page numbers | **201.11 ms** |
| Reverse 100 pages | **160.51 ms** |
| 4-up 100 pages | **157.04 ms** |
| Crop 100 pages | **94.25 ms** |

Evidence: `docs/verification/phase3-performance.json`, `phase5-performance.json` (generated 25 November 2026).

---

## 7. Memory and container resources

Idle `docker stats --no-stream`:

| Container | CPU | Memory | Limit | Memory % |
| --- | ---: | ---: | ---: | ---: |
| `apos-web-1` | 0.00% | **12.86 MiB** | 256 MiB | 5.02% |
| `apos-api-1` | 0.24% | **139.8 MiB** | 2 GiB | 6.83% |

Interpretation:

- Idle API memory is ~140 MiB, well below the 2 GiB cap.
- Idle web memory is ~13 MiB, well below 256 MiB.
- These are **idle** values. Per-job peak memory for large PDFs, OCR, Office conversion or concurrent jobs is not instrumented.
- No OOM/restart was observed during current tests.

---

## 8. Batch, OCR, Office and historical measurements

### 8.1 Batch

Current functional evidence:

- Phase 8 suite: **123/123**, including batch conversion, per-file status, ZIP output and retry behavior.
- Network audit: batch-convert hybrid operation passed with no external requests.

Current performance gap:

- No current 20-file batch throughput or peak-memory measurement.
- The Phase 9 all-scenario performance script timed out after **40 minutes**; its old report is historical and is not claimed current.

Historical (22 November 2026, labeled historical):

| Scenario | Historical duration |
| --- | ---: |
| Batch 3 files | 320 ms |
| Workflow 3 steps | 232 ms |
| Compare 2 pages | 1,604 ms |
| PDF to JSON 3 pages | 1,004 ms |
| Extract summary | 344 ms |
| PDF Inspector | 247 ms |
| API Playground health | 80 ms |

Do not present these as current.

### 8.2 Phase 6 security/repair/OCR historical

Measured 22 November 2026:

- Protect 3-page: 226 ms.
- Unlock: 81 ms.
- Repair damaged: 64 ms.
- Optimize: 61 ms.
- Flatten form: 47 ms.
- Sign: 431 ms.
- Certificate/signature verification: 1,495 ms.
- OCR: 3,468 ms.

These remain useful historical baselines but were not rerun in this session.

### 8.3 Phase 7 Office/image historical

Measured 22 November 2026:

- Image operations: 57–119 ms.
- Office renderers: 290–415 ms.
- CSV renderer: 987 ms.
- PowerPoint renderer: 327 ms.

Not current.

---

## 9. Build size

Current production build (`npm run build`, 25 November 2026) succeeded in **17.85 s** with chunk-size warnings:

| Asset | Size |
| --- | ---: |
| `markdown-to-pdf` chunk | **1,831.26 kB** (829.83 kB gzip) |
| `pdfjs` chunk | **500.17 kB** (149.80 kB gzip) |
| `index` chunk | **446.29 kB** (127.61 kB gzip) |
| `PDFButton` chunk | **430.85 kB** (178.22 kB gzip) |
| `MarkdownPreview` chunk | **170.21 kB** (51.72 kB gzip) |
| `PdfToMarkdownTool` chunk | **33.42 kB** (11.54 kB gzip) |

The tools are lazy-loaded, so these chunks are not all fetched on the home page. The Markdown-to-PDF chunk is still large for constrained networks/devices. No optimization was implemented because that would require an authorized change and regression testing.

---

## 10. Reliability observations

| Area | Observation |
| --- | --- |
| Docker health | Web/API healthy; `/healthz` ok; readiness `ready` |
| API readiness | Temp storage, disk, core engines and LibreOffice status reported without paths |
| Timeouts | 120 s conversion timeout; 10 s semaphore acquisition; 180 s nginx proxy read/send |
| Cancellation | P3.2A verified; other tools not uniformly verified |
| Error recovery | Invalid/encrypted/malformed inputs handled in current suites |
| Cleanup | Startup + 60 s cleanup loop; orphan sweep >1 hour; job TTL 600 s |
| Concurrency | Two conversion slots; four concurrent requests completed in 568 ms |
| Restart behavior | In-memory jobs/tokens lost by design; outputs orphan-swept after one hour |
| Public capacity | Not tested; no sustained load or edge test |

---

## 11. Limitations

1. Local consumer hardware and headless browser; not a production host benchmark.
2. No per-job peak RSS/CPU instrumentation.
3. No current 20-file batch benchmark.
4. Phase 9 performance suite timed out; old results are historical.
5. No soak test, memory-leak test, sustained concurrency test or network-throttling test.
6. No public-edge latency/throughput test; no CDN/WAF/TLS termination in scope.
7. P3.2A 20-page vs 3-page variance shows run-to-run noise; do not over-interpret.
8. Phase 6/7/8 performance numbers are historical and were not rerun.
9. No comparison against competitor performance; no marketing claim.

---

## 12. Recommendations

### Before owner acceptance

- Record owner-perceived responsiveness during manual acceptance.
- Re-run the P3.2A focused performance checks if the build changes.
- Keep the 300-page/50 MB limits visible in the UI.

### Before any public launch

1. Add per-job memory/CPU instrumentation and a 20-file batch benchmark.
2. Add a sustained-load test at expected concurrency and file sizes.
3. Split or defer the Markdown-to-PDF bundle; measure real-device load.
4. Establish production-host baselines for first byte, API p50/p95, conversion latency and memory.
5. Add external uptime/alerting and capacity thresholds.
6. Re-run performance after any dependency, CSP, worker or rendering change.

### Engineering backlog

- Investigate PDF.js/Markdown-to-PDF chunk splitting.
- Add cancellation-aware server work where technically possible.
- Add a reusable performance harness with per-scenario selection so one slow scenario does not block the suite.
- Record environment/hardware in every report.

---

## 13. Conclusion

**Current local performance: PASS for representative operations, with documented gaps.**  
**Current local reliability: PASS for tested error/lifecycle paths; sustained-load and batch-scale confidence is incomplete.**  
**Public capacity: NOT VALIDATED.**

No performance improvement is claimed, and no historical number is presented as current.
