# APOS Phase 6 Test Report

**Date:** 22 November 2026
**Scope:** Protect, Unlock, Sign, Repair, Optimize, Flatten and OCR.
**Evidence:** `docs/verification/phase6-tools-results.json`,
`docs/verification/phase6-performance.json`, pytest output.

---

## 1. Test environment

- Windows desktop.
- Node v24.21.0.
- Python 3.12.10 in `apps/apos-api/.venv`.
- pypdf 7.1.1; pyHanko 0.38.2; cryptography 50.0.2.
- Tesseract.js 7.0.0; tesseract.js-core 7.0.0.
- Microsoft Edge via Playwright.
- APOS web `http://127.0.0.1:5173`; API `http://127.0.0.1:8000`.

---

## 2. Fixtures

Created by:

```text
scripts/verification/create-phase4-fixtures.mjs
scripts/verification/create-phase6-fixtures.mjs
scripts/verification/create-phase6-cert.py
```

| Fixture | Purpose |
| --- | --- |
| `phase4-report.pdf` | 3-page text PDF used for protect/unlock/sign/optimize |
| `phase6-form.pdf` | 1-page AcroForm with text field and checkbox |
| `phase6-damaged-xref.pdf` | 3-page PDF with `startxref 999999` |
| `phase6-unrecoverable.pdf` | Invalid PDF object graph |
| `phase6-test.pfx` | Self-signed PKCS#12, password `testpass` |
| `phase6-expired.pfx` | Expired self-signed PKCS#12 |
| `phase6-scan.png` | Image-only OCR fixture, "APOS OCR TEST 2026" |
| `phase6-scan.pdf` | Same scan as a one-page image PDF |
| `phase6-scan-2page.pdf` | Two-page image-only OCR fixture |

The test certificate is for verification only and must not be used in
production.

---

## 3. API/pytest

Command:

```text
npm run test:api
```

Result: **30 passed**, 6 warnings, 0 failed.

Phase 6-specific tests: **12**, covering:

1. Security capabilities and honest feature flags.
2. Protect → unlock round trip.
3. Unlock rejects unencrypted input.
4. Repair damaged xref; unrecoverable input rejected.
5. Optimize actual bytes; unsupported profile rejected.
6. Flatten forms; no-form input rejected.
7. Non-widget annotation preservation.
8. Certificate inspection, signing, verification, tamper detection.
9. Expired certificate warning.
10. Wrong certificate password.
11. Protect rejects already-encrypted input.
12. Password material absent from logs.

Independent checks include pypdf AES dictionary inspection, decrypt results,
page counts, fields, pyHanko signature status and single-use download tokens.
The protect/unlock round trip also verifies owner-password access and
`passwordType: "owner"`.

---

## 4. Phase 6 browser E2E

Command:

```text
node scripts/verification/phase6-tools-check.mjs
```

Result: **121/121 passed**, 0 failed (Microsoft Edge).

Coverage:

- Protect: AES-256 disclosure, password clearing, encrypted output, blank/wrong
  password rejection, user password opens 3 pages, source unchanged, no
  storage/URL leakage, no external request, no console error.
- Unlock: encryption removed, page text preserved, disclosure/no external/no
  console error.
- Sign: certificate identity/self-signed status, cryptographic signature intact,
  trust false for self-signed, signature field present, no password storage,
  UI verification, no external/no console error.
- Repair: 3 → 3 pages reported, output reopens, no external/no console error.
- Optimize: 3 pages preserved, output bytes measured, real size outcome
  displayed, no external/no console error.
- Flatten: fields removed, visible `Alice Example` preserved, no external/no
  console error.
- OCR image: rasterized/searchable disclosure, 1 page, pypdf-extracted text,
  local assets only, no security/conversion API, no external/no console error.
- OCR 2-page PDF: 2 pages, both text layers extracted in order, local assets,
  no external/no console error.
- Responsive: 7 tools × 9 viewports = 63/63 no horizontal overflow and mobile
  file picker present at 360-430 px.
- Themes: 7 tools × 2 themes = 14/14 light/dark class applied.

Screenshots were not required for Phase 6; measurements and downloaded files
are retained under `.apos/output/phase6/`.

---

## 5. Regression suites

| Suite | Command | Result |
| --- | --- | --- |
| Unit | `npm run test:unit` | **57/57** |
| Verify | `npm run verify` | **214/215, 0 failed, 1 N/A** |
| Phase 3 E2E | `npm run test:tools` | **138/138** |
| Phase 3 security | `npm run test:security` | **3/3** |
| Phase 4 E2E | `npm run test:conversion` | **175/175** |
| Phase 4 security | `npm run test:conversion:security` | **13/13** |
| Phase 5 E2E | `npm run test:editor` | **152/152** |
| Phase 5 security | `npm run test:editor:security` | **24/24** |
| Typecheck | `npm run typecheck` | Pass |
| Build | `npm run build` | Pass |

Office to PDF remained Conditional and its disabled state was re-checked in the
Phase 4 suite.

---

## 6. Independently reopened outputs

| Output | Independent observation |
| --- | --- |
| `browser-protected.pdf` | encrypted; V5/R6/AESV3; blank rejected; user password opens 3 pages |
| `browser-unlocked.pdf` | not encrypted; 3 pages; report text present |
| `browser-signed.pdf` | 1 signature; pyHanko intact/valid; untrusted self-signed; SHA-256/RSA |
| `browser-repaired.pdf` | 3 pages |
| `browser-optimized.pdf` | 3 pages; 11,353 bytes |
| `browser-flattened.pdf` | 0 fields; `Alice Example` present |
| `browser-searchable.pdf` | 1 page; 65 characters extracted |
| `browser-searchable-pdf.pdf` | 2 pages; both OCR lines extracted |

---

## 7. Test gaps

- No stress test at the full 25-page OCR limit or 50 MB security limit.
- No real iOS/Android hardware test.
- No public CA certificate chain; trust testing used a self-signed and an
  expired self-signed certificate.
- No timestamp-authority or revocation-endpoint integration to test.
- No lossy optimization path because it is intentionally unavailable.
- OCR recognition accuracy on skewed/low-quality scans is not benchmarked.
- OCR cancellation was exercised by code path review, not by an automated
  timing-sensitive interruption test.

These gaps are stated rather than hidden. They do not invalidate the seven
Available statuses for the implemented, tested scope.
