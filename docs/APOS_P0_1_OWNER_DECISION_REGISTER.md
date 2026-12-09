# APOS P0.1 Owner Decision Register

**Date:** 24 November 2026  
**Status:** Decision preparation only — **no decision is approved, signed or effective**  
**Decision in force:** Option C — both APOS deployments remain independent  
**Related:** `docs/APOS_P0_READINESS_REPORT.md`, `docs/APOS_PROVENANCE_INVENTORY.md`, `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md`, `docs/APOS_ROOT_LICENSE_DECISION.md`, `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`, `docs/APOS_GIT_REPOSITORY_READINESS.md`, `docs/APOS_P1_FEATURE_TECHNICAL_DESIGNS.md`

> **Phase 2.0 audit note (25 November 2026):** This register remains unsigned. P1.1–P1.5 were completed and verified under the master assignment, so D7's original "designs only" status is historical. No signed D7 approval record exists. The current gate status is maintained in `docs/APOS_P2_0_OWNER_DECISION_DASHBOARD.md`; all D1–D8 remain **PENDING OWNER DECISION**.

---

## 1. How to use this register

This register is the single approval index for P0.1. It does **not** grant approval.

For each decision, the owner must record one of:

- **Approve**
- **Reject**
- **Defer**
- **Approve with conditions** (conditions must be written)

No decision below is effective until the owner records it in this register or in a signed approval document. Recommendations are technical recommendations, not decisions.

---

## 2. Decision summary

| ID | Decision | Current state | Recommended option | Owner decision |
| --- | --- | --- | --- | --- |
| **D1** | Ownership and provenance attestation | Ownership of new code undocumented | Written attestation before licensing/distribution | **Pending** |
| **D2** | Root license and terms | `UNLICENSED`; no `LICENSE` | Keep `UNLICENSED` until D1; then choose proprietary/MIT/Apache-2.0 | **Pending** |
| **D3** | Third-party notices and SBOM | Audit complete; no notice file/SBOM | Approve notice structure and per-release SBOM; publish only after approval | **Pending** |
| **D4** | Acquisition repository handling | Five nested Git repositories under `acquisitions/` | Exclude from APOS root Git; keep independent; pin commits | **Pending** |
| **D5** | AI architecture and privacy | No generative AI; local extractive summary only | Local-first default; external AI disabled until approved | **Pending** |
| **D6** | Git initialization | No root Git repository | Wait for D1–D4; then initialize privately with corrected ignores | **Pending** |
| **D7** | P1 implementation authorization | Designs only | Start with page operations; AI after D5 | **Pending** |
| **D8** | Legal review | Not scheduled | Legal review before public distribution/commercial release | **Pending** |

---

## 3. Decision details

### D1 — Ownership and provenance

**Situation**

- New web/API/deployment code has no author metadata, copyright headers, Git history or contributor records.
- The live MIT project is separate and cannot be assumed to own the new repository.
- Five acquisitions are independent MIT repositories with pinned commits.
- Third-party dependencies have their own licenses.

**Options**

1. Single-owner attestation covering all new code.
2. Entity ownership with written employee/contractor assignments.
3. Contributor policy/CLA before accepting outside code.
4. Defer and keep the repository private/unlicensed.

**Recommendation:** Option 1 or 2, in writing, before D2. Do not claim ownership without evidence.

**Implications**

- **Legal:** chain of title; right to license/distribute.
- **Security/privacy:** provenance of any copied code; supply-chain integrity.
- **Operational:** contributor onboarding and release ownership.

**Detailed document:** `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md`

---

### D2 — Root license and terms

**Situation:** The repository is `UNLICENSED`; no root `LICENSE` exists. Private local use is possible, but public distribution, hosted service and contributions lack explicit terms.

**Options**

1. Proprietary/all rights reserved.
2. MIT.
3. Apache-2.0.
4. Remain `UNLICENSED`.

**Recommendation:** Remain `UNLICENSED` until D1 is approved. Then choose proprietary for commercial control, or MIT/Apache-2.0 for open source. Do not inherit the live MIT license by assumption.

**Implications**

- **Legal:** distribution rights, patent grant, contribution terms.
- **Commercial:** closed derivatives vs open-source obligations.
- **Third-party:** a root license never relicenses dependencies.

**Detailed document:** `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md`

---

### D3 — Third-party notices and SBOM

**Situation:** The audit found no AGPL/GPL in the new default Python stack, but there is no project notice file, no SBOM and no image notice collection. `certifi` is MPL-2.0; build tooling includes MPL-2.0/CC-BY-4.0; PDF.js/Tesseract/PDFium require notices.

**Options**

1. Approve a `THIRD-PARTY-NOTICES.md` structure and publish after review.
2. Approve per-release SBOM only and defer the notice file.
3. Defer both and keep the repository private/non-distributed.

**Recommendation:** Option 1 plus SBOM; keep the repository private until the notice file and image notices are approved.

**Implications**

- **Legal:** attribution/source obligations for MPL, Apache NOTICE, CC-BY, PSF and PDFium.
- **Operational:** release checklist and SBOM maintenance.
- **Security:** SBOM improves vulnerability response.

