# APOS P1.5 - Document Passport

**Date:** 25 November 2026  
**Scope:** New APOS Vite/FastAPI repository only  
**Status:** Implemented, tested and marked **Available**  
**Live APOS:** Untouched

---

## 1. Summary

Document Passport is implemented at:

```text
Tool ID: document-passport
Route:   /tools/document-passport
Studio:  Utility Studio
Primary: browser-local Web Crypto SHA-256 + pdf-lib
API:     optional local hash-verification parity endpoint
```

The new APOS Document Passport is an **integrity and provenance record**, not a copy of the live site’s privacy/exposure scanner. It records a reproducible SHA-256 byte fingerprint, basic document information and processing context, exports a structured JSON passport, and verifies whether a selected document matches the recorded bytes.

It deliberately does **not** claim authorship or legal authenticity. The passport is unsigned in P1.5; no private keys are stored or generated.

---

## 2. Required capabilities

### 2.1 Fingerprinting

- SHA-256 over the exact file bytes using Web Crypto.
- Deterministic: the same bytes always produce the same fingerprint.
- File format detection from signatures and extension:
  - PDF
  - PNG, JPEG, WebP, GIF, BMP
  - DOCX, XLSX, PPTX, ZIP
  - TXT, Markdown, CSV, JSON
  - fallback extension/unknown
- File size and MIME type.
- PDF page count, PDF version and basic metadata when pdf-lib can parse the PDF.
- Encrypted PDFs are fingerprinted but page metadata is not claimed.
- Other formats are fingerprinted without invented page counts.

### 2.2 Integrity verification

- Recompute SHA-256 for the selected document.
- Compare with the passport fingerprint.
- Report match or mismatch.
- Report size and name context.
- Detect byte-level modification and different files.
- Do not classify a hash match as authenticity.

### 2.3 Passport generation

The JSON passport contains:

- `passportVersion` (`1.0`).
- `kind` (`APOS Document Passport`).
- `createdAt`.
- Document name, size, SHA-256, format, MIME type.
- Optional PDF page count, PDF version, encrypted flag and metadata.
- Processing mode/tool/engine and source-unmodified state.
- Verification statement: identity is SHA-256; authenticity is `not-evaluated`; signature is `not-present`.
- A plain-language note that a hash does not prove authorship.

### 2.4 Export and verification

- Download the passport as JSON.
- Import a passport JSON file.
- Validate the schema before verification.
- Reject malformed JSON, unsupported versions, invalid hashes and unsupported authenticity/signature claims.
- Verify a document against the imported passport.
- Show expected vs actual fingerprint, size and name.
- Reset the workflow.

### 2.5 Optional digital signatures

Not implemented in P1.5.

The project has no approved private-key management, key storage, certificate policy or signature UX for passports. APOS does not generate or store private keys, does not claim signed passports, and does not treat a hash as a signature. A future signed-passport phase requires explicit owner approval and a documented key-management design.

### 2.6 Privacy

- Browser-local generation and verification.
- No document upload or external AI/service request from the UI.
- No persistent passport store or account.
- The passport JSON may contain PDF metadata; the UI warns users to review it before sharing.
- No document content or hash is logged by APOS.
- The optional local API hashes the uploaded bytes in a temporary request directory and returns only verification fields; it does not create an output file or job.

---

## 3. Architecture

### Browser

```text
DocumentPassportTool
  -> ConversionDropzone (generic document)
  -> buildDocumentPassport
       -> detect format from bytes/extension
       -> SHA-256 via Web Crypto
       -> pdf-lib page count/metadata (PDF only, best-effort)
       -> structured passport object
  -> passportJsonBytes + download
  -> import passport JSON
       -> parse + schema validation
  -> verifyDocumentAgainstPassport
       -> recompute SHA-256
       -> compare hash/size
       -> match/mismatch result
```

### Optional API

```text
GET  /api/passport/capabilities
POST /api/passport/verify   multipart document + passport JSON
```

The API uses Python `hashlib.sha256`, validates the passport schema, and returns the same identity semantics. It does not claim authenticity, does not produce a job output and does not persist the document.

---

## 4. Passport schema example

```json
{
  "passportVersion": "1.0",
  "kind": "APOS Document Passport",
  "createdAt": "2026-11-25T00:00:00.000Z",
  "document": {
    "name": "contract.pdf",
    "size": 12345,
    "sha256": "…64 hex characters…",
    "format": "PDF",
    "mimeType": "application/pdf",
    "pageCount": 4,
    "pdfVersion": "1.7",
    "metadata": {
      "title": "Example"
    }
  },
  "processing": {
    "mode": "browser-local",
    "tool": "document-passport",
    "engine": "Web Crypto SHA-256 · pdf-lib",
    "sourceFileUnmodified": true
  },
  "verification": {
    "identity": "sha256",
    "authenticity": "not-evaluated",
    "signature": "not-present",
    "note": "A matching SHA-256 fingerprint proves byte identity only. It does not prove authorship, origin or legal authenticity."
  }
}
```

---

## 5. Supported formats and limits

