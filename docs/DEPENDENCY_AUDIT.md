# APOS — Dependency Audit

**Date:** 22 November 2026
**Scope:** installed dependencies only; no upgrades were applied.

## 1. Installed dependency counts

| Project | Ecosystem | Installed | Audit result |
| --- | --- | ---: | --- |
| APOS | npm workspace | 143 prod / 175 dev / 94 optional (Phase 4 added markdown-it, pdfmake, react-markdown, remark-gfm) | 0 vulnerabilities (`npm audit --omit=dev`) |
| APOS API | Python venv | FastAPI, Uvicorn, pypdf, pdfplumber, python-docx, openpyxl, python-pptx, Pillow | `pip check`: no broken requirements |
| OffPDF | npm | 116 packages | 2 moderate advisories |
| OffPDF | Cargo (not installed) | 596 lock entries | Phase 2 metadata audit: 588 permissive / 8 weak / 0 strong / 0 unresolved |
| S-PDF | npm workspace | 382 packages | 10 advisories: 1 critical, 3 high, 6 moderate |
| S-PDF converter | Python venv | fastapi, pymupdf, pdf2docx, etc. | AGPL; not vuln-scanned |
| PDF Master | Python venv | 74 distributions | `pip check`: no broken requirements |
| Parchment | none | 3 CDN libraries + analytics | no lockfile/SRI coverage |
| PDF Toolkit | Go modules | 17 resolved modules | permissive; `go vet` clean |

---

## 2. npm security advisories

### APOS

`npm audit --omit=dev`: **0 vulnerabilities**.
Production dependency counts: 143 prod, 175 dev, 94 optional, 412 total after
the Phase 4 Markdown/conversion packages.

### OffPDF

`npm audit --omit=dev`: **2 moderate**.

| Package | Severity | Direct | Advisory |
| --- | --- | --- | --- |
| react-router-dom / react-router | moderate | yes (react-router-dom) | Open redirect via backslash in `<Link>`/`useNavigate`; constructor injection in SSR hydration. Upstream range `<7.18.0`; OffPDF uses 6.28. |

OffPDF is a desktop app without an SSR hydration path, so the practical exposure
is lower than a server-rendered router, but the advisory remains. Do not upgrade
without upstream coordination.

### S-PDF

`npm audit --omit=dev`: **10 vulnerabilities**.

| Package | Severity | Direct | Notes |
| --- | --- | --- | --- |
| proxy-addr | **critical** | no | IP spoofing via IPv4-mapped IPv6 trust subnet (GHSA-jqcg-44mw-7w3h). |
| body-parser | high | no | DoS via trailing bytes after compressed body (GHSA-27r3-jxmh-p828). |
| brace-expansion | high | no | CPU/stack DoS via nested brace expansion. |
| follow-redirects | high | no | Credential-header stripping bypass. |
| archiver / archiver-utils / zip-stream | moderate | yes (archiver) | Fix requires archiver 8.0.0 (semver-major). |
| glob / minimatch | moderate | no | DoS / recursion issues. |
| qs | moderate | no | Array-limit bypass and DoS. |

These are upstream dependency decisions. Upgrading `archiver` to 8.x is a
semver-major change and must be tested before adoption. In Phase 1 the API is
loopback-only, which reduces exposure but does not eliminate local risk.

---

## 3. Python checks

### APOS API

```
apps/apos-api/.venv/Scripts/python.exe -m pip check
No broken requirements found.
```

### PDF Master

```
acquisitions/pdf-master/.venv/Scripts/python.exe -m pip check
No broken requirements found.
```

Python metadata licences are covered in `docs/LICENSE_AUDIT.md`. The audit does
not scan Python packages for CVEs; no `pip-audit` database was downloaded in this
phase. Treat that as a Phase 2 task, especially for PyMuPDF, pikepdf, pdf2docx,
and ocrmypdf.

---

## 4. Go checks

```
go vet ./...
go test ./...
go build -o .apos/build/pdf-toolkit.exe ./cmd/pdf-toolkit
```

- `go vet`: clean.
- `go test`: all packages compile; **no test files** upstream.
- `go build`: pass, 20,954,112 bytes.
- `go list -m all`: 17 modules; pdfcpu v0.15.0 is the direct engine.
- Licences are permissive; see `docs/licenses/pdf-toolkit-go.md`.

---

## 5. Native prerequisites

