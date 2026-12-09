# APOS P2.0 — Owner Decision Dashboard

**Date:** 25 November 2026  
**Status:** Decision preparation only — **no decision is approved, signed, rejected or deferred**  
**Decision in force:** Option C — the existing live APOS and the new local APOS remain completely independent  
**Current gate index:** This dashboard is the P2.0 decision-status index; `docs/APOS_MASTER_APPROVAL_GATES.md` remains the execution gate summary. Historical P0.1 documents remain the detailed evidence package.  
**Related:** `docs/APOS_P0_1_OWNER_DECISION_REGISTER.md`, `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md`, `docs/APOS_P0_1_AI_PROVIDER_DECISION.md`, `docs/APOS_P0_1_GIT_INITIALIZATION_PLAN.md`, `docs/APOS_P0_1_FINAL_APPROVAL_CHECKLIST.md`, `docs/APOS_MASTER_APPROVAL_GATES.md`

> **Post-P3.2A update (25 November 2026):** The owner explicitly authorized P3.2A PDF to Markdown; it is implemented and verified as Available. P3.3–P3.9 remain unauthorized. The D1–D8 statuses below remain the governance record; P3.2A is a specific implementation authorization, not a blanket D7 approval.

> This is an engineering, provenance and privacy decision package — not legal advice. A qualified lawyer should review ownership, licensing, third-party obligations, trademarks and any AI provider terms before public distribution or commercial release.

---

## 1. Current APOS status

| Item | Verified state |
| --- | --- |
| Product | APOS — Advanced Professional Office Suite |
| New implementation | React/Vite/TypeScript frontend + Python FastAPI backend, local Docker |
| Existing live APOS | `https://apos.nxtgensec.org` — independent; not modified |
| Local APOS | `http://127.0.0.1:8080` — healthy |
| Studios | 15 |
| Registered tools | 55 (post-P3.2A) |
| Available | 50 (post-P3.2A) |
| Conditional | 1 — `office-to-pdf` (LibreOffice absent) |
| Planned | 4 — `translate-document`, `ai-assistant`, `generative-summary`, `ai-document-agent` |
| P1.1–P1.5 | Complete and verified |
| P2 AI foundation/security | Architecture and dormant contract complete; AI runtime disabled |
| P3.1 feature-gap audit | Complete |
| P3.2A PDF to Markdown | Implemented and verified; Available |
| P3.3-P3.9 implementation | Not implemented; not authorized |
| Root license | `UNLICENSED`; no `LICENSE` |
| Third-party notices / SBOM | Not created or published |
| Git | No root `.git`; no remote |
| AI provider / keys / external requests | None |
| Public deployment | Not performed |

No tool is marked Available because of a planned or partially implemented feature.

---

## 2. Decision status summary

| ID | Decision | Status | Approval evidence found | Primary effect if unresolved |
| --- | --- | --- | --- | --- |
| **D1** | Ownership and provenance | **PENDING OWNER DECISION** | None | Blocks root license and distribution claims |
| **D2** | Root license and terms | **PENDING OWNER DECISION** | None | Repository remains `UNLICENSED` |
| **D3** | Third-party notices and SBOM | **PENDING OWNER DECISION** | None | Release packaging/distribution blocked |
| **D4** | Acquired repository handling | **PENDING OWNER DECISION** | None | Git consolidation and distribution blocked |
| **D5** | AI provider and privacy policy | **PENDING OWNER DECISION** | None | All generative AI runtime remains disabled |
| **D6** | Git initialization and private remote | **PENDING OWNER DECISION** | None | No version history or remote |
| **D7** | Future development authorization | **PENDING OWNER DECISION** | P3.2A specifically authorized and implemented | P3.3-P3.9 implementation remains unauthorized |
| **D8** | Qualified legal review | **PENDING OWNER DECISION** | None | Public/commercial release blocked |

**All eight decisions are `PENDING OWNER DECISION`.** The repository contains no signed owner approval, approval date, selected option or decision reference for any of them.

### Status definitions

| Status | Meaning |
| --- | --- |
| **PENDING OWNER DECISION** | No verifiable owner decision is recorded. |
| **APPROVED** | The owner has recorded approval, identity, date and decision reference. |
| **REJECTED** | The owner has recorded rejection and the reason. |
| **DEFERRED** | The owner has explicitly deferred with a review date or triggering condition. |
| **BLOCKED** | The decision cannot be made until a named prerequisite is resolved. |

