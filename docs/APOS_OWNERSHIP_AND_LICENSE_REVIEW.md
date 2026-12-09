# APOS Ownership and License Review

**Review date:** 24 November 2026  
**Scope:** Existing live APOS source, new Vite/FastAPI repository, acquired upstream projects, dependencies and distribution rights  
**Status:** Engineering and provenance review — **not legal advice**  
**Decision:** No license was assigned, changed or copied. No code was copied between implementations.

> **P0 follow-up:** see `docs/APOS_PROVENANCE_INVENTORY.md`, `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md`, `docs/APOS_ROOT_LICENSE_DECISION.md` and `docs/APOS_GIT_REPOSITORY_READINESS.md`.

---

## 1. Executive summary

| Question | Finding | Status |
| --- | --- | --- |
| Is the live APOS source licensed? | Yes — MIT, copyright “Deva Sai Nandini Mandapalli and APOS contributors” | **VERIFIED** |
| Is the new repository licensed? | No root `LICENSE`; root `package.json` says `UNLICENSED`; web package has no license field; API has no package metadata | **VERIFIED GAP** |
| Is ownership of the new repository documented? | No author, repository, copyright notice or ownership attestation found | **NOT DOCUMENTED** |
| Are the five acquired projects licensed? | All five upstream repositories carry MIT licenses | **VERIFIED** |
| Are acquired projects shipped in the new production images? | No — Dockerfiles copy only `apps/apos-web` and `apps/apos-api` | **VERIFIED** |
| Are AGPL/GPL engines in the new default stack? | No PyMuPDF, MuPDF, Ghostscript or Poppler in `apps/apos-api/requirements.txt` | **VERIFIED by dependency manifest** |
| Is the live optional backend permissive-clean? | No — `pdf2docx` pulls PyMuPDF (AGPL/commercial), and the Dockerfile installs Ghostscript (AGPL/commercial) and LibreOffice/OCRmyPDF | **VERIFIED GAP** |
| Was any code copied between live and new? | No copied-code marker found; provenance attestation still required | **NO EVIDENCE / ATTESTATION REQUIRED** |
| Can the new repository be distributed publicly today? | **No** — ownership and license are unresolved | **BLOCKED** |

**Bottom line:** the live MIT project is distributable subject to third-party notices and the optional backend’s AGPL/commercial dependencies. The new repository is currently “all rights reserved by default” because it is `UNLICENSED` with no root license. Do not add a license or distribute it until the owner confirms ownership and chooses terms.

---

## 2. Evidence reviewed

| Evidence | Path |
| --- | --- |
| Live project license | `.apos/existing-live-source-remote/LICENSE` |
| Live third-party notices | `.apos/existing-live-source-remote/THIRD-PARTY-NOTICES.md` |
| Live license review | `.apos/existing-live-source-remote/docs/LICENSE-REVIEW.md` |
| Live backend metadata | `.apos/existing-live-source-remote/backend/pyproject.toml` |
| Live backend Dockerfile | `.apos/existing-live-source-remote/backend/Dockerfile` |
| Adapted processing notice | `.apos/existing-live-source-remote/backend/apos_processing/NOTICE.md` |
| New root metadata | `package.json` |
| New web metadata | `apps/apos-web/package.json` |
| New API requirements | `apps/apos-api/requirements.txt` |
| New license audits | `docs/LICENSE_AUDIT.md`, `docs/LICENSE_COMPATIBILITY_MATRIX.md`, `docs/CONVERSION_LICENSE_AUDIT.md`, `docs/PHASE_7_DEPENDENCY_AND_LICENSE_AUDIT.md`, `docs/AGPL_DEPENDENCY_IMPACT_REPORT.md` |
| New architecture/provenance | `docs/ARCHITECTURE_OVERVIEW.md`, `docs/APOS_43_TOOL_SOURCE_MAPPING.md` |
| Acquired project licenses | `acquisitions/*/LICENSE` |
| New Dockerfiles | `deploy/docker/api.Dockerfile`, `deploy/docker/web.Dockerfile` |

