# APOS Phase 6 Performance Report

**Date:** 22 November 2026
**Environment:** Windows, Node v24.21.0, Python 3.12.10, Microsoft Edge via
Playwright, local services on `127.0.0.1`.
**Method:** Real end-to-end requests and browser downloads; timings are measured,
not estimated.

Raw data: `docs/verification/phase6-performance.json`.

---

## 1. Local-service operations

Measured from POST start through output download.

| Operation | Input | Output | End-to-end | Server time |
| --- | ---: | ---: | ---: | ---: |
| Protect (3 pages) | 8,981 B | 12,095 B | 226 ms | 100 ms |
| Unlock (3 pages) | 12,095 B | 11,319 B | 81 ms | 42 ms |
| Repair damaged xref | 8,983 B | 11,241 B | 64 ms | 29 ms |
| Optimize compact (3 pages) | 8,981 B | 11,291 B | 61 ms | 27 ms |
| Flatten form (1 page) | 3,043 B | 4,423 B | 47 ms | 27 ms |
| Sign PKCS#12 (3 pages) | 8,981 B | 17,164 B | 431 ms | 393 ms |

Observations:

- Protect and Sign are the heavier local-service operations; they include
  cryptographic work and output validation.
- Optimize output is larger than the source fixture. The measurement is reported
  as growth, not claimed as a reduction.
- Repair and flatten are small-document operations in the fixture corpus.

---

## 2. Browser-local OCR

Measured from clicking **Start OCR** through the searchable PDF download.

| Operation | Input | Output | End-to-end |
| --- | ---: | ---: | ---: |
| OCR image (1 page, 1400×500 PNG) | 37,540 B | 35,735 B | 1,495 ms |
| OCR PDF (2 pages) | 79,702 B | 286,414 B | 3,468 ms |

The 2-page PDF output is larger because each page is embedded as a PNG image at
200 DPI plus a text layer. That is the expected rasterized output model, not a
compression regression.

---

## 3. Limits with performance impact

| Limit | Value | Reason |
| --- | ---: | --- |
| Local service upload | 50 MB | Bound multipart spooling and memory |
| Local service pages | 300 | Bound parser/writer work |
| Local service timeout | 120 s | Stop runaway jobs |
| Concurrent local jobs | 2 | Bound CPU/memory |
| OCR pages | 25 | Browser memory/CPU |
| OCR input | 25 MB | Browser memory |
| OCR image side | 6,000 px | Canvas/decode memory |
| OCR render side | 5,000 px | Canvas memory |
| OCR DPI | 150/200/300 | Quality/CPU trade-off |

---

## 4. Bundle impact

Production build passed.

| Asset | Size | Gzip |
| --- | ---: | ---: |
| Initial JS | 420.15 kB | 121.16 kB |
| PDF.js selection/pdf-lib bundle | 500.15 kB | 149.79 kB |
| Markdown tool (pdfmake) | 2,013.08 kB | 885.03 kB |
| PDF.js worker | 1,271.92 kB | - |
| APOS PDF worker | 463.20 kB | - |
| CSS | 42.86 kB | 8.60 kB |
| OCR tool chunk | 33.30 kB | 13.06 kB |
| Protect tool chunk | 6.95 kB | 2.76 kB |
| Unlock tool chunk | 4.58 kB | 1.99 kB |
| Sign tool chunk | 16.89 kB | 5.07 kB |
| Repair tool chunk | 4.72 kB | 1.93 kB |
| Optimize tool chunk | 6.98 kB | 2.47 kB |
| Flatten tool chunk | 5.85 kB | 2.08 kB |

OCR WASM/language assets are served as static files outside the JS bundle:
`core.js` 3.90 MB, `eng.traineddata.gz` 2.95 MB, `worker.min.js` 111 kB. They
are loaded only on the OCR tool and are not part of the initial app payload.

Vite reports the existing Markdown/pdfmake and PDF.js chunks as larger than
500 kB. This warning predates Phase 6 and is not caused by OCR.

---

## 5. Not measured / future work

- Peak browser heap during 25-page OCR.
- Mobile device thermal throttling and iOS Safari memory behavior.
- Concurrent multi-user local-service load (the service is single-user by
  design).
- Large 50 MB / 300-page security jobs.
- Signature validation with a full public certificate chain.
- Production CDN/HTTPS transfer time.

The Phase 6 evidence covers the fixtures listed in the test report and does not
generalize to arbitrary PDF complexity.
