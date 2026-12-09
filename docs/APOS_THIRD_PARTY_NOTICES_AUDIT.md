# APOS Third-Party Notices Audit

**Date:** 24 November 2026  
**Scope:** New Vite/FastAPI production stack, build tooling, Docker images, acquisitions and optional live backend  
**Status:** Audit complete; **no notice file or root license was created**  
**Related:** `docs/APOS_PROVENANCE_INVENTORY.md`, `docs/APOS_ROOT_LICENSE_DECISION.md`

---

## 1. Executive summary

| Finding | Result |
| --- | --- |
| New repository root license | **UNLICENSED**; no `LICENSE` |
| New repository third-party notice file | **Missing** |
| Production web runtime packages | 158 packages: 157 permissive + the first-party workspace package (no license field) |
| Full web dependency tree including build tooling | 261 packages: 257 permissive, 2 MPL-2.0, 1 CC-BY-4.0, 1 PSF-2.0 classifier-unknown |
| API image | 53 Python distributions; no AGPL/GPL; `certifi` MPL-2.0; `pdfplumber` metadata blank but upstream MIT |
| Web image | nginx 1.27.4 on Alpine 3.21.3; no license/notice files in the static root |
| AGPL/GPL app binaries in new API image | **None detected** — no LibreOffice, Ghostscript, Poppler, PyMuPDF, pdf2docx, pikepdf or OCRmyPDF |
| Acquired projects | Five MIT repositories; not copied into new images |
| Live optional backend | Contains AGPL/commercial components; not deployed and not in the new images |
| Required notice file | **Not yet created**; this audit defines what it must contain |

**Bottom line:** the new production stack appears free of strong copyleft, but it is **not distribution-ready**: the project has no license/notice file, `certifi` is MPL-2.0, build tooling includes MPL/CC-BY items, base-image notices are not collected, and no SBOM exists.

This is an engineering audit, not legal advice.

---

## 2. Method and evidence

Read-only local commands:

```powershell
# Direct and transitive production Node tree
npm ls --omit=dev --parseable --all

# Full installed Node tree, including build tooling
node scripts/verification/license-audit.mjs .

# Local API environment
.\apps\apos-api\.venv\Scripts\python.exe scripts\verification\python_license_audit.py

# Actual API image contents
docker run --rm --entrypoint python apos-api:phase10-local -m pip list --format=freeze
docker run --rm --entrypoint sh apos-api:phase10-local -c "command -v libreoffice; command -v gs; command -v pdftoppm"

# Actual web image contents
docker run --rm --entrypoint sh apos-web:phase10-local -c "cat /etc/os-release; nginx -v; ls /usr/share/nginx/html"
```

No dependency was installed, upgraded or downloaded. No external service was contacted.

Evidence already in the repository:

- `docs/licenses/apos-dependencies.md`
- `docs/licenses/offpdf-node.json`
- `docs/licenses/s-pdf-node.json`
- `docs/licenses/pdf-master-python.json`
- `docs/licenses/parchment-vendored.md`
- `docs/licenses/pdf-toolkit-go.md`
- `docs/LICENSE_AUDIT.md`
- `docs/LICENSE_COMPATIBILITY_MATRIX.md`
- `docs/CONVERSION_LICENSE_AUDIT.md`
- `docs/PHASE_7_DEPENDENCY_AND_LICENSE_AUDIT.md`

---

## 3. Direct production dependencies

### 3.1 Web runtime — 13 direct dependencies

| Package | Version range | License | Required attribution/obligation |
| --- | --- | --- | --- |
| `@tesseract.js-data/eng` | `^1.0.0` | MIT | Retain copyright/license; traineddata terms |
| `fflate` | `^0.8.3` | MIT | Retain notice |
| `lucide-react` | `^0.468.0` | ISC | Retain notice |
| `markdown-it` | `^15.0.3` | MIT | Retain notice |
| `pdf-lib` | `^1.17.1` | MIT | Retain notice |
| `pdfjs-dist` | `^6.5.438` | Apache-2.0 | Retain license and NOTICE; state changes if modified |
| `pdfmake` | `^0.3.15` | MIT | Retain notice; includes PDFKit/linebreak transitive notices |
| `react` | `^19.0.0` | MIT | Retain notice |
| `react-dom` | `^19.0.0` | MIT | Retain notice |
| `react-markdown` | `^10.1.0` | MIT | Retain notice |
| `react-router-dom` | `^7.1.0` | MIT | Retain notice |
| `remark-gfm` | `^4.0.1` | MIT | Retain notice |
| `tesseract.js` | `^7.0.0` | Apache-2.0 | Retain license/NOTICE; model data terms |

### 3.2 API runtime — 12 pinned direct dependencies