Dependency-blocked items remain `PENDING OWNER DECISION` until the owner formally acts. No item is marked `BLOCKED` in this dashboard merely because another decision must come first.

---

## 3. Decision dependencies

```text
D1 Ownership
  -> D2 Root license/terms
       -> D3 Notices/SBOM publication
  -> D4 Acquisition handling
       -> D6 Git initialization/private remote
  -> D7 Future non-AI development authorization
       -> P3.2+ implementation (after readiness gates)

D5 AI provider/privacy
  -> AI runtime portions of D7
       -> P2.2 AI Assistant
       -> P2.3 Generative Summary
       -> P2.4 AI Document Agent
       -> Translate Document

D1–D5 + D8
  -> public distribution / commercial release
```

| Prerequisite | Blocks | Reason |
| --- | --- | --- |
| D1 | D2, D6, distribution | No proven chain of title |
| D2 | D3 publication, distribution | No distribution terms |
| D3 | release packaging | Attribution/SBOM obligations unresolved |
| D4 | D6, clean root history | Foreign Git histories and license boundaries |
| D5 | all generative AI runtime | No provider, consent or data policy |
| D6 | collaborative/versioned development | No history or remote |
| D7 | P3.2–P3.9 implementation | No explicit scope authorization |
| D8 | public/commercial release | No qualified legal review |

---

## 4. Decision sheets

### D1 — Ownership and provenance

**Why it matters:** APOS cannot safely assign a license, publish source, accept contributions or distribute binaries without a documented chain of title. The new code has no Git history, author metadata, copyright headers, contributor records or written assignments.

**Evidence required**

- Owner identity/entity and authority to act.
- Written confirmation covering `apps/apos-web/`, `apps/apos-api/`, `deploy/`, `scripts/`, `docs/` and root manifests/configuration.
- Disclosure of employee, contractor, collaborator or third-party claims.
- Disclosure of AI-assisted code generation that may affect ownership.
- Identification of any code adapted from the live APOS, pdfsmith, the five acquisitions or another source, with permission/license obligations.
- Confirmation that the five acquisitions remain independent MIT projects and are not relicensed by APOS.
- Intended distribution model.
- Signature, name/title and date.

**Options**

1. Single-owner attestation covering all new code.
2. Entity ownership supported by employee/contractor assignments.
3. Contributor policy/CLA before accepting outside code.
4. Defer and keep the repository private/`UNLICENSED`.

**Technical recommendation — not an approval:** Option 1 or 2, in writing and factually complete, before D2. Add a contributor policy before accepting outside contributions.

**If approved:** D2 and D6 can proceed; licensing and distribution discussions become possible; ownership accountability is recorded.

**If delayed:** The repository remains private and `UNLICENSED`; D2, D3 publication and D6 are blocked; legal debt accumulates.

**Evidence/documents needed:** `docs/APOS_PROVENANCE_INVENTORY.md`, `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md`, source inventory, dependency audit, completed attestation, distribution-model decision.

**Dependencies:** None. D1 is the first gate.

#### D1 owner attestation template — blank and unsigned

> Template only. Do not sign, publish or treat as evidence until every statement is confirmed. This is not a legal document.

```text
APOS Ownership and Provenance Attestation — TEMPLATE (UNSIGNED)

Owner/entity: ____________________________________________________________
Authority/capacity: ______________________________________________________
Repository location: _____________________________________________________
Date: ____________________________________________________________________

I confirm that:

1. I own or have the right to license the first-party source in:
   apps/apos-web/, apps/apos-api/, deploy/, scripts/, docs/, and root
   manifests/configuration.

2. No employee, contractor, collaborator or third party has an unresolved
   ownership claim over this code, except:
   ________________________________________________________________________
   ________________________________________________________________________

3. Any code adapted from the live APOS, pdfsmith, the acquisitions or any
   other source is identified below, with permission/license obligations:
   ________________________________________________________________________
   ________________________________________________________________________

4. Any AI-assisted code generation that may affect ownership is disclosed:
   ________________________________________________________________________
   ________________________________________________________________________

5. The five acquisition repositories remain independent MIT projects. They
   are not relicensed by APOS; their LICENSE/NOTICE files are retained.

6. Third-party dependencies remain under their own licenses. APOS does not
   relicense them.

7. The new repository does not inherit the live project's MIT license by
   assumption.

8. Intended distribution model (check one):
   [ ] Private/internal only
   [ ] Public source
   [ ] Commercial hosted service
   [ ] Commercial binary/container distribution
   [ ] Other: ____________________________________________________________

9. Root license preference (check one):
   [ ] Proprietary/all rights reserved
   [ ] MIT
   [ ] Apache-2.0
   [ ] Remain UNLICENSED for now
   [ ] Other: ____________________________________________________________

Signature: ______________________________________________________________
Name/title: _____________________________________________________________
Date: ___________________________________________________________________
```