No dependency was installed, upgraded or downloaded for this review. Findings are based on repository metadata and previously recorded audit data.

---

## 3. Ownership findings

### 3.1 Existing live APOS

| Item | Finding |
| --- | --- |
| Public repository | `https://github.com/DevaSaiNandiniMandapalli/APOS.git` |
| Branch/commit reviewed | `master` / `1c42d965f71f2af819c3017af76b75e765c06f17` |
| Project license | MIT |
| Copyright line | “Copyright (c) 2026 Deva Sai Nandini Mandapalli and APOS contributors” |
| Package metadata | `"license": "MIT"` |
| Repository metadata | No `author` or `repository` field in `package.json` |
| Ownership evidence | Public repository ownership and MIT copyright notice; no separate assignment/CLA document found |

The live source declares MIT and identifies the copyright holder and contributors. MIT permits use, modification and redistribution provided the copyright and permission notices are retained. That does not clear third-party dependencies or the optional AGPL/commercial backend.

### 3.2 New Vite/FastAPI repository

| Item | Finding |
| --- | --- |
| Git repository | **None** — the workspace has no `.git` directory |
| Remote | None |
| Root `package.json` | `"license": "UNLICENSED"` |
| Root `LICENSE` | **Missing** |
| Root `NOTICE` / `THIRD-PARTY-NOTICES.md` | **Missing** |
| Web package `license` | Empty/missing |
| API package metadata | No `pyproject.toml`; only `requirements.txt` and `requirements-dev.txt` |
| Author/copyright | No author, copyright or ownership statement found |
| Source history | No Git history to attribute authorship or copied code |

`UNLICENSED` in npm metadata means the package is not granted a license by that field. It does **not** mean the code is automatically MIT, public domain or free to redistribute. Without a root license or explicit ownership terms, the default legal position is that the owner retains rights and others have no distribution permission.

### 3.3 Acquired upstream projects

All five are independent Git repositories under `acquisitions/`, with their own histories and MIT licenses. They are **not** APOS modules and are not copied into the production Docker images.

| Project | Upstream | Commit | Project license | Native/dependency caveat | Shipped in new images? |
| --- | --- | --- | --- | --- | --- |
| OffPDF | `McanKul/offpdf` | `51cb4c4` | MIT | Poppler GPL, x265 GPL, libheif/libde265 LGPL in native build | **No** |
| Parchment | `dannycranmer/parchment` | `ef3f023` | MIT | CDN libraries and analytics/model terms need review | **No** |
| PDF Master | `theamir29/pdf-master` | `2f30324` | MIT | PyMuPDF AGPL/commercial, Ghostscript AGPL, MPL/LGPL mix | **No** |
| PDF Toolkit | `DavidMarsanic/pdf-toolkit` | `b21aee4` | MIT | Go dependencies reported permissive | **No** |
| S-PDF | `KibouAkari/S-PDF` | `30624b5` | MIT | Converter uses PyMuPDF AGPL/commercial | **No** |

The new Dockerfiles copy only `apps/apos-web` and `apps/apos-api/app`; `acquisitions/` is not part of either image. This limits runtime distribution obligations, but the upstream licenses still apply to the acquisition directories if the repository/workspace is distributed.

### 3.4 Adapted processing code in the live source

The live source contains `backend/apos_processing` adapted from the MIT-licensed **pdfsmith** project by Vishal:

- `NOTICE.md` identifies the upstream concept and integration source.
- The original MIT license is preserved at `backend/apos_processing/LICENSE`.
- Changes are described as package naming, branding, API integration, validation and self-hosted deployment wrapper.

This is compatible with MIT **if** the copyright/permission notice is retained in distributions and the integration source was supplied with permission. The new repository does not contain an `apos_processing` directory or a pdfsmith marker; no evidence of direct copying into the new API was found.

### 3.5 Reference websites and branding

The APOS instructions cite iLovePDF, Smallpdf, Adobe Acrobat Online, PDF24 and Sejda as functional research references. The repository states that no proprietary source, branding, assets or exact designs were copied. This review found no copied proprietary assets, but trademark and design clearance is outside this engineering review.

