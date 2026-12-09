# APOS P3.3 - PDF to HTML Test Report

**Date:** 27 November 2026  
**Status:** PASS WITH DOCUMENTED LIMITATIONS  
**Scope:** Browser-local PDF to HTML  
**Target:** Production Vite preview build at `http://127.0.0.1:8090`  
**Evidence:** `docs/verification/p3_3-html-results.json`

---

## 1. Results

| Suite | Result |
| --- | ---: |
| Typecheck | PASS |
| Production build | PASS |
| Unit tests | **152/152** |
| P3.3 HTML unit tests | **4/4** |
| P3.3 browser E2E | **12/12** |
| Source preservation | PASS |
| Network privacy | 0 external requests |
| Mobile layout | PASS |

## 2. E2E coverage

- Route and Available badge.
- Browser-local disclosure.
- Real PDF conversion to a 3,858-byte HTML file.
- Semantic heading, table and page sections.
- No scripts/iframes/objects/embeds/unsafe links.
- UTF-8 content.
- Source SHA-256 unchanged.
- No external request.
- Injection fixture escaped.
- Scanned PDF gives no-selectable-text guidance.
- Encrypted PDF gives password-protected error.
- Mobile 390x844 with 0 horizontal overflow.

## 3. Environment limitation

Docker Desktop failed to start on this machine during the P3.3 run. The production Vite preview server on port 8090 was used instead. The Docker `:8080` image must be refreshed when Docker Desktop is healthy.

## 4. Limitations

- Heuristic structure, not visual layout.
- Scanned pages need OCR.
- Image references only.
- No forms/comments/attachments/internal links.
- Owner acceptance pending.