| D1 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Selected option | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Title/entity | — |
| Date | — |
| Decision record/reference | — |

---

### D2 — Root license and terms

**Why it matters:** The repository is `UNLICENSED`, with no root `LICENSE`. Private local use is possible, but public source, hosted service, binary distribution and outside contributions lack explicit terms. A root license does not relicense dependencies or acquisition code.

**Options**

| Option | What it allows | Main implications | Best fit |
| --- | --- | --- | --- |
| **Proprietary / all rights reserved** | Owner-controlled use; source optional under explicit terms | Strong commercial control; contributions require contracts; third-party obligations still apply | Commercial/closed product |
| **MIT** | Use, modification, distribution, closed derivatives with copyright/permission notice | Simple and compatible with much of the stack; no explicit patent grant; competitors may reuse | Open-source alignment with the live project |
| **Apache-2.0** | Permissive use with license/NOTICE and an explicit patent grant | More formal NOTICE/contribution administration | Open source with patent protection |
| **Remain `UNLICENSED`** | Owner-only by default; no public distribution grant | Safest interim state; no collaboration/distribution | While D1 is unresolved |

AGPL-3.0 is not one of the requested options and would impose network copyleft; it is not recommended without a deliberate business strategy and legal review.

**Technical recommendation — not an approval:** Remain `UNLICENSED` until D1 is approved. Then choose proprietary for a commercial/closed product, or MIT/Apache-2.0 for open source. Do not inherit the live project's MIT license by assumption.

**If approved:** A root `LICENSE`, package metadata and distribution terms can be prepared; D3 publication and distribution become possible after the other gates.

**If delayed:** No root license is created; public source and distribution remain prohibited; the repository stays private.

**Evidence/documents needed:** Signed D1 attestation, distribution model, contribution policy, third-party compatibility review, legal review, approved license text.

**Dependencies:** D1; D8 for public/commercial release.

| D2 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Selected option | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

### D3 — Third-party notices and SBOM

**Why it matters:** Distribution requires attribution and license compliance for runtime dependencies, transitive packages and base images. An SBOM improves vulnerability response and release reproducibility. No final notice file or SBOM exists.

**Required notice categories**

- MIT/ISC/BSD copyright and permission notices.
- Apache-2.0 license and NOTICE material (including PDF.js/Tesseract.js).
- MPL-2.0 obligations for `certifi` and build tooling such as `lightningcss`.
- CC-BY-4.0 attribution for build data such as `caniuse-lite`.
- PSF-2.0/Python notices.
- PDFium/`pypdfium2` and bundled third-party notices.
- Tesseract.js and `@tesseract.js-data/eng`.
- nginx/Alpine/Debian base-image notices.
- Acquired projects only if ever distributed; otherwise excluded.
- Build-only tooling carve-outs.

**SBOM proposal:** CycloneDX JSON primary, SPDX optional; scope includes web build, API image, web image and OS/base packages; generated before image publication; stored as a release artifact; reviewed for new/changed licenses and AGPL/GPL; release blocked if missing or unresolved.

**Options**

1. Approve a `THIRD-PARTY-NOTICES.md` structure and per-release SBOM.
2. Approve per-release SBOM only and defer the notice file.
3. Defer both and keep the repository private/non-distributed.

**Technical recommendation — not an approval:** Option 1 plus per-release SBOM; keep the repository private until the notice file and image notices are approved.

**If approved:** Release packaging can proceed subject to D1/D2 and legal review; attribution and vulnerability-response obligations are defined.

**If delayed:** Distribution remains blocked; attribution/legal risk remains; release packaging has no approved artifact.

**Evidence/documents needed:** `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md`, dependency trees, image contents, SBOM tool selection, notice template, legal review of MPL/CC-BY/Apache/PDFium obligations.

**Dependencies:** D1/D2 for publication; D8 for distribution.

| D3 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Selected option | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

### D4 — Acquired repository handling

**Why it matters:** Five independent MIT repositories sit under `acquisitions/`, each with its own `.git`. They are research references, not APOS modules, and are not copied into the production images. Their native/dependency caveats include GPL/AGPL/LGPL components that must not be imported accidentally.

