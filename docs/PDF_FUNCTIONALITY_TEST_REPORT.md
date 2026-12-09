# APOS — PDF Functionality Test Report

**Date:** 22 November 2026
**Fixtures:** generated test PDFs in `.apos/fixtures`
**Principle:** no real user document was opened or processed.

## 1. Summary

| Suite | Result |
| --- | --- |
| S-PDF API + converter | 11 passed, 0 failed, 1 blocked |
| PDF Master API | 21 passed, 0 failed, 1 blocked (20 tool operations plus the upload check) |
| PDF Toolkit API | 6 passed, 0 failed |
| **Server/API total** | **38 passed, 0 failed, 2 blocked** |
| Parchment browser | **7/7 passed** (4 PDF operations + library/analytics checks) |

The two blocked API operations are expected environment gaps:

1. S-PDF Word→PDF — LibreOffice is not installed (HTTP 503).
2. PDF Master Compress — Ghostscript is not installed (HTTP 422).

No failure was hidden or converted into a pass. The PDF Master report also notes
5 interactive operations that were not exercised, and OffPDF has 0 runnable
operations because the Rust/Tauri build is unavailable.

Raw reports:

- `docs/verification/pdf-smoke-results.json`
- `docs/verification/parchment-browser-results.json`

## 2. Test fixtures

| File | Purpose |
| --- | --- |
| `.apos/fixtures/sample-3page.pdf` | 3-page generated PDF |
| `.apos/fixtures/sample-2page.pdf` | 2-page generated PDF |
| `.apos/fixtures/sample-protected.pdf` | Password-protected generated PDF (`apos-test-123`) |
| `.apos/fixtures/sample.png` | Image input |

Outputs are written under `.apos/output/` and `.apos/fixtures/out/`; they are
test artifacts, not user documents.

## 3. S-PDF (Express API on 4000, converter on 8001)

| Operation | Result | Detail |
| --- | --- | --- |
| PDF info | Pass | 3 pages reported (22 ms) |
| Organize / extract | Pass | 2-page PDF, 1,345 bytes |
| Split | Pass | ZIP archive, ~2.2 KB |
| Watermark | Pass | PDF, 2,648 bytes |
| Page numbers | Pass | PDF, 2,386 bytes |
| Images to PDF | Pass | PDF, 6,341 bytes |
| Read page content | Pass | 3 content objects |
| Edit / annotate | Pass | PDF, ~2.0 KB |
| PDF to Word | Pass | DOCX, 37,122 bytes (pdf2docx + PyMuPDF) |
| PDF to images | Pass | ZIP, 30,721 bytes |
| Compress | Pass | PDF, 1,625 bytes |
| Word to PDF | **Blocked** | HTTP 503; LibreOffice missing |

The converter operations are AGPL-tainted. They are research evidence, not an
approved APOS engine.

## 4. PDF Master (FastAPI on 5176)

| Operation | Result | Detail |
| --- | --- | --- |
| Upload | Pass | 2 files registered |
| Merge | Pass | 1 PDF |
| Split | Pass | 3 PDFs |
| Remove pages | Pass | 1 PDF |
| Organize pages | Pass | 1 PDF |
| Rotate | Pass | 1 PDF |
| Compress | **Blocked** | Ghostscript missing |
| Repair | Pass | 1 PDF |
| PDF to images | Pass | 1 ZIP |
| PDF to text | Pass | 1 TXT |
| PDF to Markdown | Pass | 1 MD (~8 s) |
| PDF to Word | Pass | 1 DOCX |
| PDF to Excel | Pass | 1 XLSX |
| PDF to PowerPoint | Pass | 1 PPTX |
| Page numbers | Pass | 1 PDF |
| Watermark | Pass | 1 PDF |
| Metadata | Pass | 1 PDF |
| Flatten | Pass | 1 PDF |
| Compare | Pass | 1 diff PDF |
| Protect | Pass | 1 PDF (password) |
| Unlock | Pass | 1 PDF with known password |
| Images to PDF | Pass | 1 PDF |

Not exercised (interactive/asset-dependent): extract_images (fixture has no
images), crop, edit, sign, redact. Not available: OCR (Tesseract), Office/HTML
(LibreOffice), PDF/A (Ghostscript).

## 5. PDF Toolkit (Go binary on 5177)

| Operation | Result | Detail |
| --- | --- | --- |
| Merge | Pass | 2 PDFs merged |
| Split | Pass | ZIP of pages |
| Compress | Pass | PDF |
| Protect | Pass | PDF with password |
| Unprotect | Pass | PDF with known password |
| Rotate / reorder | Pass | Edited PDF |

The initial rotate test failed because it used 0-based `sourcePage`; the engine
expects 1-based page numbers. The test was corrected, not the engine.

## 6. Parchment (browser, Playwright + Edge)

| Operation | Result | Detail |
| --- | --- | --- |
| pdf-lib availability | Pass | Client-side library loaded |
| Merge | Pass | 2 PDFs → 5-page PDF, 2,262 bytes |
| Extract | Pass | pages 1,3 → 2-page PDF, 1,345 bytes |
| Rotate | Pass | PDF downloaded, 1,629 bytes |
| Password protect | Pass | PDF downloaded, 2,687 bytes |
| GoatCounter contact | Pass (blocked) | 4 script attempts blocked by CSP, 0 successful responses |
| External dependencies recorded | Pass | 18 requests, 9 responses; CDNs documented |

Parchment's Unlock and Compress were not exercised. Its Protect uses legacy
RC4-128; Unlock/Compress may rasterize and lose text. Those limitations are
documented in `docs/repository-inventory/parchment.md`.

## 7. OffPDF

- Frontend: 200 on `127.0.0.1:1420`.
- PDF operations: **0 tested**.
- Reason: `npm run tauri:dev` fails with
  `cargo metadata: program not found`. Every operation is a Rust IPC command.
- Do not claim OffPDF functionality is working.

## 8. What the tests prove

- The server apps install, build, start, and process generated PDFs.
- 38 API/engine operations produce real outputs (PDF, DOCX, XLSX, PPTX, MD, TXT,
  ZIP, images).
- Four Parchment operations run entirely in the browser.
- Missing native engines fail explicitly with HTTP errors or documented blocks;
  they do not silently return fake success.
- 5 PDF Master interactive tools and 12 Parchment tools remain unverified and are
  labelled as such in the repository inventory.

## 9. What they do not prove

- They do not prove parity with the upstream UIs for every option.
- They do not test malicious/corrupt PDFs, archive bombs, or resource exhaustion.
- They do not test large batches or concurrent jobs.
- They do not test real iPhone/Android browsers.
- They do not test OCR, Office conversion, or PDF/A because the required engines
  are absent.
- They do not establish that any upstream engine is legally cleared for APOS
  distribution.

## 10. Commands

```powershell
npm run test:pdf        # server/API suite
npm run verify:browser  # Parchment browser suite + APOS responsive checks
```

Both commands exit non-zero on an unexpected failure. A documented missing
native binary is recorded as `blocked`, not `failed`.