---

## 4. License inventory

### 4.1 Existing live frontend

| Component | License | Obligation |
| --- | --- | --- |
| APOS project code | MIT | Retain copyright and permission notice |
| Next.js / React / React DOM | MIT | Retain notices |
| `@cantoo/pdf-lib` / pdf-lib | MIT | Retain notices |
| `pdfjs-dist` / PDF.js | Apache-2.0 | Retain license and NOTICE |
| `tesseract.js` | Apache-2.0 | Retain license/NOTICE; language data terms separate |
| `fflate` | MIT | Retain notice |
| `tiff` | MIT | Retain notice |
| Lexical / `@lexical/*` | MIT | Retain notices |
| `lucide-react` | ISC | Retain notice |
| `zod` | MIT | Retain notice |

The live frontend path is permissive. Apache-2.0 components require preserving their NOTICE material.

### 4.2 Existing live optional backend

The live backend is **not deployed publicly**, but its source and Dockerfile are part of the source archive.

| Component | License | Risk |
| --- | --- | --- |
| FastAPI / Pydantic | MIT | Permissive |
| Uvicorn | BSD-3-Clause | Permissive |
| pypdf / reportlab | BSD-3-Clause | Permissive |
| pikepdf | MPL-2.0 | File-level copyleft; publish modifications to MPL files |
| pypdfium2 / PDFium | Apache-2.0 / BSD-3-Clause | Retain notices |
| pdfplumber | MIT | Permissive |
| python-pptx / openpyxl | MIT | Permissive |
| pyHanko | MIT | Permissive |
| WeasyPrint | BSD-3-Clause | Permissive |
| `pdf2docx` | MIT, but depends on PyMuPDF | Runtime inherits **AGPL-3.0/commercial** restriction |
| PyMuPDF / MuPDF | **AGPL-3.0 or commercial** | Strong copyleft / commercial license required |
| Ghostscript | **AGPL-3.0 or commercial** | Installed in the Dockerfile |
| LibreOffice | MPL-2.0 / LGPL-3.0 | Conditional; separate process preferred |
| OCRmyPDF | MPL-2.0 | File-level obligations; may need Tesseract/Ghostscript |
| Tesseract | Apache-2.0 | Permissive; check tessdata licenses |

**Important inconsistency:** the live `docs/LICENSE-REVIEW.md` conclusion says “No copyleft (GPL/AGPL) runtime dependency is present,” but its own corrected note and `THIRD-PARTY-NOTICES.md` identify PyMuPDF and Ghostscript as AGPL/commercial. The backend is optional and not public, but its source/image is not permissive-clean. This must be corrected before distributing a backend image.

### 4.3 New frontend and API

| Component | License | Notes |
| --- | --- | --- |
| React / React DOM | MIT | Permissive |
| React Router | MIT | Permissive |
| Vite / TypeScript | MIT / Apache-2.0 | Build-time; retain notices |
| Tailwind CSS | MIT | Build-time |
| Lucide React | ISC | Permissive |
| pdf-lib | MIT | Permissive |
| PDF.js | Apache-2.0 | Retain NOTICE |
| fflate | MIT | Permissive |
| tesseract.js | Apache-2.0 | Retain notices; language data separate |
| markdown-it / react-markdown / remark-gfm | MIT | Permissive |
| pdfmake | MIT | Permissive |
| FastAPI / python-multipart | MIT / Apache-2.0 | Permissive |
| Uvicorn | BSD-3-Clause | Permissive |
| pypdf / pdfplumber | BSD-3-Clause / MIT | Permissive |
| python-docx / openpyxl / python-pptx | MIT | Permissive |
| Pillow | HPND | Permissive |
| reportlab | BSD-3-Clause | Permissive |
| pyHanko | MIT | Permissive |
| cryptography | Apache-2.0 / BSD-3-Clause | Permissive |