**Current acquisition state**

| Project | Local directory | Pinned HEAD | Project license | Key caveat | In APOS images? |
| --- | --- | --- | --- | --- | --- |
| OffPDF | `acquisitions/offpdf/` | `51cb4c48e01eb85a43d55944e4af9227d5252858` | MIT | Poppler GPL, x265 GPL, libheif/libde265 LGPL | No |
| Parchment | `acquisitions/parchment/` | `ef3f023c3870f0c524131f89909466db15b6a991` | MIT | CDN libraries, analytics, AI model links | No |
| PDF Master | `acquisitions/pdf-master/` | `2f30324c36b6696c015b8560745a3f088b02a4e3` | MIT | PyMuPDF AGPL/commercial, Ghostscript AGPL | No |
| PDF Toolkit | `acquisitions/pdf-toolkit/` | `b21aee4958671ab84b566e34d8595c6f03448efb` | MIT | Go dependency notices | No |
| S-PDF | `acquisitions/s-pdf/` | `30624b536a7df4425e4699ef1ab98f31cb5f8b18` | MIT | Converter uses PyMuPDF AGPL/commercial | No |

One acquisition working tree (`offpdf/src-tauri/Cargo.toml`) reports as modified solely because of a line-ending normalization status; the content diff is empty. No acquisition content was changed in P2.0.

**Options**

1. Exclude `acquisitions/` from the APOS root Git repository; keep independent clones and pin commits in provenance docs.
2. Add as Git submodules at pinned commits.
3. Vendor into APOS (not recommended).

**Technical recommendation — not an approval:** Option 1 for the initial repository. Keep the clones independent, retain their LICENSE/NOTICE files, record the pins, and never `git add acquisitions/`. Revisit submodules only if reproducibility requires it.

**If approved:** D6 can proceed without foreign Git histories or accidental relicensing; the boundary between research references and APOS source is explicit.

**If delayed:** D6 remains blocked or risks accidentally including nested repositories; distribution provenance remains ambiguous.

**Evidence/documents needed:** `docs/APOS_PROVENANCE_INVENTORY.md`, `docs/APOS_P0_1_GIT_INITIALIZATION_PLAN.md`, Dockerfile copy review, acquisition LICENSE retention, owner-approved exclusion policy.

**Dependencies:** D1 for provenance; D6 for repository initialization.

| D4 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Selected option | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

### D5 — AI provider and privacy policy

**Why it matters:** Generative AI can expose document text to a provider, create retention/training/residency obligations, require credential management and introduce prompt-injection, hallucination and cost risks. New APOS currently has no generative AI runtime; the local extractive summarizer makes no external request.

**Options**

| Option | Data exposure | Advantages | Disadvantages |
| --- | --- | --- | --- |
| **D5-A — No generative AI now; local extractive only** | None | Safest, lowest cost, already available | No generative differentiation |
| **D5-B — Browser-local AI** | Document text stays in browser after model download | Strong privacy; offline potential; no provider key | Large downloads, weaker devices, model licensing and quality limits |
| **D5-C — Self-hosted AI** | Controlled host/network; no third-party egress | Larger context, operator-controlled retention | GPU/hardware and operations burden |
| **D5-D — External AI with explicit consent** | Minimized text leaves the device to an approved provider | Highest quality/provider scaling | Contract/DPA, retention/residency, key management, cost, vendor risk |
| **D5-E — Hybrid local-first + optional external** | Depends on user choice | Flexible quality/privacy trade-off | Most complex consent, routing and testing |

**Required controls for any external mode:** explicit per-request consent; provider/model/purpose/retention disclosure; text-only minimized transfer; no original file by default; server-side key only; provider/model allowlist; timeout/cancellation/retry-once; rate limits and cost budget; prompt-injection defenses with no tool authority; output sanitization; metadata-only logs; local extractive fallback.

**Technical recommendation — not an approval:** D5-A now. Evaluate D5-B before any external provider. Keep external AI disabled until provider terms, DPA/retention/residency, consent UX, key management, security tests and evaluation thresholds are approved. Sarvam is a candidate, not an approved provider.

**If approved:** Only the selected mode may be designed/implemented, and only after the associated consent, key, security and evaluation gates. Approval of D5 alone does not make AI tools Available.

**If delayed:** AI Assistant, Generative Summary, AI Document Agent and Translate Document remain Planned; external AI, provider SDKs, keys, model downloads and mock outputs remain prohibited.

