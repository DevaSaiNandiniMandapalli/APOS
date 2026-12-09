# APOS P1.5 - Test Report

**Date:** 25 November 2026  
**Scope:** Document Passport fingerprinting, export/import and verification  
**Environment:** Windows, Node 24, Python 3.12, Edge/Chromium, local Docker `http://127.0.0.1:8080`  
**Result:** All P1.5 checks passed; P1.4 and all earlier suites passed.

---

## 1. Summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **124/124** |
| Passport unit tests | **10/10** |
| API tests (all) | **75/75** |
| Passport API tests | **3/3** |
| P1.5 browser E2E on Docker | **18/18** |
| P1.4 Redact E2E on Docker | **57/57** |
| P1.1 page-ops E2E on Docker | **23/23** |
| P1.2 Compress E2E on Docker | **24/24** |
| P1.3 Forms E2E on Docker | **64/64** |
| Phase 3 PDF tools | **138/138** |
| Phase 4 conversion | **175/175** |
| Phase 5 editor/organizer | **152/152** |
| Phase 6 security/repair/OCR | **121/121** |
| Phase 7 image/document/Office | **139/139** |
| Phase 8 automation/developer | **123/123** |
| Docker health and passport API smoke | **PASS** |
| Live APOS | **HTTP 200, unchanged** |
| Authoritative backup | **PASS - 79 artifacts / 184 checks** |

---

## 2. Commands

```powershell
npm run typecheck
npm run build
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -q

$env:APOS_BASE_URL='http://127.0.0.1:8080'
npm run test:document-passport
npm run test:redact-pdf
npm run test:page-ops
npm run test:compress-pdf
npm run test:pdf-forms
```

Broader Phase 3-8 regressions used the isolated 5178 dev server / 8002 API because host port 8000 remained occupied by an unrelated service.

---

## 3. Passport unit tests

File: `apps/apos-web/src/core/passport/document-passport.test.ts`

| Test | Result |
| --- | --- |
| SHA-256 matches Node's independent implementation | PASS |
| PDF/PNG/DOCX/XLSX/PPTX signature detection | PASS |
| TXT/Markdown extension fallback | PASS |
| Reproducible PDF passport with page count/metadata | PASS |
| Non-PDF fingerprint without invented page count | PASS |
| Empty/oversized input rejection | PASS |
| Same-byte verification match | PASS |
| Modified-byte verification mismatch | PASS |
| JSON round-trip preserves fingerprint | PASS |
| Malformed/tampered passport rejection and safe filename | PASS |

Result: **10/10 passed**; full unit suite **124/124**.

---

## 4. Passport API tests

File: `apps/apos-api/tests/test_passport_ops.py`

| Test | Result |
| --- | --- |
| Capabilities expose SHA-256 identity and not-evaluated authenticity | PASS |
| Matching and modified-document mismatch | PASS |
| Malformed/tampered/invalid-hash passport rejection | PASS |

Result: **3/3 passed**; full API suite **75/75**.

### Docker API smoke

```text
GET  /api/passport/capabilities -> 200
POST /api/passport/verify same document -> 200 match
POST /api/passport/verify different document -> 200 mismatch
POST /api/passport/verify tampered authenticity claim -> 422 invalid-options
```

---

## 5. Browser E2E

Script: `scripts/verification/p1_5-passport-check.mjs`  
Target: `http://127.0.0.1:8080`  
Report: `docs/verification/p1_5-passport-results.json`

| Check | Result |
| --- | --- |
| Document Passport route | PASS |
| Schema, SHA-256, size, page count and title | PASS |
| Download filename `p1_4-text-passport.json` | PASS |
| Source SHA-256 unchanged | PASS |
| Same document verifies | PASS |
| JSON export/import and same-document match | PASS |
| Modified/different document mismatch | PASS |
| Authenticity remains not evaluated on mismatch | PASS |
| Malformed JSON rejected | PASS |
| Tampered `authenticity: verified` claim rejected | PASS |
| Non-PDF TXT passport has no invented page count | PASS |
| Mobile 390 px no overflow | PASS |
| No external requests | PASS |
| No console errors | PASS |

Result: **18/18 passed, 0 failed** on Docker.

The exported passport from the E2E run confirmed:

```text
passportVersion: 1.0
pageCount: 2
title: APOS-SECRET-TITLE-9137
sha256: 1dc0f0aed312d9f6… (matches source)
authenticity: not-evaluated
signature: not-present
```

---

## 6. P1.4 and earlier regressions

| Suite | Result |
| --- | ---: |
| P1.4 Secure Redact PDF | 57/57 |
| P1.1 page operations | 23/23 |
| P1.2 Compress PDF | 24/24 |
| P1.3 PDF Forms | 64/64 |
| Phase 3 PDF tools | 138/138 |
| Phase 4 conversion | 175/175 |
| Phase 5 editor/organizer | 152/152 |
| Phase 6 security/repair/OCR | 121/121 |
| Phase 7 image/document/Office | 139/139 |
| Phase 8 automation/developer | 123/123 |

No regressions were observed.

---

## 7. Docker and preservation

| Check | Result |
| --- | --- |
| Docker images rebuilt as `p1.5-local` | PASS |
| `apos-web-1` / `apos-api-1` healthy | PASS |
| `/api/health` | 200, API version 0.6.0 |
| `/api/passport/capabilities` | 200 |
| API port 8000 published? | No - internal only |
| Live APOS | 200; normalized homepage unchanged |
| Live `llms.txt` | matches backup |
| Authoritative backup | PASS - 79 artifacts / 184 checks |
| Root `.git` / `LICENSE` / `THIRD-PARTY-NOTICES.md` | Absent |
| DNS/Cloudflare/TLS/public deployment | Unchanged |
| AI integration | None |
| Acquired repositories | Unmodified |

---

## 8. Tool counts

| Item | Before P1.5 | After P1.5 |
| --- | ---: | ---: |
| Tools | 50 | **51** |
| Available | 48 | **49** |
| Conditional | 1 | **1** |
| Planned | 1 | **1** |

Document Passport was marked `testStatus: "verified"` only after Docker E2E and API verification.

---

## 9. Known limitations

- Byte identity only; no authorship or legal authenticity claim.
- Unsigned passport; no private-key architecture.
- Passport JSON may contain PDF metadata; review before sharing.
- Encrypted PDFs have no page metadata.
- Office/images are fingerprinted without deep parsing.
- No timestamp authority, registry, revocation or signed passport.
- No external verification service.

---

## 10. Conclusion

Document Passport creates reproducible SHA-256 identity records, exports/imports JSON safely, verifies matches and mismatches, rejects malformed/tampered schema claims, and states authenticity honestly as not evaluated. It is browser-local by default, with an optional local API parity endpoint. All previous APOS suites remain green. P1.5 is complete.