`apps/apos-api/requirements.txt` explicitly excludes PyMuPDF, MuPDF, Ghostscript, Poppler and external conversion APIs. LibreOffice remains conditional and is not installed in the default image. The current default Python dependency set has **no strong copyleft**, but it is not entirely permissive: `certifi` is MPL-2.0 (CA bundle), so MPL attribution/notice review still applies. A fresh release-time audit is required.

### 4.4 Current audit snapshot (24 November 2026)

Read-only audits of the installed local environments:

| Ecosystem | Distributions/packages | Result |
| --- | ---: | --- |
| New repository Node dependencies | 261 packages | 257 permissive; 2 weak-copyleft (`lightningcss`, `lightningcss-win32-x64-msvc`, MPL-2.0 build tooling); 1 attribution-required (`caniuse-lite`, CC-BY-4.0 browser data); 1 classifier-unknown (`argparse` 3.0.4, PSF-2.0, permissive in practice) |
| New API Python environment | 83 distributions | 82 permissive; 1 weak-copyleft (`certifi` 2026.11.20, MPL-2.0 CA bundle); **0 strong copyleft** |

Commands used (read-only):

```powershell
node scripts/verification/license-audit.mjs .
.\apps\apos-api\.venv\Scripts\python.exe scripts/verification/python_license_audit.py
```

Notes:

- No AGPL/GPL package was found in the new default Node or Python environments.
- `lightningcss` is Tailwind/build tooling, not application runtime code; it is still MPL-2.0 and needs notice review if distributed tooling is shipped.
- `caniuse-lite` is browser-support data; CC-BY-4.0 attribution is required if redistributed.
- `certifi` is an MPL-2.0 CA bundle; retain its license/notice and do not relicense its files.
- These are automated metadata classifications, not a legal opinion. Re-run at release time and inspect the actual image contents.

### 4.5 Repository-level assets

| Asset | License status |
| --- | --- |
| New repository root | **UNLICENSED**; no LICENSE |
| New repository notices | **Missing** |
| Acquired repositories | MIT; retain their LICENSE files |
| Go toolchain under `tools/` | Go BSD-style license; ignored by Git and not in Docker images |
| APOS name/logo | No trademark clearance performed |

---

## 5. Attribution obligations

If the new repository or a build is distributed, the following obligations apply:

1. **MIT/ISC/BSD components** — retain copyright and permission notices. A `THIRD-PARTY-NOTICES.md` should aggregate them.
2. **Apache-2.0 components** — retain the license and any upstream `NOTICE` file; state changes if modified. PDF.js and Playwright are the main examples.
3. **MPL-2.0 components** (if ever added) — file-level copyleft; publish modifications to MPL-covered files and retain notices.
4. **LGPL components** (if ever added) — dynamic linking/relinkable-object obligations; avoid static bundling without review.
5. **AGPL components** (live optional backend only) — network-use/source-offer obligations may apply if a modified/combined AGPL service is provided. The conservative rule is: do not ship PyMuPDF/Ghostscript in the default APOS product without a commercial license or an approved AGPL compliance strategy.
6. **Fonts and OCR data** — Google Fonts, Tesseract language data and any bundled fonts have their own terms; verify before offline distribution.
7. **Sarvam AI** — service terms, data processing/retention and API usage terms apply separately from code licenses.

The live source already has a practical `THIRD-PARTY-NOTICES.md`. The new repository does not. That is a release blocker even before choosing a project license.

---

## 6. Distribution-rights assessment

| Distribution scenario | Live | New |
| --- | --- | --- |
| Private local use | Allowed under MIT and dependency terms | Owner-controlled; no public license needed for internal use |
| Public source distribution | MIT allows, with notices; optional AGPL backend requires separate decision | **Not allowed today** — no license grant, ownership undocumented |
| Public hosted service | MIT/frontend okay; optional backend AGPL analysis required; Sarvam terms apply | **Not allowed today** — ownership/license unresolved; public multi-user auth/abuse model unresolved |
| Container/image distribution | Frontend image is permissive-clean; live backend image includes AGPL/commercial components | New default images have no strong copyleft in current manifests, but include MPL-2.0/attribution items and have no project license/notices |
| Commercial distribution | MIT permits; third-party/commercial licenses may apply | Requires explicit proprietary license terms and ownership confirmation |

