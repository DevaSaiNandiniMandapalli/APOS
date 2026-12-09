# Phase 8 Dependency and License Audit

**Date:** 22 November 2026
**Scope:** AI, Automation, Utility and Developer Studios.

---

## 1. New dependencies

**None.** Phase 8 uses the existing audited stack.

| Dependency | Version | License | Phase 8 use |
| --- | --- | --- | --- |
| PDF.js | 6.5.438 | Apache-2.0 | Summarize PDF text, Compare rendering, PDF to JSON |
| pdf-lib | 1.17.1 | MIT | Workflow, Compare report, text-to-PDF |
| fflate | 0.8.3 | MIT | DOCX text unzip, batch/compare ZIP |
| pypdf | 7.1.1 | BSD-3-Clause | PDF Inspector |
| React / Vite / TypeScript | workspace | MIT / MIT / Apache-2.0 | UI |

No AI model, provider SDK, translation library, NLP package, shell bridge or
new database was added.

---

## 2. AI provider decision

- No external AI SDK is installed.
- Summarize Document uses an APOS extractive algorithm and PDF.js/fflate.
- Translate Document remains Planned because no approved provider/model exists.
- No API keys or provider endpoints are configured.

This avoids an unapproved data-transfer dependency and keeps the default APOS
build local-first.

---

## 3. Licensing

All reused dependencies are permissive:

- PDF.js — Apache-2.0.
- pdf-lib — MIT.
- fflate — MIT.
- pypdf — BSD-3-Clause.

No AGPL/GPL engine, PyMuPDF, MuPDF, Ghostscript or Poppler is added. No
LibreOffice license decision changes; Office to PDF remains Conditional.

---

## 4. Vulnerability checks

Final Phase 8 environment:

- `npm audit --omit=dev`: **0 vulnerabilities**.
- `pip check`: **No broken requirements found**.
- Production build: pass.
- No new HTTP client or external provider credentials.

A fresh `pip-audit` database run remains a release-time task.

---

## 5. Transitive and platform considerations

- PDF.js and pdf-lib are already bundled from Phases 3–7.
- fflate is already used by the PDF-to-images and image batch flows.
- pypdf is already a pinned API dependency.
- Browser APIs used: Canvas, DOMParser, File/TextEncoder, Clipboard,
  `fetch`/XHR to the same origin.
- No new binary, WASM model, native library or service is required.

---

## 6. Remaining license questions

- If Translate Document is enabled later, the provider's terms, data-retention
  policy and output ownership must be reviewed before any credential is added.
- No such provider is part of Phase 8.