| Package | Version | License | Required attribution/obligation |
| --- | --- | --- | --- |
| `fastapi` | `0.165.0` | MIT | Retain notice |
| `uvicorn[standard]` | `0.54.0` | BSD-3-Clause | Retain notice |
| `python-multipart` | `0.0.34` | Apache-2.0 | Retain license/NOTICE |
| `pypdf` | `7.1.1` | BSD-3-Clause | Retain notice |
| `pdfplumber` | `0.11.11` | MIT (metadata blank in image) | Retain upstream notice; fix metadata/SBOM evidence |
| `python-docx` | `1.2.0` | MIT | Retain notice |
| `openpyxl` | `3.1.5` | MIT | Retain notice |
| `python-pptx` | `1.0.2` | MIT | Retain notice |
| `Pillow` | `13.0.0` | HPND | Retain notice |
| `reportlab` | `5.1.0` | BSD-3-Clause | Retain ReportLab copyright/license |
| `pyHanko` | `0.38.2` | MIT | Retain notice |
| `cryptography` | `50.0.2` | Apache-2.0 OR BSD-3-Clause | Retain license/NOTICE |

`uvicorn[standard]` adds transitive packages such as `uvloop`, `httptools`, `watchfiles`, `websockets`, `python-dotenv` and `PyYAML`; all inspected labels are permissive.

---

## 4. Transitive production audit

### 4.1 Web production tree

`npm ls --omit=dev --parseable --all` enumerated **158 packages**.

| Class | Count | Notes |
| --- | ---: | --- |
| Permissive (MIT/ISC/BSD/Apache/PSF/etc.) | 157 | Includes `argparse` PSF-2.0 and PDF.js Apache-2.0 |
| Missing license field | 1 | `@apos/web` first-party workspace package; root license pending |
| Strong copyleft | **0** | No AGPL/GPL detected |
| Weak copyleft | **0** | No MPL/LGPL in the production web tree |
| Attribution-required | **0** | `caniuse-lite` is build-only, not in the production tree |

### 4.2 Full web tree including build tooling

The broader `node_modules` audit enumerated **261 packages**.

| Class | Count | Flagged packages |
| --- | ---: | --- |
| Permissive | 257 | — |
| Weak copyleft (MPL-2.0) | 2 | `lightningcss@1.33.0`, `lightningcss-win32-x64-msvc@1.33.0` — Tailwind/build tooling |
| Attribution-required (CC-BY-4.0) | 1 | `caniuse-lite@1.0.30001826` — browser-support data, not application code |
| Classifier-unknown | 1 | `argparse@3.0.4` — `PSF-2.0` (permissive in practice) |
| Strong copyleft | **0** | — |

`lightningcss` and `caniuse-lite` are **not** in the production `--omit=dev` tree. If build tooling or browser data is distributed, their notices still apply.

### 4.3 API local environment

The local `.venv` audit enumerated **83 distributions** (including test tools):

- 82 permissive
- 1 weak-copyleft: `certifi==2026.11.20` (MPL-2.0)
- 0 strong copyleft

### 4.4 Actual API image

`apos-api:phase10-local` contains **53 Python distributions**:

| Item | Finding |
| --- | --- |
| Strong copyleft | **None detected** |
| Weak copyleft | `certifi` 2026.11.20 — MPL-2.0 |
| Metadata gap | `pdfplumber` 0.11.11 has a blank `License` field; upstream is MIT |
| PDFium notices | `pypdfium2` 5.15.2 is BSD-3-Clause/Apache-2.0 and bundles PDFium/third-party notices |
| ReportLab | BSD-3-Clause with ReportLab copyright |
| AGPL/GPL binaries | No LibreOffice, Ghostscript, Poppler, PyMuPDF, pdf2docx, pikepdf or OCRmyPDF found |
| App contents | `/app/app` and `requirements.txt`; no acquisitions or docs |

The API image includes Debian base packages under `/usr/share/common-licenses` (GPL/LGPL/etc.). Those are base-image obligations, not APOS application code; the image still needs a base-image notice/SBOM review.

### 4.5 Web image

| Item | Finding |
| --- | --- |
| Base | `nginxinc/nginx-unprivileged:1.27.4-alpine` |
| OS | Alpine Linux 3.21.3 |
| nginx | 1.27.4 (BSD-2-Clause) |
| Dockerfile metadata | `org.opencontainers.image.licenses: Apache-2.0` (nginx Dockerfiles) |
| Static root | `/usr/share/nginx/html` contains only the APOS build, favicon, theme script and Tesseract assets |
| License/notice files in static root | **None** |
| Embedded copyright | Minified JS contains third-party notices (e.g. PDF.js/Microsoft), but no aggregate notice |

The absence of notice files is a distribution gap even though the underlying packages are permissive.

> The `phase10-local` image tags are local validation artifacts, not immutable releases. Rebuild from the current manifests, regenerate the SBOM and rescan before any distribution.

---