No statement here is a legal opinion. A lawyer should review the chosen distribution model, AGPL boundary, Sarvam terms and trademark use before public launch.

---

## 7. Should a root LICENSE be added?

**Not automatically.** The owner must first decide the intended terms.

### Option 1 — Proprietary / all rights reserved

- Keep `"license": "UNLICENSED"` or use a proprietary license text.
- Add a root `LICENSE` or `COPYING` stating ownership and restrictions.
- Add `THIRD-PARTY-NOTICES.md` for dependencies and acquisitions.
- Grant rights only through explicit terms or contracts.
- Best fit if APOS is intended as a commercial, closed-source product.

### Option 2 — Open source

- Choose a license deliberately (MIT, Apache-2.0, AGPL-3.0, etc.).
- Confirm the owner has the right to license all contributions and adapted code.
- Retain all third-party notices; do not relicense dependencies.
- If MIT is chosen, include the copyright holder’s name and year.
- If Apache-2.0 is chosen, add NOTICE and patent terms.
- Best fit if public collaboration/reuse is intended.

### Option 3 — Dual licensing

- Requires ownership of all code and a contributor agreement.
- More legal and operational work.
- Do not adopt without counsel.

**Recommendation:** keep `UNLICENSED` and add no root license until the owner provides a written ownership/terms decision. In the meantime, add a `THIRD-PARTY-NOTICES.md` and correct the live backend license documentation.

---

## 8. Ownership and provenance questions to resolve

1. Who is the legal owner of the new Vite/FastAPI repository code?
2. Is the new repository created by the same owner as the live MIT repository, or by a contractor/employee?
3. Are there written assignments or contributor license agreements for all code?
4. Was any code copied from the live repository, pdfsmith, or the five acquisitions into the new app? If yes, which files and under what permission?
5. Is the `backend/apos_processing` adaptation in the live source covered by the pdfsmith MIT notice and the integration-source permission?
6. Are the acquisition repositories’ MIT licenses sufficient for the intended use, given their GPL/AGPL native dependencies?
7. What are the Sarvam AI terms for data retention, training, residency and commercial use?
8. Is the APOS name/logo cleared for the intended markets?
9. Will the new repository be public, private, commercial, or internal-only?
10. Who approves third-party dependency additions and license exceptions?

Until questions 1–5 are answered, do not copy code between implementations.

---

## 9. Required actions

| Action | Priority | Status |
| --- | --- | --- |
| Obtain written ownership/terms decision for the new repository | **P0** | Open |
| Add root `LICENSE` or proprietary terms after decision | **P0** | Not done |
| Add `THIRD-PARTY-NOTICES.md` to the new repository | **P0** | Not done |
| Correct live backend license documentation (AGPL/Ghostscript) | **P0** | Open |
| Record provenance attestation for new code and any adaptations | **P0** | Open |
| Run a fresh dependency license audit before every release | **P1** | Procedure exists; rerun required |
| Generate an SBOM (CycloneDX/SPDX) for release images | **P1** | Not done |
| Keep AGPL/GPL engines out of default images | **P1** | No AGPL/GPL in current requirements; MPL notice review remains; verify images |
| Legal review of AGPL boundary, Sarvam terms and trademark | **P1** | Not done |
| Do not copy code until license compatibility is approved | **P0** | Enforced |

---

## 10. Conclusion

- The live APOS source is MIT-licensed and can be preserved as-is.
- The new repository is **not licensed for distribution** today: it is `UNLICENSED`, has no root license, no notices and no documented ownership.
- The five acquisitions are MIT projects, but their native dependencies include GPL/AGPL components; they are not in the new Docker images.
- The live optional backend is not permissive-clean because of PyMuPDF/pdf2docx and Ghostscript, even though the public live site does not deploy it.
- No evidence of copied code between implementations was found, but a written provenance attestation is still required.
- **Do not add a license, distribute the new repository, or copy code until ownership and terms are confirmed.**
