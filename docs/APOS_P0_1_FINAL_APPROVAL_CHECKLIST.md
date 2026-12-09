# APOS P0.1 Final Approval Checklist

**Date:** 24 November 2026  
**Status:** **UNSIGNED — no approval has been granted**  
**Decision in force:** Option C — both deployments remain independent  
**Purpose:** Owner sign-off gate before P1 implementation, Git initialization, licensing or distribution

> **Phase 2.0 audit note (25 November 2026):** This checklist remains unsigned. P1.1–P1.5 were completed under the master assignment, but no D1–D8 approval is recorded here. All eight decisions remain **PENDING OWNER DECISION**; see `docs/APOS_P2_0_OWNER_DECISION_DASHBOARD.md`.

---

## 1. How to use this checklist

- The owner records **Approve / Reject / Defer / Approve with conditions** for each decision.
- Conditions must be written.
- No feature, license, notice, Git repository or AI integration may proceed on an implied approval.
- This document does not constitute legal advice or a legal clearance.

### Decision package documents

- `docs/APOS_P0_1_OWNER_DECISION_REGISTER.md`
- `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md`
- `docs/APOS_P0_1_AI_PROVIDER_DECISION.md`
- `docs/APOS_P0_1_GIT_INITIALIZATION_PLAN.md`
- `docs/APOS_P0_1_P1_IMPLEMENTATION_ORDER.md`
- `docs/APOS_P0_1_FINAL_APPROVAL_CHECKLIST.md` (this document)

---

## 2. Decision approvals

| ID | Decision | Recommended option | Owner decision | Conditions/notes |
| --- | --- | --- | --- | --- |
| **D1** | Ownership/provenance attestation | Written attestation before licensing | ☐ Approve ☐ Reject ☐ Defer | |
| **D2** | Root license/terms | Keep `UNLICENSED` until D1; then proprietary/MIT/Apache-2.0 | ☐ Approve ☐ Reject ☐ Defer | |
| **D3** | Third-party notices/SBOM | Approve notice structure + per-release SBOM | ☐ Approve ☐ Reject ☐ Defer | |
| **D4** | Acquisition handling | Exclude `acquisitions/`; keep independent; pin commits | ☐ Approve ☐ Reject ☐ Defer | |
| **D5** | AI architecture/privacy | Local-first; external AI disabled until approved | ☐ Approve ☐ Reject ☐ Defer | |
| **D6** | Git initialization | Wait for D1–D4; private repository; corrected ignores | ☐ Approve ☐ Reject ☐ Defer | |
| **D7** | P1 implementation authorization | Page operations first; AI after D5 | ☐ Approve ☐ Reject ☐ Defer | |
| **D8** | Legal review | Before public distribution/commercial release | ☐ Approve ☐ Reject ☐ Defer | |

---

## 3. D1 — Ownership/provenance checklist

- [ ] Owner identity/entity recorded.
- [ ] First-party web code covered.
- [ ] First-party API code covered.
- [ ] Deployment/scripts/docs covered.
- [ ] Employee/contractor claims disclosed.
- [ ] AI-assisted code disclosed.
- [ ] Live/apacquisition code reuse disclosed (if any).
- [ ] Five MIT acquisitions’ provenance and pins recorded.
- [ ] Third-party dependencies acknowledged.
- [ ] Attestation reviewed by counsel (recommended).
- [ ] Attestation signed (separate action; not performed here).

**Draft attestation:** `docs/APOS_P0_1_LICENSE_AND_OWNERSHIP_OPTIONS.md` (unsigned).

---

## 4. D2 — License/terms checklist

- [ ] Distribution model chosen (private/public/commercial).
- [ ] Proprietary vs MIT vs Apache-2.0 vs remain `UNLICENSED` chosen.
- [ ] Contribution policy chosen (CLA/DCO/none).
- [ ] Patent/trademark considerations reviewed.
- [ ] Third-party compatibility reviewed.
- [ ] Root `LICENSE` text approved (not created yet).
- [ ] Package metadata updates approved.
- [ ] Legal review completed.

Current state: **`UNLICENSED`, no `LICENSE`.** Do not change until D1/D2 approval.

---

## 5. D3 — Notices/SBOM checklist

- [ ] `THIRD-PARTY-NOTICES.md` structure approved.
- [ ] MIT/ISC/BSD copyright notices included.
- [ ] Apache-2.0 NOTICE obligations included.
- [ ] MPL-2.0 (`certifi`; build `lightningcss`) notices/source policy approved.
- [ ] CC-BY-4.0 (`caniuse-lite`) attribution policy approved.
- [ ] PSF-2.0/PDFium/Python notices included.
- [ ] Tesseract/Tesseract data notices included.
- [ ] nginx/Alpine/Debian base-image notices collected.
- [ ] `pdfplumber` metadata gap resolved.
- [ ] SBOM format/tool chosen (CycloneDX or SPDX).
- [ ] Per-release SBOM policy approved.
- [ ] No AGPL/GPL in default images verified per release.
- [ ] Notice file publication approved (not created yet).

---

## 6. D4 — Acquisition handling checklist

