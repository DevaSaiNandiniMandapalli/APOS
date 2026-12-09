# APOS Root License Decision

**Date:** 24 November 2026  
**Status:** **Decision pending — no license assigned**  
**Current repository state:** `"license": "UNLICENSED"`, no root `LICENSE`, no `THIRD-PARTY-NOTICES.md`  
**Constraint:** Do not create or publish a root `LICENSE` file without explicit owner approval

> This is an engineering decision document, not legal advice. A lawyer should review the final choice, ownership chain and third-party obligations before public distribution.

---

## 1. Why a decision is needed

The new APOS repository currently has no license grant. That is acceptable for private local development but blocks:

- Publishing the source.
- Distributing builds or container images.
- Accepting outside contributions with clear terms.
- Offering the new implementation as a hosted service with explicit rights.
- Merging or reusing code from the live MIT repository or acquisitions.

The live APOS source is MIT. The new repository is a separate implementation and must not inherit MIT by assumption.

---

## 2. Current facts

| Fact | Evidence |
| --- | --- |
| Root `package.json` license | `UNLICENSED` |
| Root `LICENSE` | Missing |
| Root `NOTICE` / `THIRD-PARTY-NOTICES.md` | Missing |
| Web package license | Missing/empty |
| API package metadata | No `pyproject.toml`; no license field |
| Root Git history | None |
| Author/ownership field | Blank |
| Contributor agreements | None found |
| Acquired projects | Five independent MIT repositories, not embedded in new images |
| Live project | MIT, copyright notice present |
| New default Python stack | No AGPL/GPL; `certifi` MPL-2.0 |
| New production web stack | No AGPL/GPL; build tooling has MPL/CC-BY items |
| Docker images | No project license/notice files; base-image notices not collected |

---

## 3. What a root license does and does not do

A root `LICENSE`:

- States the terms under which **APOS-owned code** may be used, modified and distributed.
- Does **not** relicense third-party dependencies.
- Does **not** override the acquisitions’ MIT licenses or their dependency obligations.
- Does **not** prove ownership; the owner must have the right to grant the license.
- Does **not** replace `THIRD-PARTY-NOTICES.md`, an SBOM or a privacy policy.

---

## 4. Options

### Option A — Proprietary / all rights reserved

**Terms:** No public reuse or redistribution without a separate agreement. Source may remain private or be published for reference only under explicit restrictions.

| Dimension | Assessment |
| --- | --- |
| Fit for commercial product | Strong |
| Fit for open collaboration | Weak |
| Compatibility with live MIT code reuse | MIT code may be included with its copyright/permission notice, subject to provenance review; the new repository does not inherit MIT by assumption |
| Third-party obligations | Still apply |
| Implementation | Add proprietary `LICENSE`/terms, keep `UNLICENSED` in package metadata or use `SEE LICENSE IN LICENSE` |
| Main risk | Unclear ownership/contractor rights must be resolved first |

**This is the safest interim default** while ownership is undocumented, because it grants nothing accidentally.

### Option B — MIT

**Terms:** Permissive use, modification and redistribution with copyright/permission notice.

| Dimension | Assessment |
| --- | --- |
| Alignment with live APOS | Strong — same license family |
| Commercial use | Allowed |
| Closed-source derivative | Allowed |
| Patent grant | No explicit patent grant |
| Attribution | Required |
| Compatibility with dependencies | Generally compatible with MIT/ISC/BSD/Apache; MPL/CC-BY notices still required; AGPL/GPL must stay out |
| Main risk | Requires confirmed ownership of all new code; easy to lose control of proprietary differentiators |

**Viable only after written ownership confirmation.** Do not add MIT merely because the live project is MIT.

### Option C — Apache-2.0

**Terms:** Permissive, with an express patent grant and NOTICE requirements.

| Dimension | Assessment |
| --- | --- |
| Commercial use | Allowed |
| Patent grant | Yes |
| Attribution/NOTICE | Stronger obligations |
| Compatibility with live MIT | Generally compatible for combined distribution, but each file/project retains its license |
| Main risk | More notice/patent machinery; still requires ownership confirmation |

Appropriate if patent protection and a more formal open-source posture are desired.

### Option D — AGPL-3.0

**Terms:** Strong network copyleft; source-offer obligations for modified/combined network services.

| Dimension | Assessment |
| --- | --- |
| Open-source service | Possible |
| Closed commercial product | **Incompatible with the usual proprietary model** |
| Compatibility with live MIT | One-way: MIT code can be included in AGPL, but the result is AGPL |
| Third-party AGPL engines | Would align with an AGPL strategy, but still requires deliberate review |
| Main risk | Changes the entire product/business model; not a casual choice |

