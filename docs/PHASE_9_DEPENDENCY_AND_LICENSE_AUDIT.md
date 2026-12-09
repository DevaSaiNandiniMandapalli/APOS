# APOS Phase 9 — Dependency and License Audit

**Date:** 22–23 November 2026  
**Result:** No known npm or Python vulnerabilities found by the available audit tools. No GPL/AGPL dependency is present in the default APOS runtime. One weak-copyleft MPL-2.0 transitive Python package (`certifi`) is present and documented.

---

## 1. Software bill of materials

| Artifact | Path |
| --- | --- |
| npm CycloneDX SBOM (production dependencies) | `docs/verification/apos-sbom.cdx.json` |
| Python runtime/dev license inventory | `docs/verification/phase9-python-licenses.json` |
| npm dependency tree | `npm ls --depth=0` output recorded during the audit |

The npm SBOM contains **152 components**. The Python inventory separates
**52 runtime packages** (12 direct) from **31 development/audit packages**.

---

## 2. Frontend direct dependencies

Production dependencies from `apps/apos-web/package.json`:

| Package | Declared | Installed | License |
| --- | --- | --- | --- |
| `@tesseract.js-data/eng` | ^1.0.0 | 1.0.0 | MIT |
| `fflate` | ^0.8.3 | 0.8.3 | MIT |
| `lucide-react` | ^0.468.0 | 0.468.0 | ISC |
| `markdown-it` | ^15.0.3 | 15.0.3 | MIT |
| `pdf-lib` | ^1.17.1 | 1.17.1 | MIT |
| `pdfjs-dist` | ^6.5.438 | 6.5.438 | Apache-2.0 |
| `pdfmake` | ^0.3.15 | 0.3.15 | MIT |
| `react` | ^19.0.0 | 19.3.1 | MIT |
| `react-dom` | ^19.0.0 | 19.3.1 | MIT |
| `react-markdown` | ^10.1.0 | 10.1.0 | MIT |
| `react-router-dom` | ^7.1.0 | 7.18.6 | MIT |
| `remark-gfm` | ^4.0.1 | 4.0.1 | MIT |
| `tesseract.js` | ^7.0.0 | 7.0.0 | Apache-2.0 |

Development dependencies:

| Package | Installed | License |
| --- | --- | --- |
| `@tailwindcss/vite` | 4.3.5 | MIT |
| `@types/markdown-it` | 14.2.0 | MIT |
| `@types/node` | 22.20.5 | MIT |
| `@types/pdfmake` | 0.3.3 | MIT |
| `@types/react` | 19.3.0 | MIT |
| `@types/react-dom` | 19.3.0 | MIT |
| `@vitejs/plugin-react` | 4.7.0 | MIT |
| `tailwindcss` | 4.3.5 | MIT |
| `typescript` | 5.9.3 | Apache-2.0 |
| `vite` | 6.4.6 | MIT |
| `vitest` | 5.1.1 | MIT |
| `playwright` | 1.65.1 | Apache-2.0 |

### npm license distribution

| License family | Components |
| --- | ---: |
| MIT | 138 |
| Apache-2.0 | 5 |
| ISC | 2 |
| BSD-2-Clause | 2 |
| PSF-2.0 | 1 |
| MIT AND Zlib | 1 |
| BlueOak-1.0.0 | 1 |
| 0BSD | 1 |
| UNKNOWN (`@apos/web`, private/unlicensed product package) | 1 |

No GPL, AGPL, SSPL, CDDL or EPL component was found in the npm SBOM.

The non-MIT licenses are permissive or weak-copyleft-compatible for this use:

- `pdfjs-dist`, `tesseract.js`, `tesseract.js-core`, `wasm-feature-detect`:
  Apache-2.0.
- `lucide-react`: ISC.
- `entities`, `webidl-conversions`: BSD-2-Clause.
- `argparse`: PSF-2.0.
- `sax`: BlueOak-1.0.0.
- `tslib`: 0BSD.
- `pako`: MIT AND Zlib.

---

## 3. Python runtime dependencies

Direct pinned dependencies in `apps/apos-api/requirements.txt`:

| Package | Version | License |
| --- | --- | --- |
| `fastapi` | 0.165.0 | MIT |
| `uvicorn[standard]` | 0.54.0 | BSD-3-Clause |
| `python-multipart` | 0.0.34 | Apache-2.0 |
| `pypdf` | 7.1.1 | BSD-3-Clause |
| `pdfplumber` | 0.11.11 | MIT |
| `python-docx` | 1.2.0 | MIT |
| `openpyxl` | 3.1.5 | MIT |
| `python-pptx` | 1.0.2 | MIT |
| `Pillow` | 13.0.0 | MIT-CMU |
| `reportlab` | 5.1.0 | BSD |
| `pyhanko` | 0.38.2 | MIT |
| `cryptography` | 50.0.2 | Apache-2.0 OR BSD-3-Clause |

Runtime license distribution (52 packages):

| License | Count |
| --- | ---: |
| MIT | 24 |
| BSD-3-Clause | 9 |
| Apache-2.0 | 7 |
| PSF-2.0 | 2 |
| Apache-2.0 AND MIT | 1 |
| Apache 2.0 | 1 |
| MPL-2.0 (`certifi`) | 1 |
| MIT-0 | 1 |
| Apache-2.0 OR BSD-3-Clause | 1 |
| MIT License | 1 |
| MIT-CMU | 1 |
| BSD-3-Clause / Apache-2.0 compound notice | 1 |
| ReportLab BSD notice | 1 |
| BSD-2-Clause | 1 |

No GPL/AGPL runtime package was found.

`certifi` is a transitive requirement of `pyhanko-certvalidator` and carries
MPL-2.0. MPL-2.0 is a file-level weak copyleft licence. APOS uses `certifi` as an
unmodified dependency; it is not incorporated into APOS source. This is
acceptable for the current local build but should be recorded in the product
notice file.

---

## 4. Audit command results

| Command | Result |
| --- | --- |
| `npm audit` | **0 vulnerabilities** |
| `npm audit --omit=dev` | **0 vulnerabilities** |
| `npm ls --depth=0` | No missing or invalid direct dependency |
| `pip check` | **No broken requirements found** |
| `pip-audit -r apps/apos-api/requirements.txt` | **No known vulnerabilities found** |
| `npm sbom --sbom-format=cyclonedx --omit=dev` | SBOM generated successfully |
| Python metadata/licence extraction | 52 runtime packages; 0 unknown runtime licences |

The clean audit commands are evidence, not proof of security. Manual review of
the direct dependencies, file signatures, processing limits and runtime
behaviour was also performed.

---

## 5. Pinning, lockfiles and version consistency

- `package-lock.json` pins the npm dependency graph.
- `apps/apos-api/requirements.txt` pins all 12 direct Python dependencies to
  exact versions.
- The installed Python versions match the pinned requirements.
- No duplicate direct package was found.
- No version conflict was reported by `pip check` or `npm ls`.
- The npm `package.json` uses caret ranges for direct dependencies, but the
  lockfile provides reproducible installation. A future release should decide
  whether to pin exact direct versions in `package.json` as well.

---

## 6. Unsupported, abandoned or risky packages

No package was classified as abandoned on the evidence available. Items to
monitor:

| Item | Observation | Action |
| --- | --- | --- |
| `pyhanko` OS trust-list deprecation | Runtime warning during signing tests | Pin explicit trust roots before production signing. |
| `oscrypto` `utcnow()` deprecation | Warning during certificate tests | Monitor upstream; no functional failure. |
| Starlette TestClient `httpx` deprecation | Test-only warning | Not a runtime issue; review when updating the test stack. |
| `pdfjs-dist` worker size | ~1.27 MB worker asset | Lazy-loaded; not a vulnerability. |
| `markdown-to-pdf` chunk size | ~1.83 MB minified chunk | Lazy-loaded tool chunk; review code splitting in Phase 10. |

No dependency was upgraded during Phase 9. Upgrading without a demonstrated
need would add risk and was outside the audit scope.

---

## 7. License compatibility conclusion

APOS can continue to distribute its default local build with the current
dependency set, subject to:

1. Preserving required copyright/license notices for MIT, BSD, Apache, ISC,
   PSF, BlueOak, Zlib, 0BSD and MPL-2.0 components.
2. Keeping AGPL/GPL engines out of the default build.
3. Reviewing LibreOffice MPL-2.0/LGPL-3.0 obligations before enabling Office to
   PDF.
4. Reviewing any future translation model or provider licence separately.

No license blocker prevents Phase 10 preparation. The unresolved work is
notice-file generation and final distribution review, not a runtime license
incompatibility.