| Binary | Required by | Status | Consequence |
| --- | --- | --- | --- |
| Rust / Cargo | OffPDF | Missing | Native build and all tools blocked |
| LibreOffice | S-PDF Word→PDF; PDF Master Office/HTML | Missing | HTTP 503 / blocked |
| Tesseract | PDF Master OCR; Parchment AI OCR | Missing | OCR unavailable |
| Ghostscript | PDF Master compress / PDF-A | Missing | HTTP 422 / blocked |
| WebView2 | OffPDF/PDF Master desktop shell | Present on typical Windows 11 (not independently exercised without Tauri) | n/a |
| Chromium/Edge | PDF Toolkit app window; tests | Present | Pass |

---

## 6. Build reproducibility notes

- OffPDF and S-PDF have `package-lock.json`; installs used the existing lockfiles.
- APOS root has `package-lock.json`; `npm install` added the missing
  `@types/node` and the Playwright dev dependency.
- PDF Master uses unpinned minimum versions in `requirements.txt`; the installed
  set is recorded in `docs/licenses/pdf-master-python.json`, not a lockfile.
- Parchment has no lockfile; CDN versions are pinned in HTML but integrity
  attributes are incomplete.
- PDF Toolkit uses `go.sum`; the portable toolchain is local under `tools/go`.

---

## 7. Security actions taken

- All services bound to `127.0.0.1`.
- No `.env` files or secrets found in the workspace/clones.
- Parchment's analytics beacon blocked by local CSP.
- Static file server rejects path traversal and adds security headers.
- APOS status API exposes only process IDs, ports, URLs, and log tails; it does
  not accept uploads.
- No document content was sent to an external service during tests.

## 8. Recommended Phase 2 work

1. Run `pip-audit` in both Python venvs with a fresh vulnerability database.
2. Decide whether to apply the S-PDF npm fixes, especially the critical
   `proxy-addr` and high `body-parser` advisories.
3. The Phase 2 Rust *metadata* licence audit is complete; still run
   `cargo deny check licenses` and a CVE audit with a real Rust toolchain before
   any OffPDF build, and resolve Poppler/x265 native licences.
4. Add dependency pinning and lockfiles for Parchment if it is reused.
5. Add an SBOM (CycloneDX or SPDX) to the release process.

## 9. Phase 6 dependency additions

| Dependency | Version | License | Scope | Decision |
| --- | --- | --- | --- | --- |
| pypdf | 7.1.1 | BSD-3-Clause | API direct | Approved |
| pyHanko | 0.38.2 | MIT | API direct | Approved |
| cryptography | 50.0.2 | Apache-2.0 OR BSD-3-Clause | API direct | Approved |
| tesseract.js | 7.0.0 | Apache-2.0 | Web direct | Approved |
| tesseract.js-core | 7.0.0 | Apache-2.0 | Web static asset | Approved |
| @tesseract.js-data/eng | 1.0.0 | MIT package; Apache-2.0 tessdata | Web direct | Approved, English only |
| pdf-lib | 1.17.1 | MIT | Web existing | Already approved |
| pdfjs-dist | 6.5.438 | Apache-2.0 | Web existing | Already approved |

PyHanko transitive dependencies added to the API venv include
`pyhanko-certvalidator` 0.33.0 (MIT), `asn1crypto` 1.5.1 (MIT), `tzlocal`
5.4.5 (MIT), `aiohttp` 3.14.5 (Apache-2.0) and supporting MIT/BSD packages.
`lxml` 6.1.3 is BSD-3-Clause and was already present.

No PyMuPDF, MuPDF, pdf2docx, Ghostscript, Poppler, AGPL/GPL engine, qpdf CLI,
pdfcpu CLI or external OCR API was added. `npm audit --omit=dev` still reports
0 vulnerabilities after installing Tesseract.js. API `pip check` is clean.
A fresh `pip-audit` database run remains a release-time task.

## 10. Phase 7 dependency additions

| Dependency | Version | License | Scope |
| --- | --- | --- | --- |
| ReportLab | 5.1.0 | BSD-3-Clause | DOCX/XLSX/PPTX PDF layout |
| python-docx | 1.2.0 | MIT | Existing, now used by Word to PDF |
| openpyxl | 3.1.5 | MIT | Existing, now used by Excel to PDF |
| python-pptx | 1.0.2 | MIT | Existing, now used by PowerPoint to PDF |

No new browser runtime package was added. Image Studio uses browser Canvas and
the already-present fflate; Extract Text uses the existing PDF.js; CSV uses the
existing pdf-lib. ReportLab is pinned in `requirements.txt`; its mandatory
transitive dependencies (Pillow and charset-normalizer) were already present.

`npm audit --omit=dev`: 0 vulnerabilities. API `pip check`: no broken
requirements. The full Phase 7 audit is in
`docs/PHASE_7_DEPENDENCY_AND_LICENSE_AUDIT.md`.
