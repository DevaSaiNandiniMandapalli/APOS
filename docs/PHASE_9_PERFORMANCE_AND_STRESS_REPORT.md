# APOS Phase 9 — Performance and Stress Report

**Date:** 22–23 November 2026  
**Environment:** Windows AMD64, Node v24.21.0, Microsoft Edge headless via Playwright, APOS web on `127.0.0.1:5173`, APOS API on `127.0.0.1:8000`.  
**Result:** 9/9 stress scenarios passed with the product's existing limits unchanged.

---

## 1. Measured scenarios

Evidence: `docs/verification/phase9-performance.json`  
Script: `scripts/verification/phase9-performance.mjs`

| Scenario | Input | Output | Duration | Peak browser JS heap |
| --- | --- | --- | ---: | ---: |
| 20-image batch conversion | 14,440 bytes, 20 PNG files | 73,197-byte ZIP with 20 PDFs | 2,971 ms | 24.3 MB |
| 100-page PDF comparison | 121,573 bytes, two 100-page PDFs | 454,364-byte report, 101 pages | 35,604 ms | 17.2 MB |
| 300-page PDF to JSON | 160,113 bytes | 182,676-byte JSON, 300 page objects | 4,134 ms | 19.4 MB |
| 25-page OCR (maximum supported) | 57,653 bytes | 5,208,940-byte searchable PDF, 25 pages | 17,238 ms | 19.1 MB |
| Large DOCX to PDF | 37,286 bytes, 40 sections | 46,929-byte PDF, 5 pages | 2,057 ms | 11.3 MB |
| Large XLSX to PDF | 43,840 bytes, 1,001 rows | 155,491-byte PDF, 41 pages | 6,799 ms | 11.2 MB |
| Large PPTX to PDF | 47,525 bytes, 20 slides | 33,320-byte PDF, 20 pages | 2,136 ms | 11.2 MB |
| 6 concurrent local API conversions | 6 × 37,286 bytes | 6 valid PDFs, 395,154 bytes total | 5,107 ms | not applicable |
| Source-fixture integrity | 28 fixtures | All hashes unchanged | 0 ms | not applicable |

All durations include browser interaction, upload, processing, result rendering
and download. They are end-to-end measurements, not isolated engine timings.

### Independent output validation

- Batch ZIP contained exactly 20 PDFs; sampled PDFs had one page each.
- Comparison report was a valid PDF with 101 pages: cover plus 100 compared
  pages.
- JSON export contained a versioned schema and exactly 300 page objects; page 1
  contained positioned text items.
- OCR output was a valid 25-page PDF with extractable text.
- Large DOCX output was 5 pages with the source heading and section content.
- Large XLSX output was 41 pages with the 1,001-row source table.
- Large PPTX output was 20 pages matching the 20 slides.
- All six concurrent API outputs began with a valid `%PDF-` header.

---

## 2. Concurrency behaviour

The local API has:

- `MAX_CONCURRENT_JOBS = 2` (default, environment-configurable).
- A 10-second semaphore acquisition timeout.
- A 120-second job timeout.
- A 20-jobs-per-60-seconds rate limit.
- A process-local semaphore, so the documented deployment uses one worker.

The six concurrent `word-to-pdf` requests all returned HTTP 200. Per-request
latencies ranged from 265 ms to 537 ms, consistent with queuing behind the
two-job semaphore. Health checks during the run both returned HTTP 200 (4 ms and
124 ms). No service-busy or timeout error occurred for this small workload.

This is bounded concurrency, not unbounded parallel execution. A larger
concurrent workload can legitimately return `service-busy` or `rate-limited`;
that is expected safety behaviour.

---

## 3. Memory and temporary-file observations

- Browser JS heap stayed between approximately 11 MB and 24 MB across the
  measured browser scenarios. The headless browser did not show uncontrolled
  growth.
- The APOS API working set was approximately 122.8 MB before the concurrent
  test and 142.4 MB after it. This is a coarse Windows process measurement, not
  a heap profile.
- Temporary `apos-conv-out-*` / `apos-sec-out-*` directories were 4 before and
  4 after the final scenarios; no new directories accumulated after successful
  downloads.
- The API restart orphan sweep removed 12 directories older than the one-hour
  cutoff and preserved 16 newer directories. After subsequent test runs, the
  remaining output directories were reduced to 4 recent, active-window entries.
  The cleanup threshold is intentional to avoid racing an active job.
- No stale job results were exposed: download tokens are single-use and expire
  after 600 seconds.

Not measured:

- Long-duration memory leakage over hours.
- Backend heap allocation by individual parser.
- Container memory limits, because no production container configuration
  exists.
- Real mobile device memory pressure.

---

## 4. Product limits exercised

The tests intentionally used existing limits rather than raising them:

| Limit | Value | Exercise |
| --- | ---: | --- |
| Compare pages | 100 | 100-page pair |
| PDF to JSON pages | 300 | 300-page PDF |
| OCR pages | 25 | 25-page PDF |
| Batch files | 20 | 20-image batch |
| Local-service pages | 300 | Not exceeded |
| Local-service upload | 50 MB | Large fixtures are below it |
| Local-service timeout | 120 s | No timeout |
| API rate limit | 20/60 s | Six concurrent jobs stayed below it |

No product limit was increased for the audit.

---

## 5. Performance findings

| Finding | Assessment |
| --- | --- |
| 100-page comparison is the slowest browser scenario | Expected: 100 pages are rendered, diffed and encoded. 35.6 s is within the 100-page cap; an earlier run on the same machine measured 22.6 s, so run-to-run load matters. |
| 20-image batch is fast | 3.0 s for 20 small images; ZIP is valid. |
| 300-page JSON is fast | 4.1 s for text extraction; JSON size stays bounded. |
| 25-page OCR is practical | 17.2 s on this machine; output is 5.2 MB. |
| 1,001-row XLSX produces 41 pages | Expected table pagination; 6.8 s. |
| Six concurrent API jobs queue | Bounded by two-job semaphore; all completed. |
| Build contains large lazy chunks | `markdown-to-pdf` ~1.83 MB and PDF.js worker ~1.27 MB; lazy-loaded tool assets, not initial page payload. Monitor in Phase 10. |
| No temp-directory growth | Before/after counts equal; orphan sweep works. |

No memory leak, runaway queue, worker failure or API saturation was observed in
the measured run. A longer soak test remains unverified.

---

## 6. Recommendation

Keep the existing limits. Do not raise the 20-file batch, 100-page compare,
300-page JSON, 25-page OCR or 300-page local-service caps without new measured
evidence. Phase 10 should add production resource limits, monitoring and a
longer soak test at the deployed concurrency configuration.
