# APOS P1.5 - Security Review

**Date:** 25 November 2026  
**Scope:** Document Passport  
**Status:** Reviewed and tested; browser-local primary path, optional local hash-verification API  
**Related:** `docs/APOS_P1_5_DOCUMENT_PASSPORT.md`, `docs/APOS_P1_5_TEST_REPORT.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| Browser-local fingerprinting/verification | PASS |
| External document/AI requests | NONE observed |
| Cryptographic hash | SHA-256 via Web Crypto / Python `hashlib` |
| Fingerprint reproducibility | PASS |
| Schema validation | PASS |
| Malformed/tampered passport rejection | PASS |
| Byte modification detection | PASS |
| Source-file integrity | PASS |
| Authenticity claim | **Not evaluated** - explicitly disclosed |
| Signature workflow | **Not implemented** - no private keys stored |
| Persistent passport store | None |
| Document contents in logs | None found |
| API temporary storage | Request-scoped; no output job |
| New AGPL/GPL dependency | None |
| Residual risk | Documented below |

No critical or high-severity issue was found in the P1.5 scope.

---

## 2. Security model

Document Passport answers one narrow question:

> Do the selected file bytes produce the same SHA-256 fingerprint as the passport record?

It does **not** answer:

- Who created or approved the document.
- Whether the document is legally authentic.
- Whether the passport was created by a trusted party.
- Whether the document existed at a particular time.
- Whether a different document with the same filename is legitimate.

The UI, passport JSON and documentation all state that authenticity is not evaluated and the passport is unsigned.

---

## 3. Data flow

### Browser

```text
User document
  -> local format detection
  -> SHA-256 via Web Crypto
  -> optional PDF page count/metadata via pdf-lib
  -> passport object
  -> JSON download

Passport JSON + document
  -> JSON parse
  -> schema validation
  -> SHA-256 recompute
  -> hash/size comparison
  -> match/mismatch UI
```

No document bytes leave the browser tab.

### Optional API

```text
POST /api/passport/verify (multipart document + passport JSON)
  -> loopback/private nginx
  -> 50 MB streaming cap
  -> temporary request directory
  -> Python SHA-256 + schema validation
  -> JSON identity result
  -> input directory removed
```

No output PDF, job token or persistent record is created. The document is not parsed for content.

---

## 4. Threat model and controls

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Modified document accepted | Integrity failure | Recompute SHA-256 and compare exact bytes | PASS |
| Different file with same name | False match | Name is context only; hash is primary | PASS |
| Tampered passport with fake authenticity | False trust | Schema accepts only `authenticity: not-evaluated` and `signature: not-present` | PASS |
| Malformed JSON | Crash/unsafe data | JSON parse + bounded schema validation | PASS |
| Invalid/missing SHA-256 | Verification failure | 64-hex validation | PASS |
| Oversized passport JSON | Memory abuse | 512 KB cap | PASS |
| Oversized document | Memory abuse | 100 MB browser/API cap; streamed upload | PASS |
| Hash collision | Identity fraud | SHA-256 is cryptographically strong; no claim beyond current practice | Accepted risk |
| Malicious filename | Path traversal | Safe basename/stem; temp directory | PASS |
| External upload | Privacy breach | Browser-local; API loopback-only; E2E 0 external origins | PASS |
| Document content in logs | Privacy leak | No content logging; API access logs disabled in production image | PASS |
| Metadata in passport | Privacy leak | Captured only from PDF when parseable; UI warns to review JSON | PASS (disclosed) |
| Passport replay | False trust | No trust claim; unsigned; user must establish provenance separately | Accepted risk |
| Private key compromise | Signature forgery | No keys generated or stored | N/A |
| Persistent tracking | Privacy | No store, account or analytics | PASS |

---

## 5. Input/schema controls

- Passport must be a JSON object.
- `passportVersion` must be `1.0`.
- `kind` must be `APOS Document Passport`.
- `createdAt` must parse as a date.
- Document name ≤ 1,024 chars; format ≤ 32; MIME ≤ 128.
- Size must be a non-negative integer.
- SHA-256 must be exactly 64 hex characters.
- Optional page count must be a non-negative integer.
- Optional metadata must be a string map with bounded keys/values.
- Processing must be `browser-local`, tool `document-passport`, source unmodified.
- Verification must use `sha256`, `authenticity: not-evaluated`, `signature: not-present`.
- Unsupported authenticity/signature claims are rejected.

---

## 6. Privacy and retention

- Browser path: no upload and no persistent storage.
- Local API path: temporary input only; no output job; directory removed after request.
- Passport JSON is downloaded to the user’s device, not stored by APOS.
- PDF metadata may include title/author/subject/keywords/creator/producer/dates. This is displayed and included only when the user generates a passport; the UI warns that the JSON may contain metadata.
- No document text is extracted for the passport.
- No external AI, timestamp authority or verification service is used.
- No private keys are generated or stored.

---

## 7. Dependencies

No new dependency was added.

| Dependency | License | Role |
| --- | --- | --- |
| Web Crypto SHA-256 | Platform API | Browser fingerprint |
| pdf-lib 1.17.1 | MIT | Optional PDF page/metadata |
| Python `hashlib` | PSF | Optional API fingerprint |
| FastAPI | MIT | Optional local API |

No AGPL/GPL dependency. No license file or third-party notice was created or published.

---

## 8. Verification evidence

| Check | Result |
| --- | --- |
| Fingerprint matches independent Node/Python SHA-256 | PASS |
| Same document match | PASS |
| Modified document mismatch | PASS |
| Malformed JSON rejected | PASS |
| Tampered authenticity claim rejected | PASS |
| Invalid hash rejected | PASS |
| Passport JSON round-trip | PASS |
| Source untouched | PASS |
| API match/mismatch/tampered | PASS |
| Mobile layout | PASS |
| External requests | 0 |
| Console errors | None |
| Live APOS | 200, normalized content unchanged |
| Backup | PASS - 79 artifacts / 184 checks |

---

## 9. Residual risks

1. **Hash ≠ signature.** A matching SHA-256 proves byte identity only. It does not prove who created or approved the document.
2. **No trusted timestamp.** `createdAt` is self-reported by the passport creator.
3. **Unsigned passport.** A third party can create a passport for any file; trust must come from an external channel until a signed-passport/key-management phase is approved.
4. **Metadata disclosure.** PDF metadata is included when present; users must review the JSON before sharing.
5. **Encrypted PDFs.** Fingerprinting works on bytes, but page count/metadata are not available.
6. **No registry/revocation.** Passports are standalone files.
7. **SHA-256 collision risk** is considered negligible for the product use case but not mathematically zero.
8. **Local API** is not a multi-tenant verification authority. Do not expose it directly.

---

## 10. Conclusion

P1.5 implements reproducible SHA-256 identity records, strict passport validation, byte-level verification and explicit non-claims about authenticity. It does not store private keys, does not issue signed passports and does not upload documents externally. The remaining risks are inherent in an unsigned local integrity record and are documented. P1.5 is complete.