| Format | Fingerprint | Extra passport data |
| --- | --- | --- |
| PDF | Yes | Page count, PDF version, basic metadata (best-effort) |
| PNG/JPEG/WebP/GIF/BMP | Yes | Format/MIME only |
| DOCX/XLSX/PPTX | Yes | Format/MIME only |
| ZIP | Yes | Format/MIME only |
| TXT/Markdown/CSV/JSON | Yes | Format/MIME only |
| Other files | Yes | Extension/unknown |

Limits:

- 100 MB per document (browser and local API).
- 512 KB per passport JSON.
- Passport schema version 1.0 only.
- No signed passport, key store or account.

---

## 6. File changes

### Created

| File | Purpose |
| --- | --- |
| `apps/apos-web/src/core/passport/document-passport.ts` | Fingerprinting, schema, verification and JSON helpers |
| `apps/apos-web/src/core/passport/document-passport.test.ts` | 10 unit tests |
| `apps/apos-web/src/features/utility-studio/DocumentPassportTool.tsx` | Create/export/import/verify UI |
| `apps/apos-api/app/passport/__init__.py` | API package |
| `apps/apos-api/app/passport/ops.py` | Python SHA-256/schema verification |
| `apps/apos-api/app/passport/router.py` | Optional local verification endpoint |
| `apps/apos-api/tests/test_passport_ops.py` | 3 API tests |
| `scripts/verification/p1_5-passport-check.mjs` | Browser E2E |
| `docs/APOS_P1_5_DOCUMENT_PASSPORT.md` | This document |
| `docs/APOS_P1_5_TEST_REPORT.md` | Test evidence |
| `docs/APOS_P1_5_SECURITY_REVIEW.md` | Security review |

### Modified

| File | Change |
| --- | --- |
| `apps/apos-web/src/features/utility-studio/ids.ts` | Added `document-passport` |
| `apps/apos-web/src/features/utility-studio/UtilityStudioWorkspace.tsx` | Added lazy passport route |
| `apps/apos-web/src/lib/tools.ts` | Registered and verified Document Passport |
| `apps/apos-web/src/components/ui/Icon.tsx` | Added Fingerprint icon |
| `apps/apos-api/app/main.py` | Passport router, body guard, API version 0.6.0 |
| `apps/apos-api/tests/conftest.py` | Passport rate-limit override |
| `package.json` | Added `test:document-passport` |
| `README.md` | P1.5 status and counts |

P1.4 preflight backup:
`backups/2026-11-25_p1_4-redact-preflight/source-preflight.tar.gz`
(SHA-256 `5f878ec6903fc6f28ebd24f8953491b7ccb282ab33b0cbf2b96b99e648869faa`).

P1.5 post-implementation checkpoint (new modules were added; integration files were edited after inspection):
`backups/2026-11-25_p1_5-passport-checkpoint/source-checkpoint.tar.gz`
(SHA-256 `380d7bc131ced36a84bc999db1e48c81ce3ccc84c1da4b930db17c937a66037c`).

---

## 7. Registry and counts

| Item | Before P1.5 | After P1.5 |
| --- | ---: | ---: |
| Registered tools | 50 | **51** |
| Available | 48 | **49** |
| Conditional | 1 | **1** |
| Planned | 1 | **1** |
| Document Passport | Not present | **Available / verified** |

---

## 8. Verification summary

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** |
| Unit tests (all) | **124/124** |
| Passport unit tests | **10/10** |
| API tests (all) | **75/75** |
| Passport API tests | **3/3** |
| P1.5 browser E2E on Docker `:8080` | **18/18** |
| P1.4 Redact E2E on Docker | **57/57** |
| P1.1/P1.2/P1.3 on Docker | **23/23 / 24/24 / 64/64** |
| Phase 3-8 regressions | **138/175/152/121/139/123** |
| Docker health and passport API smoke | **PASS** |
| Live APOS | **HTTP 200, unchanged** |
| Authoritative backup | **PASS - 79 artifacts / 184 checks** |

Detailed evidence: `docs/APOS_P1_5_TEST_REPORT.md`.

---

## 9. Dependencies

No new dependency was added. The browser uses Web Crypto and the existing pdf-lib. The optional API uses Python `hashlib` and existing FastAPI/temp-job infrastructure.

| Dependency | License | Role |
| --- | --- | --- |
| Web Crypto SHA-256 | Platform API | Fingerprint |
| pdf-lib 1.17.1 | MIT | PDF page count/metadata |
| FastAPI / Python `hashlib` | MIT / PSF | Optional API verification |

No AGPL/GPL dependency. No license file or third-party notice was created or published.

---

## 10. Known limitations

- A hash proves byte identity only; it does not prove authorship, approval, origin or legal authenticity.
- The passport is unsigned; no private keys, certificate lifecycle or signature workflow is implemented.
- The JSON passport may contain sensitive PDF metadata; review before sharing.
- Encrypted PDFs are fingerprinted without page metadata.
- DOCX/XLSX/PPTX/images are fingerprinted but not deeply parsed for page count or metadata.
- The passport is a local record; it is not a timestamp authority.
- A malicious holder can create a different document with the same filename or a modified passport; schema validation prevents unsupported claims but cannot establish trust.
- No persistent passport registry or revocation service exists.
- No external timestamp or signature authority is used.

---

## 11. Stop point

P1.5 is complete. P2 architecture and P3 audit/roadmap work follow under the master assignment.
