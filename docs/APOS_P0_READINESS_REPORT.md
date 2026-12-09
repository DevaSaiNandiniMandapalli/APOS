# APOS P0 Readiness Report

**Date:** 24 November 2026  
**Decision in force:** Option C — both deployments preserved independently  
**Scope:** Ownership/provenance, licensing/notices, Git readiness, AI architecture/security, P1 technical designs  
**Status:** P0 preparation complete; **implementation and distribution remain blocked pending owner decisions**

---

## 1. Executive summary

P0 established the legal, provenance, repository and AI guardrails needed before APOS expands. No feature was implemented, no license was assigned, no Git repository was created, no external AI request was made and neither deployment was changed.

### Deployment preservation

| Deployment | Status |
| --- | --- |
| Live APOS `https://apos.nxtgensec.org` | HTTP 200, Cloudflare, unchanged |
| New APOS `http://127.0.0.1:8080` | Healthy; web/API containers healthy; API port internal |
| Authoritative backup | **PASS** — 79 artifacts, 184 checks, 0 failures at `2026-11-24T06:42:52Z` |
| Incomplete backup | `20261123T073753Z` — retained, not used |

### P0 outcome

| Workstream | Result |
| --- | --- |
| Ownership/provenance inventory | **Complete where evidence exists; ownership attestation still missing** |
| Third-party dependency/notice audit | **Complete for current production trees and images** |
| Root license decision | **Options prepared; no license assigned** |
| Git repository readiness | **Plan prepared; no repository initialized** |
| AI architecture comparison | **Complete; no provider selected** |
| AI privacy/security design | **Proposed; not implemented** |
| P1 technical designs | **Complete; not implemented** |

---

## 2. Findings

### 2.1 Ownership and provenance

- The new workspace has **no `.git` directory**, no remote, no commit history, no `AUTHORS`/`CONTRIBUTORS`/CLA and no author metadata.
- No copyright/SPDX headers were found in new web/API/scripts source.
- The only copyright text found in generated assets belongs to bundled third-party code (e.g., PDF.js/Microsoft), not APOS authorship.
- The live APOS source is a separate MIT project with a named copyright notice.
- The five acquisitions are independent MIT repositories with pinned commits and retained licenses.
- No evidence of copied code between live and new was found; a written provenance attestation is still required.

### 2.2 Licensing and notices

- New repository: **`UNLICENSED`**, no root `LICENSE`, no `THIRD-PARTY-NOTICES.md`.
- Web production tree: 158 packages; 157 permissive + first-party workspace package with no license field; **no AGPL/GPL**.
- Full web tree including build tooling: 261 packages; 257 permissive, 2 MPL-2.0 (`lightningcss`), 1 CC-BY-4.0 (`caniuse-lite`), 1 PSF-2.0 classifier-unknown (`argparse`).
- API image: 53 Python distributions; **no AGPL/GPL**; `certifi` MPL-2.0; `pdfplumber` metadata blank but upstream MIT; `pypdfium2` includes PDFium notices.
- Web image: nginx 1.27.4/Alpine 3.21.3; **no license/notice files** in the static root.
- Acquired projects: MIT, but native dependencies include GPL/AGPL; **not in new images**.
- Live optional backend: PyMuPDF/pdf2docx and Ghostscript AGPL/commercial components; not deployed and not in new images.
- No SBOM exists; base-image notices are not collected.

### 2.3 Git readiness

- `.gitignore` covers most dependencies/build/secret paths.
- **Gap:** `.env.*` ignores `deploy/env/.env.production.example`; the template needs a negation.
- **Gap:** `acquisitions/` is not ignored; nested `.git` directories would create gitlinks/foreign histories.
- **Gap:** `test-results/`, `playwright-report/`, `coverage/`, `*.log`, `.next/`, `.wrangler/` are not covered.
- Proposed exclusions and initial setup plan are documented; **nothing was initialized or staged**.

### 2.4 AI architecture

- New APOS has **no generative AI**; `summarize-document` is local extractive.
- Phase 9 network audit found **0 external document requests**.
- Three options compared:
  - A. Browser-local AI — strongest privacy, weak hardware/quality/context.
  - B. Locally hosted AI — controlled egress, high ops/hardware cost.
  - C. External provider with consent — strongest quality/language coverage, highest privacy/contract risk.
- **No provider is approved.** Sarvam is a candidate only; no API call or key was used.
- Proposed controls: provider abstraction, explicit consent, minimization, server-side credentials, limits/timeouts, prompt-injection defenses, output validation, no automatic actions.

### 2.5 P1 designs

Technical designs are complete for:

- AI foundation + AI Assistant.
- Generative Document Summary (while preserving local extractive summary).
- AI Document Agent.
- Fill PDF Form.
- Delete PDF Pages.
- Duplicate PDF Pages.
- Add Blank PDF Pages.
- Compress PDF.
- Redact PDF.
- Document Passport.

No design was implemented.

---

## 3. Decisions requiring owner approval

