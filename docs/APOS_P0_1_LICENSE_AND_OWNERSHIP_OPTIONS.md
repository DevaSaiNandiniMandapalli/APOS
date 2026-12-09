# APOS P0.1 License and Ownership Options

**Date:** 24 November 2026  
**Status:** Decision preparation only — **no license assigned, no ownership claimed, no attestation signed**  
**Decision IDs:** D1 (ownership/provenance), D2 (root license/terms)  
**Related:** `docs/APOS_P0_1_OWNER_DECISION_REGISTER.md`, `docs/APOS_PROVENANCE_INVENTORY.md`, `docs/APOS_ROOT_LICENSE_DECISION.md`, `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md`

> This is an engineering/decision-preparation document, not legal advice. A qualified lawyer should review ownership, the chosen license and third-party obligations before public distribution.

---

## 1. Current situation

| Item | Finding |
| --- | --- |
| New repository root license | `UNLICENSED` |
| Root `LICENSE` | Missing |
| Root `THIRD-PARTY-NOTICES.md` | Missing |
| New repository Git history | None |
| New code author metadata | Blank/missing |
| New code copyright/SPDX headers | None found |
| Contributor agreements | None found |
| Live APOS source | Separate MIT project; named copyright notice |
| Five acquisitions | Independent MIT repositories; pinned commits; not in new images |
| Third-party dependencies | Per-package licenses; see notices audit |
| Distribution readiness | **Blocked** until ownership/license/notices are resolved |

The new implementation is a separate work from the live MIT project. It does not inherit MIT by assumption.

---

## 2. Ownership analysis

### 2.1 First-party APOS code

Scope:

- `apps/apos-web/` (React/Vite UI, tool implementations).
- `apps/apos-api/` (FastAPI services).
- `deploy/` (Docker/nginx/scripts).
- `scripts/` (development/verification automation).
- `docs/` (product/phase documentation).
- Root manifests and configuration.

Evidence:

- No `.git` history.
- No `AUTHORS`, `CONTRIBUTORS`, `CONTRIBUTING.md`, `CODEOWNERS` or `.mailmap`.
- No copyright/SPDX headers in source.
- `package.json` author fields blank.
- API has no `pyproject.toml` metadata.
- Only generated bundles contain third-party copyright text.

Conclusion: **authorship is undocumented**. The workspace owner may be the author, but this package does not claim that without a written attestation.

### 2.2 Live APOS project

- MIT license; copyright “Deva Sai Nandini Mandapalli and APOS contributors.”
- Separate public Git history.
- Not the source of the new repository by default.
- Any reuse requires provenance review and MIT notice preservation.

### 2.3 Acquired repositories

Five independent MIT repositories:

| Project | Upstream | Commit | Project license | Native/dependency caveat |
| --- | --- | --- | --- | --- |
| OffPDF | `McanKul/offpdf` | `51cb4c4` | MIT | Poppler GPL, x265 GPL, libheif/libde265 LGPL |
| Parchment | `dannycranmer/parchment` | `ef3f023` | MIT | CDN/analytics/AI model review |
| PDF Master | `theamir29/pdf-master` | `2f30324` | MIT | PyMuPDF AGPL/commercial, Ghostscript AGPL |
| PDF Toolkit | `DavidMarsanic/pdf-toolkit` | `b21aee4` | MIT | Go deps reported permissive |
| S-PDF | `KibouAkari/S-PDF` | `30624b5` | MIT | Converter PyMuPDF AGPL/commercial |

They are not APOS modules and are not in the new Docker images. Their licenses and notices must be retained if the acquisition directories are distributed.

### 2.4 Third-party dependencies

Dependencies are owned by their respective authors. APOS can use them under their licenses but cannot relicense them. See `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md`.

### 2.5 Contributor uncertainty

If any code was written by an employee, contractor, collaborator or AI-assisted tool under terms that affect ownership, a written assignment/CLA may be required before licensing. No such document was found.

---

## 3. Ownership options

| Option | Description | Advantages | Risks | Recommendation |
| --- | --- | --- | --- | --- |
| **A. Single-owner attestation** | One person/entity confirms ownership of all new code and grants the project the right to license it | Simple; unblocks license decision | Must be truthful and complete; contractor/employer claims may still exist | **Recommended if factually true** |
| **B. Entity ownership + assignments** | Company/entity owns the code; employees/contractors sign assignments | Strong chain of title; suitable for commercial product | Administrative/legal work | Recommended for a company product |
| **C. Contributor policy/CLA** | Add CLA/DCO before accepting outside code | Clear contribution rights | Slows contributions; needs process | Required before public contributions |
| **D. Defer/unresolved** | Keep private and `UNLICENSED` | No accidental grant | No distribution/contribution; legal debt | Interim fallback only |

No option is approved. Option A/B must be supported by actual facts, not invented.

---

## 4. Draft ownership/provenance attestation (UNSIGNED)

> **Draft for owner review only.** Do not sign, publish or treat as evidence until the owner confirms every statement. This is not a legal document.