**Detailed document:** `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md` (existing P0 audit) and `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md` (decision context).

---

### D4 — Acquisition repository handling

**Situation:** Five independent MIT repositories live under `acquisitions/`, each with its own `.git`. They are research sources, not APOS modules, and are not in the new Docker images.

**Options**

1. Exclude `acquisitions/` from the APOS root Git repository; keep independent clones and pin commits in provenance docs.
2. Add them as Git submodules at pinned commits.
3. Vendor them into APOS (not recommended).

**Recommendation:** Option 1 for the initial repository. Revisit submodules only if reproducibility requires it.

**Implications**

- **Legal:** avoids accidentally relicensing/embedding upstream code.
- **Operational:** separate updates, local clones required for research.
- **Repository:** avoids gitlinks/foreign histories and large blobs.

**Detailed document:** `docs/APOS_P0_1_GIT_INITIALIZATION_PLAN.md`

---

### D5 — AI architecture and privacy

**Situation:** New APOS has no generative AI. The local extractive summarizer makes no external request. Browser-local, locally hosted and consent-based external AI were compared; no provider is approved.

**Options**

1. No generative AI for now; keep local extractive only.
2. Browser-local AI only.
3. Locally hosted AI only.
4. Consent-based external AI with an approved provider.
5. Hybrid: local-first with an optional approved external provider.

**Recommendation:** Keep local extractive as the default. Evaluate browser-local for privacy-critical tasks. Keep external AI disabled until contract, consent, retention and security review are approved.

**Implications**

- **Privacy:** external text egress, retention, provider processing.
- **Security:** key management, prompt injection, output validation.
- **Cost/ops:** model downloads/hardware vs per-token/provider fees.

**Detailed document:** `docs/APOS_P0_1_AI_PROVIDER_DECISION.md`

---

### D6 — Git initialization

**Situation:** No root `.git`; nested acquisitions; `.gitignore` gaps; no remote.

**Options**

1. Initialize after D1–D4 with corrected ignores and a private remote.
2. Initialize locally now with `UNLICENSED` and no remote.
3. Defer Git until after P1 design/implementation.

**Recommendation:** Option 1. Do not bake unresolved ownership/license state into the first commit. Do not push to a public remote.

**Implications**

- **Legal/provenance:** first commit records ownership/license state.
- **Security:** secret/large-file exclusion.
- **Operations:** backup before init; private remote only.

**Detailed document:** `docs/APOS_P0_1_GIT_INITIALIZATION_PLAN.md`

---

### D7 — P1 implementation authorization

**Situation:** Ten P1 technical designs were prepared. As of 25 November 2026, P1.1–P1.5 are implemented and verified under the master assignment, but no signed D7 owner decision exists.

**Options**

1. Authorize page operations first (delete/duplicate/add blank), then forms/compress/redact/passport, then AI after D5.
2. Authorize AI first (requires D5 and provider/consent approval).
3. Authorize one feature at a time with separate approvals.
4. Defer all implementation.

**Recommendation:** Option 1 or 3. Start with page operations because they are browser-local, low-complexity, high-parity and free of provider/license risk. AI remains blocked on D5.

**Implications**

- **Delivery:** fastest parity with least risk.
- **Security:** no new external data flow.
- **Architecture:** establishes shared page-ops/test patterns.

**Detailed document:** `docs/APOS_P0_1_P1_IMPLEMENTATION_ORDER.md`

---

### D8 — Legal review

**Situation:** Ownership, AGPL boundary, third-party notices, trademark and AI provider terms require qualified review before public distribution/commercial release.

**Options**

1. Schedule review before any public distribution.
2. Schedule review before commercial release only.
3. Defer (keep private/unlicensed).

**Recommendation:** Option 1. This package makes no claim that APOS is legally cleared.

**Implications**

- **Legal:** ownership, AGPL/commercial boundary, notices, trademark, provider terms.
- **Commercial:** launch readiness.
- **Operational:** review lead time.

**Detailed document:** `docs/APOS_P0_1_FINAL_APPROVAL_CHECKLIST.md`

---

## 4. Approval dependencies

```text
D1 Ownership
  -> D2 License/terms
  -> D3 Notices/SBOM
  -> D4 Acquisition handling
  -> D6 Git initialization
  -> D7 P1 implementation

D5 AI architecture
  -> AI portions of D7

D8 Legal review
  -> public distribution / commercial release
```

- D2 cannot be final without D1.
- D6 should not start before D1–D4.
- D7 can start with non-AI features only after D1–D4 and D6 (or an approved local-only exception).
- AI work cannot start before D5.
- Public distribution cannot start before D8.

---

## 5. What remains prohibited until approval

- Creating a root `LICENSE`.
- Creating/publishing `THIRD-PARTY-NOTICES.md`.
- Initializing Git, staging, committing or pushing.
- Copying code between deployments.
- Integrating an AI provider or making external AI requests.
- Implementing P1 features.
- Public deployment, DNS/Cloudflare/TLS changes or live-site modification.

---

## 6. Owner approval record