| # | Decision | Why it blocks | Recommended interim |
| ---: | --- | --- | --- |
| 1 | **Ownership attestation** for new web/API/deployment code | No chain of title; cannot license/distribute | Written owner statement |
| 2 | **Root license/terms** | New repo is `UNLICENSED`; no distribution rights | Keep `UNLICENSED`; choose proprietary/MIT/Apache after attestation |
| 3 | **Third-party notice policy** | No `THIRD-PARTY-NOTICES.md`; image notices missing | Approve creation of notice file + SBOM |
| 4 | **Acquisition handling** | Nested Git repos; license/dependency burden | Exclude `acquisitions/` from initial Git commit; pin commits |
| 5 | **AI mode/provider** | No approved provider/privacy model | Keep local extractive default; external AI disabled |
| 6 | **Consent/data policy** | External AI requires explicit consent/terms | Approve consent UX and data categories before integration |
| 7 | **Git initialization/remote** | No history; risk of committing secrets/acquisitions | Approve ignore rules, private remote, first-commit checklist |
| 8 | **P1 implementation authorization** | Designs only | Approve order/budget after P0 sign-off |
| 9 | **Legal review** | AGPL boundary, ownership, trademark, provider terms | Schedule before any public distribution |

No decision was assumed on the owner’s behalf.

---

## 4. P0 readiness matrix

| Gate | Status | Evidence |
| --- | --- | --- |
| Live deployment preserved | **PASS** | HTTP 200, no changes |
| Local deployment preserved | **PASS** | Healthy on loopback |
| Backup verified | **PASS** | 79 artifacts / 184 checks |
| Provenance inventory | **PARTIAL** | Locations/known sources documented; new-code ownership missing |
| Direct/transitive dependency audit | **PASS** | Production Node/Python/image trees reviewed |
| Third-party notice file | **BLOCKED** | Pending policy/ownership |
| Root license | **BLOCKED** | Decision pending |
| Git repository | **NOT STARTED** | Plan ready |
| AI options comparison | **PASS** | Three modes compared |
| AI provider approval | **BLOCKED** | No provider selected |
| AI security design | **PASS (design)** | Architecture proposed |
| P1 technical designs | **PASS (design)** | Ten feature designs |
| P1 implementation | **NOT AUTHORIZED** | No code written |
| Public deployment | **NOT AUTHORIZED** | Option C only |

### P0 artifacts

| Document | Purpose |
| --- | --- |
| `docs/APOS_PROVENANCE_INVENTORY.md` | Source, authorship, license and attribution inventory |
| `docs/APOS_THIRD_PARTY_NOTICES_AUDIT.md` | Direct/transitive dependency and Docker image notice audit |
| `docs/APOS_ROOT_LICENSE_DECISION.md` | License options and owner approval record |
| `docs/APOS_GIT_REPOSITORY_READINESS.md` | Ignore rules, acquisition handling and initial Git plan |
| `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md` | Browser/local/external AI comparison and security design |
| `docs/APOS_P1_FEATURE_TECHNICAL_DESIGNS.md` | Technical proposals for each P1 feature |
| `docs/APOS_OWNERSHIP_AND_LICENSE_REVIEW.md` | Earlier ownership/license review (still applicable) |

---

## 5. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Publishing `UNLICENSED` code | No license grant; legal exposure | Ownership/license decision first |
| Committing secrets/acquisitions | Irreversible leak/bloat | Ignore rules + dry-run + scan |
| Shipping without notices | License non-compliance | Notice file, SBOM, image scan |
| MPL/CC-BY items overlooked | Attribution/source obligations | Include in notices; build-vs-runtime distinction |
| AGPL engine accidentally added | Distribution risk | Dependency allowlist; image scan |
| External AI without consent | Privacy breach | Consent gate, local default, network audit |
| Provider terms unclear | Data retention/compliance risk | Contract/DPA review before enablement |
| Prompt injection | Harmful output | No tool authority; validation; human review |
| Starting P1 before P0 sign-off | Rework/legal debt | Gate implementation on decisions |

---

## 6. Recommended next steps

1. **Owner signs the ownership attestation** in `docs/APOS_ROOT_LICENSE_DECISION.md`.
2. **Choose the root license/terms** (proprietary interim, MIT, or Apache-2.0 after review).
3. **Approve the third-party notice/SBOM policy** and create `THIRD-PARTY-NOTICES.md`.
4. **Approve acquisition handling** (recommended: exclude from APOS Git, pin commits).
5. **Approve the AI mode** — local extractive default; external AI remains disabled until contract/consent review.
6. **Approve Git initialization** and private remote policy; fix `.gitignore`; run secret/large-file scans.
7. **Authorize P1 implementation order** only after the above.
8. **Schedule legal review** before public distribution.

No implementation should start before steps 1–4.

---

## 7. Actions performed

- Read-only ownership/provenance inspection.
- Dependency and license audits (Node local, Python local, API image, web image).
- AI architecture comparison and security design.
- P1 technical designs.
- Documentation updates under `docs/`.
- Local backup re-verification.
- Local deployment health checks.

## 8. Actions not performed

- No license assigned or changed.
- No root `LICENSE` created.
- No `THIRD-PARTY-NOTICES.md` published.
- No Git repository initialized, committed or pushed.
- No remote repository created.
- No code copied between deployments.
- No AI provider integrated.
- No API key requested, stored or used.
- No external AI request or document upload.
- No DNS, Cloudflare, TLS or public deployment change.
- No live site replacement, migration or service stop.
- No production database change.
- No feature implementation.

---

## 9. Final stop

P0 readiness preparation is complete. The live and local deployments remain preserved and independent. The next action is an **owner decision** on ownership, root license/terms, notice policy, acquisition handling, AI mode and Git initialization.

No AI integration or feature parity work will begin until those decisions are explicitly approved.
