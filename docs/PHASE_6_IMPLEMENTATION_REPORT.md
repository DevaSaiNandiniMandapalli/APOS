# APOS Phase 6 Implementation Report

**Date:** 22 November 2026
**Phase:** 6 - PDF Security, Repair, Optimization and OCR
**Status:** Complete for all seven eligible tools.
**Baseline:** Phase 5 preserved (18 Available, 1 Conditional, 24 Planned).

---

## 1. Scope delivered

| Tool | ID | Studio | Mode | Status |
| --- | --- | --- | --- | --- |
| Protect PDF | `protect-pdf` | PDF Security & Signature | Local APOS service | **Available** |
| Unlock PDF | `unlock-pdf` | PDF Security & Signature | Local APOS service | **Available** |
| Sign PDF | `sign-pdf` | PDF Security & Signature | Local APOS service | **Available** |
| Repair PDF | `repair-pdf` | PDF Repair & Optimization | Local APOS service | **Available** |
| Optimize PDF | `optimize-pdf` | PDF Repair & Optimization | Local APOS service | **Available** |
| Flatten PDF | `flatten-pdf` | PDF Repair & Optimization | Local APOS service | **Available** |
| OCR PDF | `ocr-pdf` | OCR & Scanning | Browser-local | **Available** |

Final directory totals:

- **25 Available** (6 Phase 3 + 6 Phase 4 + 6 Phase 5 + 7 Phase 6).
- **1 Conditional** - Office to PDF; LibreOffice is still absent.
- **17 Planned**.
- **43 total tools and 15 studios**, unchanged.

---

## 2. Architecture

### Browser-local

```text
apps/apos-web/src/core/ocr/ocr-engine.ts
apps/apos-web/src/core/ocr/language-registry.ts
apps/apos-web/src/features/pdf-ocr/OcrPdfTool.tsx
apps/apos-web/public/tesseract/worker.min.js
apps/apos-web/public/tesseract/core.js
apps/apos-web/public/tesseract/eng.traineddata.gz
```

PDF.js renders pages; Tesseract.js recognizes text in a Web Worker; pdf-lib
creates the visual page image and invisible line-level text layer. Assets and
language data are loaded from the APOS origin, not a CDN.

### Local APOS service

```text
apps/apos-api/app/security/__init__.py
apps/apos-api/app/security/pdf_ops.py
apps/apos-api/app/security/signing.py
apps/apos-api/app/security/router.py
apps/apos-api/app/main.py
```

`pdf_ops.py` implements Protect, Unlock, Repair, Optimize and Flatten with
pypdf. `signing.py` implements PKCS#12 inspection, pyHanko signing and
signature validation. `router.py` exposes bounded `/api/security/*` endpoints,
single-use job downloads, rate limiting, temporary workspaces and validation.

### Web integration

```text
apps/apos-web/src/core/security/security-client.ts
apps/apos-web/src/core/security/security-types.ts
apps/apos-web/src/components/security/SecurityComponents.tsx
apps/apos-web/src/features/pdf-security/ProtectPdfTool.tsx
apps/apos-web/src/features/pdf-security/UnlockPdfTool.tsx
apps/apos-web/src/features/pdf-security/SignPdfTool.tsx
apps/apos-web/src/features/pdf-security/PdfSecurityWorkspace.tsx
apps/apos-web/src/features/pdf-security/ids.ts
apps/apos-web/src/features/pdf-repair/RepairPdfTool.tsx
apps/apos-web/src/features/pdf-repair/OptimizePdfTool.tsx
apps/apos-web/src/features/pdf-repair/FlattenPdfTool.tsx
apps/apos-web/src/features/pdf-repair/PdfRepairWorkspace.tsx
apps/apos-web/src/features/pdf-repair/ids.ts
apps/apos-web/src/features/pdf-ocr/PdfOcrWorkspace.tsx
apps/apos-web/src/features/pdf-ocr/ids.ts
apps/apos-web/src/pages/ToolDetail.tsx
apps/apos-web/src/lib/tools.ts
```

The seven existing tool IDs and studio assignments are reused. No duplicate
tools or studios were introduced.

---

## 3. Processing modes and disclosure

- Protect, Unlock, Sign, Repair, Optimize and Flatten use the APOS service on
  `127.0.0.1`; each workspace displays a **Local APOS service** badge and
  explains that no internet upload occurs.