| Field | Value |
| --- | --- |
| Owner/authorized signatory | — |
| Date | — |
| D1 decision | Pending |
| D2 decision | Pending |
| D3 decision | Pending |
| D4 decision | Pending |
| D5 decision | Pending |
| D6 decision | Pending |
| D7 decision | Pending |
| D8 decision | Pending |
| Conditions/notes | — |

This register is **unsigned**. No decision has been made on the owner’s behalf.

---

## Appendix A — D3 notices and SBOM preparation

This appendix expands D3 without creating or publishing a notice file.

### A.1 Proposed `THIRD-PARTY-NOTICES.md` structure

```text
1. APOS project notice (copyright/license pending D1/D2)
2. Runtime dependency notices
   2.1 Web runtime (React, PDF.js, pdf-lib, pdfmake, Tesseract.js/data, etc.)
   2.2 API runtime (FastAPI, pypdf, pdfplumber, pyHanko, Pillow, ReportLab, etc.)
3. Transitive notices
   - MIT/ISC/BSD copyright lines
   - Apache-2.0 NOTICE material
   - MPL-2.0 notices/source policy
   - CC-BY-4.0 attribution
   - PSF-2.0/Python notices
   - PDFium/pypdfium2 notices
4. Docker base-image notices
   - Python/Debian
   - Node/Alpine build stage
   - nginx/Alpine
5. Acquired projects (only if distributed; otherwise excluded)
6. Build-only tooling carve-out (lightningcss MPL, caniuse-lite CC-BY)
7. SBOM reference and release identifier
8. License texts or stable links
```

### A.2 Attribution obligations

| License/component | Obligation | Current examples |
| --- | --- | --- |
| MIT/ISC/BSD | Retain copyright and permission notice | React, pdf-lib, pdfmake, FastAPI, pypdf |
| Apache-2.0 | Retain license and NOTICE; state changes if modified | PDF.js, Tesseract.js, python-multipart |
| MPL-2.0 | File-level copyleft; retain notice; make MPL-covered source available on request | `certifi` (runtime); `lightningcss` (build) |
| CC-BY-4.0 | Attribution for browser-support data if redistributed | `caniuse-lite` (build) |
| PSF-2.0 | Retain Python license notice | `argparse`, `typing_extensions`, `aiohappyeyeballs` |
| HPND | Retain Pillow notice | Pillow |
| PDFium/third-party | Retain PDFium and bundled third-party notices | `pypdfium2` |
| Base images | Retain OS/base-image notices and comply with package licenses | Debian, Alpine, nginx |

### A.3 PDF/image processing dependency review

| Dependency | Role | License/risk |
| --- | --- | --- |
| PDF.js (`pdfjs-dist`) | Render/text extraction | Apache-2.0; NOTICE required |
| pdf-lib | PDF creation/manipulation | MIT |
| pdfmake/pdfkit | PDF generation | MIT; transitive notices |
| pypdf | Server PDF structure | BSD-3-Clause |
| pdfplumber/pdfminer.six | Text/table extraction | MIT; metadata gap in image |
| pypdfium2/PDFium | Rendering | BSD-3-Clause/Apache-2.0 + PDFium notices |
| Pillow | Image handling | HPND |
| ReportLab | PDF layout | BSD-3-Clause + ReportLab copyright |
| Tesseract.js + `@tesseract.js-data/eng` | Browser OCR | Apache-2.0 + MIT data |
| pyHanko/cryptography | Signing/crypto | MIT / Apache-2.0 OR BSD-3-Clause |

No AGPL/GPL engine is in the new default images. The live optional backend (PyMuPDF/Ghostscript) is separate and must not be copied in without a legal decision.

### A.4 SBOM generation and maintenance policy

| Item | Proposal |
| --- | --- |
| Format | CycloneDX JSON primary; SPDX optional if a customer requires it |
| Scope | Web production build, API image, web image, OS/base packages |
| Generation point | After dependency install/build, before image publication |
| Storage | Release artifact directory, not a public endpoint unless approved |
| Contents | Component name/version/license/supplier, image digest, build timestamp |
| Tooling | Approved SBOM/scan tool (e.g., Syft/Trivy/cdxgen/npm/pip tooling); no tool selected/installed now |
| Review | Diff against previous release; flag new/changed licenses and AGPL/GPL |
| Retention | At least the supported release lifetime; retain release evidence |
| Ownership | Release manager generates; owner/legal reviews exceptions |
| Failure mode | No SBOM or unresolved license flag = release blocked |
| Privacy | SBOM contains dependency metadata only; no document/user data |

No SBOM was generated in this phase.

### A.5 Uncertainties requiring manual/legal review

- Whether MPL-2.0 `certifi` obligations are satisfied by notice/source availability in the chosen distribution.
- Whether build-only `lightningcss`/`caniuse-lite` notices are required for source or image distribution.
- Correct PDFium third-party notice set for `pypdfium2`.
- Base-image package notices for Debian/Alpine/nginx.
- `pdfplumber` metadata gap and exact upstream copyright line.
- Acquired projects’ native GPL/AGPL boundaries if ever distributed.
- Provider/model licenses for any future AI mode.
- Trademark/name clearance for APOS.

No notice file or SBOM was created or published.