**Evidence/documents needed:** `docs/APOS_P0_1_AI_PROVIDER_DECISION.md`, `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`, `docs/APOS_P2_AI_FOUNDATION.md`, `docs/APOS_P2_AI_SECURITY_AND_PRIVACY.md`, `docs/APOS_P2_AI_EVALUATION.md`, provider contract/DPA if external, consent copy, cost ceiling.

**Dependencies:** None for the decision; D7 for AI runtime implementation; D8 for external provider terms/public release.

| D5 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Selected mode | — |
| Approved provider(s) | — |
| Data categories allowed to leave device | — |
| Retention/training/residency terms | — |
| Cost/rate-limit ceiling | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

### D6 — Git initialization and private remote

**Why it matters:** There is no root Git history or remote. Initializing before ownership/license/acquisition decisions would encode unresolved legal state into the first commit and risks committing secrets, builds, backups or foreign repositories.

**Current state and prerequisites**

| Check | State |
| --- | --- |
| Root `.git` | Absent |
| Root remote/commit history | None |
| Nested acquisition repositories | Five under `acquisitions/` |
| Root license | `UNLICENSED`; no `LICENSE` |
| Secret-bearing local env | `deploy/env/.env.production` exists; must remain untracked |
| `.gitignore` proposed corrections | **Not applied** |
| Pre-Git backup | P2.0 governance backup created; full pre-Git backup still required |
| Secret/large-file scan | Not performed for a Git import |

**`.gitignore` gaps identified**

- `.env.*` currently ignores `deploy/env/.env.production.example`; only `!.env.example` is re-included. Add `!deploy/env/.env.production.example`.
- `acquisitions/` is not wholly excluded; only selected subpaths are ignored. Add `acquisitions/` to avoid foreign histories/gitlinks.
- `test-results/`, `playwright-report/`, `coverage/`, `*.log`, `.next/`, `.wrangler/`, `*.pem`, `*.key`, `*.pfx`, `*.p12` are not all covered.

**Options**

1. Initialize after D1–D4 with corrected ignores and a private remote.
2. Initialize locally now as `UNLICENSED` with no remote.
3. Defer Git until after further implementation.

**Technical recommendation — not an approval:** Option 1. Resolve D1–D4, apply and review ignore corrections, create and verify a pre-Git source/config backup, run secret/large-file scans and a `git add -n` dry-run, then initialize privately. No public remote and no push without explicit approval.

**If approved:** Version history, provenance and collaboration become possible; the first commit records a resolved ownership/license state.

**If delayed:** No history or remote; manual backups only; collaboration and release traceability remain limited.

**Evidence/documents needed:** `docs/APOS_P0_1_GIT_INITIALIZATION_PLAN.md`, `docs/APOS_GIT_REPOSITORY_READINESS.md`, approved `.gitignore` changes, pre-Git backup checksum, secret/large-file scan results, private remote policy.

**Dependencies:** D1–D4; D6 precedes non-AI D7 work unless the owner records a local-only exception.

| D6 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Selected option | — |
| Remote type/location | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

### D7 — Future development authorization

**Why it matters:** P1.1–P1.5 are complete, but P3.2–P3.9 implementation has not been authorized. Without an explicit scope decision, work could expand into high-risk editors, conversion engines, AI or offline caching without agreed acceptance criteria.

**Current state**

- P1.1–P1.5: complete and verified.
- P2.1 AI foundation and P2.5 security/evaluation: architecture and dormant contract complete.
- P3.1 feature-gap audit: complete.
- P3.2–P3.9: not implemented; no registry entry marked Available.
- AI runtime: blocked by D5.
- No public deployment.

**Scope note:** P0.1 defined D7 as P1 implementation authorization. P2.0 retains the D7 ID but frames it as **future non-AI development authorization**, because P1.1–P1.5 are already complete under the master assignment. This reframing is not an approval.

**Options**

1. Authorize one bounded P3 slice at a time after readiness review.
2. Authorize a defined sequence of P3 slices.
3. Authorize AI runtime only after D5 (separate from non-AI P3).
4. Defer all P3 implementation.

**Technical recommendation — not an approval:** Authorize P3.2 PDF→Markdown first as a bounded, browser-local slice, after the owner accepts the readiness matrix and its acceptance criteria. Keep AI blocked under D5. Do not bundle broad P3 or editor/authoring approval into one decision.

**If approved:** The named slice may begin implementation with tests, independent output validation, security review, documentation and regression gates. Authorization does not make a feature Available before those gates pass.