## 5. Flagged items and required actions

| Item | Class | Where | Required action |
| --- | --- | --- | --- |
| `certifi` 2026.11.20 | MPL-2.0 | API image/runtime | Retain MPL notice; provide source for MPL-covered files on request; do not relicense |
| `lightningcss` / platform binary | MPL-2.0 | Build tooling only | Retain notice if build tooling is distributed; not in runtime image |
| `caniuse-lite` | CC-BY-4.0 | Build/browser data | Attribute caniuse/CC-BY if redistributed; not in runtime image |
| `pdfplumber` | MIT, metadata blank | API image | Include upstream MIT notice; add SBOM evidence |
| `pypdfium2` / PDFium | BSD-3-Clause/Apache-2.0 + third-party | API image | Include PDFium/third-party notices |
| `reportlab` | BSD-3-Clause | API image | Include ReportLab copyright/license |
| `argparse` | PSF-2.0 | Web production | Include PSF notice or verify package license text |
| PDF.js | Apache-2.0 | Web bundle | Include Apache license and NOTICE |
| Tesseract.js + traineddata | Apache-2.0 + MIT data | Web bundle | Include licenses and model/data terms |
| nginx/Alpine/Debian/base images | Mixed | Images | Collect base-image notices and SBOM |
| Acquired projects | MIT + native GPL/AGPL caveats | `acquisitions/` | Not in images; if distributed, retain each LICENSE and dependency notices |
| Live optional backend | AGPL/commercial | Live source only | Keep out of new images; legal review if ever built/distributed |

---

## 6. Acquired projects

| Project | Project license | Native/dependency caveat | Distribution status |
| --- | --- | --- | --- |
| OffPDF | MIT | Poppler GPL, x265 GPL, libheif/libde265 LGPL | Not in new images |
| Parchment | MIT | CDN libraries, GoatCounter analytics, AI model links | Not in new images |
| PDF Master | MIT | PyMuPDF AGPL/commercial, Ghostscript AGPL, MPL/LGPL mix | Not in new images |
| PDF Toolkit | MIT | Go modules reported permissive | Not in new images |
| S-PDF | MIT | Converter uses PyMuPDF AGPL/commercial | Not in new images |

If the acquisition directories are ever distributed with the repository, preserve their LICENSE/README files and include the relevant dependency notices. Do not relicense them.

---

## 7. Required notice file contents

The new repository needs a `THIRD-PARTY-NOTICES.md` (not yet created) containing at least:

1. **APOS project notice** — final copyright holder and license/terms (pending decision).
2. **Direct dependency table** — package, version, license, copyright, upstream URL.
3. **Transitive notices** — all MIT/ISC/BSD copyright lines, Apache NOTICE material, MPL notices, CC-BY attribution, PSF/PDFium notices.
4. **Bundled model/data notices** — Tesseract language data, any future AI model.
5. **Docker base-image notices** — Python/Debian, Node/Alpine build stage, nginx/Alpine.
6. **Acquired project notices** — if distributed; otherwise state that they are excluded research sources.
7. **Build-tool carve-out** — clearly distinguish runtime notices from build-only MPL/CC-BY items.
8. **SBOM reference** — CycloneDX or SPDX per release.

Suggested layout (not created):

```text
THIRD-PARTY-NOTICES.md
LICENSES/
  MIT.txt
  BSD-2-Clause.txt
  BSD-3-Clause.txt
  Apache-2.0.txt
  ISC.txt
  MPL-2.0.txt
  CC-BY-4.0.txt
  PSF-2.0.txt
  PDFIUM-NOTICE.txt
```

Do not add a root `LICENSE` until `docs/APOS_ROOT_LICENSE_DECISION.md` is approved.

---

## 8. Release gate

A release/distribution is **blocked** until:

- [ ] Root ownership/license decision is approved.
- [ ] `THIRD-PARTY-NOTICES.md` is created and reviewed.
- [ ] Apache NOTICE, MPL, CC-BY, PSF and PDFium obligations are included.
- [ ] Base-image notices/SBOM are collected.
- [ ] `pdfplumber` license metadata and SBOM entry are resolved.
- [ ] No AGPL/GPL binaries are in the image (re-scan every build).
- [ ] Acquired projects are excluded or explicitly handled.
- [ ] Legal review of the chosen distribution model is complete.

---

## 9. Current status

| Item | Status |
| --- | --- |
| Direct dependencies reviewed | **Complete** |
| Production transitive tree reviewed | **Complete** |
| Build-only flags identified | **Complete** |
| API image inspected | **Complete** |
| Web image inspected | **Complete** |
| Acquired projects reviewed | **Complete** |
| Required notices identified | **Complete** |
| Notice file created | **No — pending approval** |
| Root license created | **No — pending owner decision** |

No license was assigned, no notice file was published and no external service was contacted.