```text
APOS Ownership and Provenance Attestation — DRAFT

I, ______________________________ (name/entity), confirm that:

1. I am the owner or authorized representative of the new APOS repository
   located at ____________________________________________________________.

2. I own or have the right to license the first-party source in:
   - apps/apos-web/
   - apps/apos-api/
   - deploy/
   - scripts/
   - docs/
   - root manifests/configuration

3. No employee, contractor, collaborator or third party has an unresolved
   ownership claim over this code, except as listed below:
   ______________________________________________________________________
   ______________________________________________________________________

4. Any code adapted from the live APOS repository, pdfsmith, the five
   acquisitions, or any other source is identified below, with permission
   and license obligations:
   ______________________________________________________________________
   ______________________________________________________________________

5. The five acquisition repositories remain independent MIT projects. They
   are not relicensed by APOS. Their LICENSE/NOTICE files are retained.

6. Third-party dependencies remain under their own licenses. APOS does not
   relicense them.

7. I understand that the new repository does not inherit the live project's
   MIT license by assumption.

8. I approve the distribution model below (check one):
   [ ] Private/internal only
   [ ] Public source
   [ ] Commercial hosted service
   [ ] Commercial binary/container distribution
   [ ] Other: __________________________________________________________

9. I approve the root license/terms decision below (check one):
   [ ] Proprietary/all rights reserved
   [ ] MIT
   [ ] Apache-2.0
   [ ] Remain UNLICENSED for now
   [ ] Other: __________________________________________________________

10. I have disclosed any AI-assisted code generation or third-party code
    fragments that may affect ownership:
   ______________________________________________________________________
   ______________________________________________________________________

Signature: ______________________________
Name/title: _____________________________
Date: ___________________________________
```

**Status:** Draft only. Not signed. Not published. No ownership is claimed by this document.

---

## 5. Root license options

### Option 1 — Proprietary / all rights reserved

| Dimension | Consequence |
| --- | --- |
| Source distribution | Optional; only under explicit terms |
| Commercial use | Controlled by the owner |
| Contributions | Require contracts/assignments |
| Third-party obligations | Still apply |
| Patent | Contract-dependent |
| Compatibility with live MIT reuse | MIT code may be included with notices, subject to provenance review |
| Main risk | Ownership/contractor rights must be clear |

**Best for:** commercial/closed product, maximum control.

### Option 2 — MIT

| Dimension | Consequence |
| --- | --- |
| Source distribution | Allowed with copyright/permission notice |
| Commercial use | Allowed |
| Closed derivatives | Allowed |
| Contributions | Need ownership/CLA policy |
| Patent | No explicit patent grant |
| Third-party obligations | MIT/ISC/BSD/Apache compatible with notices; MPL/CC-BY still apply; no AGPL/GPL in default |
| Main risk | Competitors may reuse; requires confirmed ownership |

**Best for:** simple open-source alignment with the live project.

### Option 3 — Apache-2.0

| Dimension | Consequence |
| --- | --- |
| Source distribution | Allowed with license/NOTICE |
| Commercial use | Allowed |
| Patent grant | Yes |
| Contributions | Need CLA/DCO and NOTICE discipline |
| Third-party obligations | Compatible with permissive dependencies; MPL/CC-BY still apply |
| Main risk | More formal notice/patent administration |

**Best for:** open source with an explicit patent grant.

### Option 4 — Remain `UNLICENSED`

| Dimension | Consequence |
| --- | --- |
| Source distribution | No grant; do not publish |
| Commercial use | Owner-only by default |
| Contributions | Avoid until terms exist |
| Third-party obligations | Still apply |
| Main risk | No collaboration/distribution; legal debt accumulates |

**Best interim state** while D1 is unresolved.

### Note — AGPL-3.0

AGPL is **not** among the requested four options but is technically possible. It would impose strong network copyleft and would change the commercial model. It is not recommended without an explicit strategy and legal review.

---

## 6. Consequences matrix

| Criterion | Proprietary | MIT | Apache-2.0 | UNLICENSED |
| --- | --- | --- | --- | --- |
| Public source | Optional | Yes | Yes | No grant |
| Closed derivative | Yes | Yes | Yes | Owner only |
| Commercial SaaS | Yes | Yes | Yes | Owner only |
| Patent grant | Contract | No | Yes | No |
| Contribution policy | Required | Recommended | Required (NOTICE) | Avoid |
| Third-party notices | Required | Required | Required | Still required if distributed |
| Fit with unresolved ownership | **Best interim** | Risky | Risky | **Safest** |

---

## 7. Recommendation

1. **Keep `UNLICENSED` now.** Do not create a `LICENSE`.
2. **Approve D1** only after the owner can truthfully complete the attestation.
3. If the product is commercial/closed, choose **proprietary**.
4. If the product is open source, choose **MIT** (simple, aligns with live) or **Apache-2.0** (patent grant).
5. Add `THIRD-PARTY-NOTICES.md` and an SBOM regardless of choice.
6. Obtain legal review before public distribution.

This is a recommendation, not a decision.

---

## 8. What requires explicit owner approval

- [ ] D1 ownership attestation content and signatory.
- [ ] D2 root license/terms.
- [ ] Distribution model.
- [ ] Contributor policy/CLA.
- [ ] Permission to create a root `LICENSE`.
- [ ] Permission to publish notices/source.
- [ ] Legal review engagement.

---

## 9. Unresolved questions

1. Who owns the new code, and can they prove it?
2. Was any code generated by an AI tool under terms that affect ownership?
3. Are there contractor/employer claims?
4. Is the new repository intended to be open source or proprietary?
5. Will outside contributions be accepted?
6. Is any live/acquisition code intended to be copied?
7. Who owns the APOS name/logo?
8. Who approves the final license text?

No license was assigned. No ownership was claimed. No attestation was signed.