**If delayed:** P3.3–P3.9 remain documentation/roadmap only. P3.2A remains Available with 55 tools (50 Available, 1 Conditional, 4 Planned).

**Evidence/documents needed:** `docs/APOS_P3_FEATURE_GAP_AUDIT.md`, `docs/APOS_P3_PDF_ENGINE_ROADMAP.md`, `docs/APOS_P3_CONVERSION_ENGINE.md`, `docs/APOS_P3_SPREADSHEET_STUDIO.md`, `docs/APOS_P3_PRESENTATION_STUDIO.md`, `docs/APOS_P2_0_DEVELOPMENT_READINESS_MATRIX.md`.

**Dependencies:** D1–D4 and D6 for a versioned implementation workflow, or a documented local-only exception; D5 for AI runtime.

| D7 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Authorized slice(s) | — |
| Explicitly excluded scope | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

### D8 — Qualified legal review

**Why it matters:** Ownership, licensing, third-party notices, AGPL boundaries, trademarks and AI provider terms require qualified review before public distribution or commercial release. This package is not legal advice and does not claim legal clearance.

**Questions requiring review**

- Ownership/chain of title and contributor assignments.
- Root license/terms and distribution model.
- AGPL/commercial boundary for the live optional backend and acquisitions.
- Third-party notices, MPL/CC-BY/Apache/PSF/PDFium obligations.
- Base-image/container distribution obligations.
- Trademark/name/logo clearance for “APOS.”
- AI provider contract, DPA, retention/training/residency, subprocessors.
- Privacy policy and consent disclosures.
- Export/security obligations, if applicable.
- Contributor policy/CLA.

**Options**

1. Schedule review before any public distribution.
2. Schedule review before commercial release only.
3. Defer and keep the product private/`UNLICENSED`.

**Technical recommendation — not an approval:** Option 1. Engage qualified counsel before public distribution or commercial release, and preferably before D2 is finalized.

**If approved:** A legal review is scheduled; it is not a legal clearance until completed and documented.

**If delayed:** Public distribution and commercial release remain blocked; private local use only.

**Evidence/documents needed:** `docs/APOS_P0_1_FINAL_APPROVAL_CHECKLIST.md`, D1–D5 decision records, dependency/notices audit, provider terms if any, trademark search, draft privacy/consent documents.

**Dependencies:** D1–D5 inputs; D8 gates public/commercial release.

| D8 decision record | Value |
| --- | --- |
| Status | **PENDING OWNER DECISION** |
| Review scope | — |
| Counsel/engagement | — |
| Conditions | — |
| Owner/authorized signatory | — |
| Date | — |
| Decision record/reference | — |

---

## 5. Consolidated owner approval record

**This table is blank on purpose. Do not fill it on the owner's behalf.**

| ID | Status | Selected option | Conditions | Owner/signatory | Date | Decision record/reference |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D2 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D3 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D4 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D5 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D6 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D7 | **PENDING OWNER DECISION** | — | — | — | — | — |
| D8 | **PENDING OWNER DECISION** | — | — | — | — | — |

**Attestation:** No decision, signature, date or approval is recorded by this dashboard. Recommendations are technical recommendations only.

---

## 6. What remains prohibited until the relevant decision

- Creating a root `LICENSE` or changing package license metadata (D1/D2).
- Publishing `THIRD-PARTY-NOTICES.md` or an SBOM (D1/D2/D3).
- Initializing Git, staging, committing, pushing or configuring a remote (D6).
- Copying or modifying acquisition code; adding submodules/vendoring (D4).
- Integrating an AI provider, SDK or key; downloading a model; making external AI requests; producing mock AI output (D5).
- Starting P3.2–P3.9 implementation (D7).
- Public deployment, DNS/Cloudflare/TLS/hosting changes or live-site modification (D7/D8 and separate infrastructure approval).
- Public or commercial distribution (D8).

## 7. Recommended next action

1. Owner reviews this dashboard and the detailed P0.1 package.
2. Owner resolves **D1** first with a factually complete attestation.
3. Owner records **D2**, **D3** and **D4** decisions with conditions.
4. Owner records **D6** only after D1–D4 and the `.gitignore`/backup/scan prerequisites are satisfied.
5. Owner records **D5** separately; keep external AI disabled unless a provider, consent, key-management and evaluation package is approved.
6. Owner records **D7** for one bounded P3 slice at a time; do not treat this dashboard as authorization.
7. Owner schedules **D8** before any public or commercial release.

No decision has been made by this document.