- OCR displays **Browser-local** and states that the document stays in the tab.
- The original file is never overwritten. Outputs are new files.
- Security downloads are single-use and expire. OCR outputs are browser object
  URLs that are revoked on reset/unmount.

---

## 4. Dependencies added or activated

| Dependency | Version | License | Use |
| --- | --- | --- | --- |
| pypdf | 7.1.1 | BSD-3-Clause | AES-256, decryption, repair, optimization, flattening |
| pyHanko | 0.38.2 | MIT | PKCS#7 signing and validation |
| cryptography | 50.0.2 | Apache-2.0 OR BSD-3-Clause | PKCS#12 and certificate handling |
| tesseract.js | 7.0.0 | Apache-2.0 | Browser OCR engine |
| tesseract.js-core | 7.0.0 | Apache-2.0 | Local WASM core |
| @tesseract.js-data/eng | 1.0.0 | MIT package; Apache-2.0 tessdata | English OCR data |
| pdf-lib | 1.17.1 | MIT | Searchable PDF output |
| pdfjs-dist | 6.5.438 | Apache-2.0 | Page rendering for OCR |

No PyMuPDF, MuPDF, pdf2docx, Ghostscript, Poppler, AGPL/GPL engine, qpdf CLI,
pdfcpu CLI or external conversion/OCR API was added. The existing PDF Toolkit
HTTP API remains unused.

---

## 5. Real outputs produced

All paths are under `.apos/output/phase6/`.

| Output | Observation |
| --- | --- |
| `browser-protected.pdf` | AESV3/R6, 256-bit, blank password rejected, user password opens 3 pages |
| `browser-unlocked.pdf` | Encryption removed; 3 pages; report text preserved |
| `browser-signed.pdf` | One embedded PKCS#7 signature; intact; untrusted self-signed certificate |
| `browser-repaired.pdf` | Damaged `startxref` recovered; 3 pages before and after |
| `browser-optimized.pdf` | 3 pages; 11,353 bytes output; actual growth reported |
| `browser-flattened.pdf` | 0 form fields remain; text `Alice Example` preserved |
| `browser-searchable.pdf` | 1 page; extractable text layer |
| `browser-searchable-pdf.pdf` | 2 pages; page order and both text layers preserved |

Independent reopening used pypdf for structure/page counts and pyHanko for
signature validation. See `PHASE_6_TEST_REPORT.md`.

---

## 6. Test summary

| Suite | Result |
| --- | --- |
| API/pytest (all) | **30/30** |
| Phase 6 security tests | **12/12** |
| Phase 6 browser E2E + responsive | **121/121** |
| OCR responsive/tool matrix | **63/63** |
| Phase 3 E2E | **138/138** |
| Phase 3 security | **3/3** |
| Phase 4 E2E | **175/175** |
| Phase 4 security | **13/13** |
| Phase 5 E2E | **152/152** |
| Phase 5 security | **24/24** |
| Unit | **57/57** |
| Verify | **214/215, 0 failed, 1 N/A** |
| Typecheck | Pass |
| Production build | Pass |

Evidence: `docs/verification/phase6-tools-results.json`,
`docs/verification/phase6-performance.json` and the Phase 3-5 result files.

---

## 7. Honest limitations

- PDF permission flags are advisory, not enforced DRM.
- Repair rebuilds PDF structure; it does not recover deleted content or
  corrupted embedded images.
- Lossy image optimization (downsampling/JPEG quality) is not enabled.
- Flattening supports AcroForm text/button/choice fields only; other field
  types are rejected rather than silently destroyed. Non-widget annotations are
  preserved and reported. Rasterization is not enabled.
- Signing has no timestamp authority, OCSP/CRL online validation, PAdES-LT/LTA
  profile, or organization PKI integration. Trust follows the local trust store.
- OCR supports English only, PDF/PNG/JPEG input, up to 25 pages per run and
  25 MB; TIFF is rejected. OCR output is rasterized with an invisible text
  layer, so original vectors and prior text layers are not preserved.
- OCR cancellation is cooperative between page operations; a Tesseract
  recognition already in progress finishes before cancellation takes effect.
- HTTPS, production CSP and OS-level secure deletion are deployment items, not
  Phase 6 claims.

---

## 8. Stop condition

Phase 6 is complete. Phase 7 has **not** started.

**Awaiting explicit approval before Phase 7.**