Only choose this if strong copyleft is an explicit product decision.

### Option E — Dual licensing

**Terms:** Offer both proprietary and open-source (e.g., AGPL) terms.

| Dimension | Assessment |
| --- | --- |
| Commercial flexibility | High |
| Ownership requirements | Must own all code or have contributor agreements |
| Legal/ops complexity | High |
| Main risk | Cannot dual-license third-party or unassigned contributions |

Not realistic until ownership, contribution and dependency policies are in place.

---

## 5. Comparison

| Criterion | Proprietary | MIT | Apache-2.0 | AGPL-3.0 | Dual |
| --- | --- | --- | --- | --- | --- |
| Public source allowed | Optional | Yes | Yes | Yes | Yes |
| Closed derivatives | Yes | Yes | Yes | No (network copyleft) | Yes |
| Patent grant | Contract-dependent | No | Yes | Yes | Contract-dependent |
| Attribution burden | Contract-dependent | Low | Medium (NOTICE) | Medium | High |
| Commercial SaaS | Yes | Yes | Yes | Source obligations | Yes |
| Contributor agreements | Recommended | Recommended | Recommended | Required for dual | Required |
| Fit with current undocumented ownership | **Best interim** | Risky | Risky | Risky | Not ready |

---

## 6. Recommendation

### Interim

**Keep `UNLICENSED` and do not publish or distribute the new repository.** This is the only defensible state while ownership is undocumented.

### Final decision path

1. Obtain a written ownership attestation from the owner.
2. Confirm no contractor/employee/third-party claims block licensing.
3. Decide the product model:
   - **Commercial/closed:** proprietary terms.
   - **Open source/permissive:** MIT or Apache-2.0.
   - **Open source/network copyleft:** AGPL-3.0 only with a deliberate business decision.
4. If MIT is chosen, align the copyright line with the actual owner and retain the live MIT notices where applicable.
5. Add `THIRD-PARTY-NOTICES.md` and an SBOM regardless of choice.
6. Obtain legal review before public distribution.

**Recommended default if the owner wants open source:** **MIT**, because it aligns with the live project and is simple.  
**Recommended default if the owner wants commercial control:** **proprietary/all rights reserved**.  
**Not recommended without a specific strategy:** AGPL or dual licensing.

---

## 7. Ownership attestation required before any license

The owner must confirm in writing:

- [ ] I own or have the right to license all new APOS web/API/deployment code.
- [ ] No employee, contractor or third party has an unresolved claim to the code.
- [ ] Any adapted code (live repository, pdfsmith, acquisitions) is identified and permission/license obligations are understood.
- [ ] I have the right to use the APOS name/logo, or trademark clearance is a separate tracked task.
- [ ] I approve the chosen distribution model (private, public source, hosted service, commercial).
- [ ] I approve the root license/terms and third-party notice policy.

No attestation has been signed or invented.

---

## 8. Changes required after approval

Do **not** apply these changes yet.

| Change | Proprietary | MIT/Apache-2.0 |
| --- | --- | --- |
| Root `LICENSE` | Proprietary terms | Full license text |
| `package.json` `license` | `UNLICENSED` or `SEE LICENSE IN LICENSE` | `MIT` or `Apache-2.0` |
| Web package license | Match root | Match root |
| API `pyproject.toml` | Add project metadata/license | Add project metadata/license |
| `THIRD-PARTY-NOTICES.md` | Required | Required |
| `NOTICE` | Optional/contract | Required for Apache-2.0 |
| README license section | Required | Required |
| Contributor policy | Required for outside contributions | Required for outside contributions |
| SBOM | Required per release | Required per release |

---

## 9. Approval record

| Field | Value |
| --- | --- |
| Decision | **Pending** |
| Approved license/terms | — |
| Owner/authorized signatory | — |
| Date | — |
| Legal reviewer | — |
| Distribution model | — |
| Notes | — |

No license has been assigned. No root `LICENSE` file has been created.

---

## 10. Open questions

1. Is the new repository owned by the same person/entity as the live MIT repository?
2. Will the new repository be private, public, commercial, or internal-only?
3. Is a patent grant important (Apache-2.0) or is simplicity preferred (MIT)?
4. Will outside contributions be accepted? If so, what CLA/DCO?
5. Is any code intended to be copied from the live MIT repository or acquisitions?
6. What is the trademark/branding plan for “APOS”?
7. Who approves dependency/license exceptions?

Until these are answered, the repository remains **UNLICENSED** and non-distributable.