- [ ] `acquisitions/` excluded from APOS root Git.
- [ ] Five remotes/commits recorded in provenance docs.
- [ ] LICENSE/NOTICE files retained in clones.
- [ ] No upstream code copied into APOS without review.
- [ ] No submodules added unless explicitly approved.
- [ ] No acquired repository modified/deleted.
- [ ] Local clones backed up/preserved.

Recommended structure: independent clones + provenance manifest; no gitlinks.

---

## 7. D5 — AI architecture/privacy checklist

- [ ] Generative AI in scope? Yes/No.
- [ ] Default mode chosen: none / browser / local-hosted / external / hybrid.
- [ ] Provider(s) approved or explicitly none.
- [ ] Contract/DPA/retention/residency reviewed.
- [ ] Data categories allowed to leave device defined.
- [ ] Consent UX approved.
- [ ] Server-side credential storage approved.
- [ ] Request limits/timeouts/rate limits approved.
- [ ] Prompt-injection defenses approved.
- [ ] Output validation/sanitization approved.
- [ ] No automatic consequential actions enforced.
- [ ] Fallback policy approved.
- [ ] Cost ceiling/budget approved.
- [ ] Security/privacy tests planned.
- [ ] No provider integrated or contacted.

Current state: **local extractive only; external AI disabled.**

---

## 8. D6 — Git initialization checklist

- [ ] D1–D4 approved.
- [ ] `.gitignore` corrections approved:
  - `!deploy/env/.env.production.example`
  - `acquisitions/`
  - `test-results/`, `playwright-report/`, `coverage/`, `*.log`
  - `.next/`, `.wrangler/`
  - `*.pem`, `*.key`, `*.pfx`, `*.p12`
- [ ] Pre-Git source/config backup created and verified.
- [ ] Secret scan plan approved.
- [ ] Large-file scan plan approved.
- [ ] `git add -n` dry-run reviewed.
- [ ] No secrets/env/certs/backups/builds/acquisitions staged.
- [ ] Private remote policy approved.
- [ ] No public remote.
- [ ] No push until explicit approval.

Current state: **no `.git`, no staging, no commit, no remote.**

---

## 9. D7 — P1 implementation authorization checklist

- [ ] D1–D4 approved.
- [ ] D6 approved or a documented local-only exception.
- [ ] First slice approved: Delete → Duplicate → Add Blank Pages.
- [ ] Compress PDF approved.
- [ ] PDF Forms/Redact/Document Passport approved in order.
- [ ] AI features explicitly deferred until D5.
- [ ] Feature acceptance criteria/tests approved.
- [ ] No feature marked available before validation.
- [ ] No code copied from live/acquisitions.

Recommended order: page operations → Compress → Forms → Redact → Document Passport → AI foundation → AI Assistant → Generative Summary → AI Document Agent.

---

## 10. D8 — Legal review checklist

Qualified counsel should review:

- [ ] Ownership/chain of title and contributor assignments.
- [ ] Root license/terms and distribution model.
- [ ] AGPL/commercial boundary (live optional backend, acquisitions).
- [ ] Third-party notices, MPL/CC-BY/Apache/PSF/PDFium obligations.
- [ ] Base-image/container distribution obligations.
- [ ] Trademark/name/logo clearance for “APOS.”
- [ ] AI provider contract, DPA, retention/training/residency.
- [ ] Privacy policy/consent disclosures.
- [ ] Export/security obligations if applicable.
- [ ] Contributor policy/CLA.

**No legal clearance is claimed.**

---

## 11. Preservation verification

| Check | Result |
| --- | --- |
| Live APOS `https://apos.nxtgensec.org` | HTTP 200, Cloudflare |
| New APOS `http://127.0.0.1:8080` | Healthy |
| Authoritative backup `20261123T073821Z` | Last verifier run PASS (79 artifacts / 184 checks) |
| Incomplete backup `20261123T073753Z` | Present; not used |
| Root `.git` | Absent |
| Root `LICENSE` | Absent |
| Root `THIRD-PARTY-NOTICES.md` | Absent |
| AI provider/key/external request | None |
| Production changes | None |

---

## 12. Owner approval record

| Field | Value |
| --- | --- |
| Owner/authorized signatory | — |
| Title/entity | — |
| Date | — |
| Distribution model | — |
| Root license decision | — |
| AI mode decision | — |
| P1 first slice | — |
| Git initialization approved? | — |
| Legal review scheduled? | — |
| Signature | — |

**This checklist is unsigned. No approval is implied.**

---

## 13. Stop conditions

Do not proceed if:

- Ownership is unresolved.
- Root license/terms are unresolved and distribution is requested.
- Notice/SBOM policy is unresolved and distribution is requested.
- Acquisition handling is unresolved.
- AI provider/consent is unresolved and AI work is requested.
- Git dry-run shows secrets/backups/builds/acquisitions.
- Any production/DNS/Cloudflare/TLS change is proposed without separate authorization.
- The live or local deployment is unhealthy.

P1 may begin only after explicit owner approval of the required decisions and the first implementation slice.
