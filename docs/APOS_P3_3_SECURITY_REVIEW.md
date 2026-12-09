# APOS P3.3 - PDF to HTML Security Review

**Date:** 27 November 2026  
**Status:** PASS for browser-local scope; owner acceptance pending

## 1. Controls

- HTML escaping for all extracted text.
- Safe link allowlist: HTTP, HTTPS, mailto.
- Output validation rejects scripts/iframes/objects/embeds and unsafe href schemes.
- Sandboxed preview iframe (`sandbox=""`).
- Restrictive HTML CSP meta tag.
- No external CSS, scripts, fonts or images.
- No API/upload/OCR/AI path.
- 50 MB/300-page/5 MB/2M-character limits.
- Source file unchanged.
- Network E2E observed 0 external requests.

## 2. Residual risks

- HTML is heuristic and may include hidden/occluded text.
- Downloaded HTML can be edited by the user; APOS validates the generated file, not future edits.
- Image references are not secure redaction.
- Owner must review real documents.

No Critical/High security issue was identified in the generated-output path.
