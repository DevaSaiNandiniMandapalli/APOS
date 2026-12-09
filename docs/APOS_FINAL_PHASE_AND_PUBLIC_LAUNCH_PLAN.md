# APOS — Final Phase and Public Launch Readiness Plan

**Date:** 25 November 2026  
**Assessment type:** Read-only roadmap and launch-readiness assessment  
**Scope:** New APOS implementation; existing live APOS remains independent  
**Current registry:** 55 tools — 50 Available, 1 Conditional, 4 Planned; 15 studios  
**P3.2A:** Complete and independently audited (36/36 acceptance checks)  
**Public deployment:** Not approved, not performed  
**Final recommendation:** The current build is ready for owner manual acceptance testing. Public launch is **not ready**; it is blocked by remaining P3 scope, conditional/planned tools, and D1-D8 governance/legal gates.

> **Current launch-readiness detail (25 November 2026):** see `docs/APOS_PHASE_10_PUBLIC_LAUNCH_READINESS.md`. Current security/performance/test evidence is in the master reports linked from `README.md`.

---

## 1. Direct answers

| Question | Answer |
| --- | --- |
| **1. How many major development phases exist?** | **10 original major phases** (Phases 1–10). P0, P1, P2 and P3 are post-10-phase governance/convergence tracks, not additional original phases. P3 is divided into P3.1–P3.9. |
| **2. Which phases are fully completed?** | At phase-gate level, Phases 1–9 have completion reports. With no known in-scope gap, the clearest fully completed phases are **1, 2, 3, 6 and 9**. Phases 4, 5, 7 and 8 are complete only for their defined/scoped tool lists, not full target parity. |
| **3. Which phases are partially completed?** | **Phase 4** (Office→PDF Conditional), **Phase 5** (overlay editor, not native text/object editing), **Phase 7** (no spreadsheet/presentation editors), **Phase 8** (AI runtime/Translate/workflow limits) and **Phase 10** (local preparation only; public deployment not started). |
| **4. Which phases have not started?** | **None of the 10 original phases is wholly unstarted.** The public-launch portion of Phase 10 is not started. P3.3–P3.9, P2.2–P2.4, P3.2B and AI runtime are not started. |
| **5. What is the exact final development phase?** | **Phase 10 — Production Deployment, Hardening and Launch.** The final remaining subphase of the current P3 convergence track is **P3.9 — Offline/PWA**. |
| **6. What sub-phases/milestones remain?** | P2.2–P2.4 (AI, blocked), P3.3–P3.9 (non-AI convergence), P3.2B (optional, not authorized), Office→PDF enablement, owner testing, bug fixes, full regression, D1–D8 governance, legal/licensing, production deployment and public launch. |
| **7. Does P3.2A change a major phase?** | **No.** It completes P3.2 and adds one Available tool. P3.3–P3.9 remain; Phase 10/public launch status is unchanged. |
| **8. Outstanding features/tools?** | Conditional `office-to-pdf`; Planned `translate-document`, `ai-assistant`, `generative-summary`, `ai-document-agent`; P3.3–P3.9; native editor, spreadsheet/presentation editors, PDF→HTML, advanced annotations/objects, conversion fidelity/OCR-assisted conversion, offline/PWA; public deployment. |
| **9. Before manual owner testing?** | Current 55-tool build can be tested now. Before final-product testing, complete authorized P3 scope, resolve/accept Office→PDF, decide D5 AI, stabilize a release candidate, and prepare fixtures/checklists. |
| **10. Before production deployment?** | D1–D8, legal/license/notices/SBOM, Git, production environment/secrets, DNS/TLS/Cloudflare/hosting approval, backup/restore, rollback, monitoring, full security/load/regression, owner sign-off. |
| **11. Sequence to public launch?** | See §12. Development completion → owner testing/bug fixing → full verification → governance/legal → production prep → public smoke/rollback drill → owner launch approval → deploy → post-launch monitoring. |

---

## 2. Sources and method

Inspected:

- `docs/APOS_MASTER_COMPLETION_ROADMAP.md`
- `docs/APOS_MASTER_TASK_REGISTER.md`
- `docs/APOS_MASTER_APPROVAL_GATES.md`
- `docs/APOS_MASTER_FINAL_COMPLETION_REPORT.md`
- `README.md`
- Phase 1–10 completion reports
- P1.4/P1.5, P2, P3 and P3.2A reports
- Current registry, Docker state, live APOS, backup and governance artifacts

Read-only checks:

- Registry: **55 tools / 50 Available / 1 Conditional / 4 Planned / 15 studios**.
- Local Docker web/API: healthy; `/healthz` returns `ok`.
- `/tools/pdf-to-markdown`: HTTP 200.
- Live APOS: HTTP 200.
- Authoritative backup: **PASS — 79 artifacts / 184 checks**.
- Root `.git`, `LICENSE`, third-party notices and SBOM: absent.
- No source or previous report was modified.

---

## 3. Total major phases and taxonomy

### 3.1 Original major phases — 10

The authoritative development sequence is:

1. Acquisition, inspection, local deployment and APOS foundation.
2. Tool intelligence, source analysis and integration architecture.
3. Native browser-local PDF tools.
4. PDF Conversion Studio.
5. PDF Editor and Organizer & Layout.
6. PDF Security, Repair, Optimization and OCR.
7. Image, Document, Spreadsheet and Presentation Studios.
8. AI, Automation, Utility and Developer Studios.
9. Complete product QA, security, performance and reliability audit.
10. Production Deployment, Hardening and Launch.

### 3.2 Post-10-phase tracks — not additional major phases

| Track | Purpose | Current state |
| --- | --- | --- |
| **P0 / P0.1** | Readiness, ownership/licensing/Git/AI decision package | Complete as preparation; all D1–D8 decisions pending |
| **P1** | Feature convergence P1.1–P1.5 | Complete |
| **P2** | AI foundation and runtime preparation | P2.1/P2.5 complete; P2.2–P2.4 blocked |
| **P3** | Deep engine/editor parity | P3.1/P3.2 complete; P3.3–P3.9 not implemented |
| **P2.0** | Governance readiness finalization | Complete as preparation; no approvals |

P3.9 is the final **subphase of P3**, not an 11th original phase. No Phase 11 exists in the authoritative roadmap.

---

## 4. Phase-by-phase status

> **Documentation note:** The master final completion report labels Phases 4–8 differently from the Phase 1–10 completion reports and README. This assessment uses the actual phase completion reports/README for phase identity (see §15).

| Phase | Authoritative scope | Phase-gate status | Full target parity? | Remaining gap |
| ---: | --- | --- | --- | --- |
| **1** | Acquisition, inspection, local deployment, foundation | **Complete** | **Yes** | None in scope. |
| **2** | Tool intelligence and integration architecture | **Complete** | **Yes** | Investigation/architecture only by design; no engine integration. |
| **3** | Native PDF tools (merge, split, rotate, extract, counter, metadata) | **Complete** | **Yes** | None in the defined six-tool scope. |
| **4** | PDF Conversion Studio | **Complete for supported conversions** | **No** | `office-to-pdf` Conditional (LibreOffice absent); conversion fidelity limitations. |
| **5** | PDF Editor and Organizer & Layout | **Complete for six scoped tools** | **No** | Overlay text editor, not native text/object editing; annotation/header/footer/background gaps. |
| **6** | PDF Security, Repair, Optimization and OCR | **Complete for seven tools** | **Yes within scoped tools** | English OCR only; signing trust/UX limits; no PDF/A claim. |
| **7** | Image, Document, Spreadsheet and Presentation Studios | **Complete for eight eligible tools** | **No** | No spreadsheet or presentation viewer/editor; renderers only. |
| **8** | AI, Automation, Utility and Developer Studios | **Complete for seven in-scope tools** | **No** | AI runtime blocked; Translate Planned; bounded workflow rather than full visual flow designer. |
| **9** | Product QA, security, performance and reliability audit | **Complete** | **Yes** | Audit phase; ongoing regression remains. |
| **10** | Production Deployment, Hardening and Launch | **Partial — local preparation complete** | **No** | Public deployment, public TLS/DNS/Cloudflare, public smoke, launch approval not done. |

### 4.1 Simple status answer

- **Fully complete with no known in-scope deliverable pending:** Phases **1, 2, 3, 6, 9**.
- **Complete for the defined tool list, but not full product parity:** Phases **4, 5, 7, 8**.
- **Partial:** Phase **10**.
- **Wholly not started:** none of the 10; only the public portion of Phase 10 and post-phase P3/P2 work.

### 4.2 Why Phase 4 is not “fully complete”

The conversion phase is complete for the supported engines, but Office→PDF cannot run because LibreOffice is absent in the environment. It remains **Conditional** and must not be treated as an Available conversion path.

### 4.3 Why Phases 5, 7 and 8 are not full parity

- Phase 5’s editor is overlay-based; it does not replace embedded PDF text or provide native object editing.
- Phase 7 has image/document renderers and Office→PDF renderers, but no spreadsheet or presentation editors.
- Phase 8 has local extractive summarization, batch/workflow, utility and developer tools, but no approved generative AI runtime; Translate Document is Planned; the visual workflow designer is bounded.

---

## 5. What P3.2A changes

P3.2A:

- Adds `pdf-to-markdown` as **Available** with `testStatus: "verified"`.
- Completes P3.2.
- Increases registry from 54/49/1/4 to **55/50/1/4**.
- Adds a genuinely browser-local structured Markdown converter with independent acceptance evidence.

P3.2A does **not**:

- Complete the P3 track (P3.3–P3.9 remain).
- Change any original major phase from partial to complete.
- Change Phase 10 public-launch status.
- Resolve D1–D8.
- Authorize P3.2B, OCR, AI, backend conversion, public deployment or infrastructure changes.

---

## 6. Remaining development tasks

### 6.1 P3 non-AI convergence

| ID | Task | Status | Dependencies / gate | Indicative effort |
| --- | --- | --- | --- | ---: |
| P3.3 | PDF→HTML | Planned | D7 authorization; self-contained HTML/package design | 2–4 weeks |
| P3.4 | Header/footer/background/metadata editing | Planned | D7; pdf-lib editing and validation | 2–4 weeks |
| P3.5 | Spreadsheet viewer/editor | Planned | D7; XLSX parser/viewer; limited-editor design | 4–8 weeks for viewer; +4–8 for editing |
| P3.6 | Presentation viewer/editor | Planned | D7; PPTX viewer/editor model | 4–8 weeks for viewer; +4–8 for editing |
| P3.7 | Annotation/object editing | Research | D7; whitelist feasibility; high risk | 2–4 weeks research; 4–8 if approved |
| P3.8 | Conversion fidelity/OCR-assisted paths | Planned | D7; LibreOffice/OCR data; fidelity fixtures | 3–6 weeks |
| P3.9 | Offline/PWA | Future | D7; privacy/cache design | 2–4 weeks |

### 6.2 P2 AI

| ID | Task | Status | Dependency |
| --- | --- | --- | --- |
| P2.2 | AI Assistant | Blocked | D5 provider/privacy/consent/key/evaluation |
| P2.3 | Generative Summary | Blocked | D5 + model/source-grounding evaluation |
| P2.4 | AI Document Agent | Blocked | D5 + tool permissions/audit design |
| P2.5 | AI security/evaluation | Complete design | Runtime blocked |
| Translate Document | Planned | D5 provider/model |

### 6.3 Conditional and optional

| Item | Status | Requirement |
| --- | --- | --- |
| Office→PDF | Conditional | Install/approve LibreOffice and pass DOCX/XLSX/PPTX tests |
| P3.2B enhanced layout | Not authorized | Separate owner approval for local-service tables/images |
| Native PDF text editing | Not implemented | Separate high-risk P3 research/implementation |
| Signed Document Passport | Not implemented | Key-management/legal/security design |

---

## 7. Final phase and exit criteria

### 7.1 Final original phase

**Phase 10 — Production Deployment, Hardening and Launch.**

Local exit criteria already met:

- Production Docker/Compose stack.
- Unprivileged nginx and private FastAPI service.
- CSP/security headers.
- Private temporary storage.
- Health/readiness checks.
- Deployment, rollback, backup and restore scripts.
- Local production smoke and TLS simulation.

Public exit criteria not met:

- Public TLS/edge configuration verified.
- Public DNS/Cloudflare/hosting change approved and executed.
- Public smoke tests and rollback drill.
- Public monitoring/incident process active.
- Owner launch approval and legal clearance.

### 7.2 Final convergence subphase

**P3.9 — Offline/PWA**, if P3.3–P3.9 are all authorized and implemented. It is roadmap-only and not authorized.

### 7.3 Public launch gate

Public launch is **not** implied by Phase 10 local completion. It requires a separate owner decision to replace or re-route `apos.nxtgensec.org`, which currently serves a different live APOS deployment. Option C (both deployments independent) remains in force.

---

## 8. Manual testing checklist for the owner

### 8.1 Current 55-tool build — can start now

> **Owner checklists:** `docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md` and `docs/APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md`. Neither has been executed; no manual test is marked PASS.

- [ ] Confirm Docker web/API healthy and `/healthz` returns `ok`.
- [ ] Confirm registry shows 55 tools: 50 Available, 1 Conditional, 4 Planned.
- [ ] Test all Available tools with representative real files.
- [ ] Re-test P3.2A PDF→Markdown: report, lists, tables, Unicode, columns, links, injection, scanned/encrypted/malformed rejection, cancellation, mobile.
- [ ] Confirm `office-to-pdf` is clearly Conditional and cannot fake a conversion.
- [ ] Confirm Planned AI/Translate pages show specifications only, with no fake controls.
- [ ] Verify source files remain unchanged after every operation.
- [ ] Verify downloads open/reopen with independent tools.
- [ ] Check desktop, tablet, 360–430 px mobile, light/dark, keyboard and focus.
- [ ] Check no external document/network requests during browser-local tools.
- [ ] Review warnings: hidden text, redaction, conversion fidelity, OCR, signatures, AI.
- [ ] Record defects by severity and file/route.

### 8.2 Before final-product testing

- [ ] Owner decides which P3.3–P3.9 features are in scope (D7).
- [ ] D5 AI decision if AI/Translate is in scope.
- [ ] Office→PDF installed/tested or explicitly accepted as Conditional.
- [ ] Release candidate frozen; no feature changes during test.
- [ ] Full fixture pack and expected outputs ready.
- [ ] All prior reports/README phase labels and counts reconciled.

---

## 9. Bug-fixing and retesting gates

1. **Triage:** Critical / High / Medium / Low; document route, file type, expected vs actual.
2. **Critical/High:** fix before any release candidate or public launch.
3. **Medium:** fix or record explicit owner acceptance; no silent waiver.
4. **Low:** backlog with documented impact.
5. **Fix verification:** targeted test + relevant regression suite.
6. **No weakening:** do not remove assertions or mark a tool Available to make a build pass.
7. **Registry discipline:** status changes only after implementation, independent output validation, tests, security review and docs.
8. **Retest:** owner repeats the failing scenario and signs the defect closure.
9. **Freeze:** after all Critical/High and accepted Medium issues are closed, create the launch candidate.
10. **Final regression:** unit, API, P1.1–P1.5, Phase 3–8, security, accessibility, performance, live/backup preservation.

---

## 10. Security and regression requirements

- No document upload for browser-local tools.
- No external AI/provider/key/network for blocked AI features.
- Validate file signatures, size, page count and malformed/encrypted inputs.
- Verify temporary-file cleanup, single-use tokens and log redaction.
- Verify source SHA-256 unchanged.
- Verify no secrets, document content or internal paths in logs/errors.
- Re-run dependency/license audit; no new AGPL/GPL/commercial dependency without approval.
- Re-run all regression suites after every significant change.
- Re-run live APOS preservation and authoritative backup verification.
- Resolve or explicitly accept every security finding before launch.
- Keep the existing live APOS deployment untouched until separate launch approval.

---

## 11. Production deployment checklist

### 11.1 Governance and legal

- [ ] D1 ownership/provenance attestation.
- [ ] D2 root license/terms.
- [ ] D3 third-party notices and SBOM policy.
- [ ] D4 acquisition handling.
- [ ] D5 AI/provider/consent policy if AI is in scope.
- [ ] D6 Git initialization and private remote.
- [ ] D7 authorization for any remaining P3 scope.
- [ ] D8 qualified legal review.
- [ ] Trademark/name/logo review.
- [ ] Privacy policy/terms/consent copy.
- [ ] Export/security obligations.

### 11.2 Repository and release

- [ ] Git initialized with corrected ignores and private remote (after D6).
- [ ] Root license and third-party notices created (after D2/D3).
- [ ] Per-release SBOM generated and reviewed.
- [ ] No secrets, backups, builds or acquisitions in Git.
- [ ] Release tag and immutable image digests.
- [ ] Rollback image/tag retained.

### 11.3 Infrastructure

- [ ] Public hosting/edge target explicitly approved.
- [ ] DNS/Cloudflare/TLS plan approved.
- [ ] Production secrets stored outside the repository.
- [ ] API not publicly exposed; only nginx edge.
- [ ] Firewall/network policy.
- [ ] TLS certificate/HSTS verification.
- [ ] Security headers/CSP verified on the public host.
- [ ] Storage/retention/cleanup verified.
- [ ] Rate limits/concurrency/resource limits.
- [ ] Health/readiness/monitoring/alerting.
- [ ] Log redaction verified.
- [ ] Backup/restore tested on production-like data.
- [ ] Maintenance window and rollback runbook approved.
- [ ] Current live APOS backed up before any replacement/re-routing.

### 11.4 Verification

- [ ] Full unit/API/browser regression.
- [ ] Security scan/dependency audit.
- [ ] Load/stress/concurrency test.
- [ ] Public smoke test.
- [ ] Rollback drill.
- [ ] Owner acceptance sign-off.

---

## 12. Public launch checklist and sequence

### 12.1 Sequence

1. Complete the authorized P3 scope, or explicitly defer it.
2. Resolve D5 and implement AI only if approved; otherwise keep AI/Translate Planned.
3. Resolve or accept Office→PDF Conditional.
4. Owner manual testing of the release candidate.
5. Bug fixing and targeted/regression retesting.
6. Full security, accessibility, performance and regression audit.
7. Resolve D1–D4, D6 and D8; create license, notices, SBOM and Git history.
8. Prepare production environment, secrets, DNS/TLS/Cloudflare/hosting and monitoring.
9. Back up the current live APOS; verify restore.
10. Deploy to the approved production target; run public smoke and security checks.
11. Execute rollback drill or verify rollback readiness.
12. Owner/public launch approval; announce and monitor.
13. Post-launch audit and incident review.

### 12.2 Public launch gate

- [ ] Owner explicitly approves replacing/re-routing `apos.nxtgensec.org`.
- [ ] Live APOS backup is current and verified.
- [ ] Maintenance/rollback window approved.
- [ ] DNS/Cloudflare/TLS changes executed only by authorized operators.
- [ ] Public smoke passes.
- [ ] Monitoring/alerting/incident contacts active.
- [ ] Launch communication approved.
- [ ] No Critical/High defect; Medium risks accepted in writing.
- [ ] Legal/license/notices/SBOM clearance recorded.
- [ ] Public privacy/terms/consent pages live.

---

## 13. Remaining blockers and dependencies

| Blocker | Impact | Required action |
| --- | --- | --- |
| D1 ownership | License/distribution | Signed attestation |
| D2 root license | Distribution terms | Owner license decision |
| D3 notices/SBOM | Release packaging | Approved notices/SBOM policy |
| D4 acquisitions | Repository consolidation | Approved handling strategy |
| D5 AI provider | P2.2–P2.4, Translate | Owner mode/provider/consent/key/evaluation |
| D6 Git | Versioned release | Initialize private repository after D1–D4 |
| D7 P3 scope | P3.3–P3.9 | Owner authorizes bounded slices |
| D8 legal review | Public/commercial launch | Qualified counsel review |
| LibreOffice | Office→PDF | Install/test or keep Conditional |
| Infrastructure access | Public launch | DNS/Cloudflare/TLS/hosting approval and credentials |
| Current live APOS | Replacement/re-routing | Separate launch approval and current backup |
| Documentation drift | Accurate launch decisions | Reconciliation completed 25 November 2026; keep release docs synchronized |

---

## 14. Timeline estimate

### Assumptions

- One senior full-stack/PDF engineer, with existing APOS architecture.
- No major engine rewrite or new AGPL/commercial dependency.
- Owner decisions and legal review are provided without long pauses.
- Estimates include implementation, tests, independent validation, docs and regression.
- Estimates exclude external legal/provider negotiation time.
- Calendar ranges are planning estimates, not commitments.

| Scope | Development/verification | Owner testing + fixes | Governance/deploy | Indicative calendar |
| --- | ---: | ---: | ---: | ---: |
| Current 55-tool build only | 0 (already built) | 2–4 weeks | 4–10 weeks | **2–4 months** |
| Scoped v1: current + P3.3/P3.4, no AI/editors | 6–10 weeks | 3–6 weeks | 4–10 weeks | **4–7 months** |
| Full non-AI P3: P3.3–P3.9 | 20–36 weeks | 3–6 weeks | 4–10 weeks | **7–12 months** |
| Full non-AI + AI after D5 | +8–16 weeks AI | included above | +provider/legal | **9–15 months** |

The largest uncertainty is P3.5/P3.6 (spreadsheet/presentation editors) and P3.7 (annotation/object editing). A scoped v1 that defers those is materially faster and lower risk.

---

## 15. Documentation reconciliation status

**Reconciled 25 November 2026.** The phase names, historical/current counts, P3.2A status, PDF→HTML status, P3.3–P3.9 status and Phase 10 deployment status were corrected with historical values explicitly labeled. Details are in `docs/APOS_DOCUMENTATION_RECONCILIATION_REPORT.md`.

Summary:

1. **Master final report phase names corrected** against the Phase 1–10 completion reports and README.
2. **Master final report counts separated:** 54/49/1/4 is labeled historical; 55/50/1/4 is current after P3.2A.
3. **README verification results separated:** 68/68 unit and 46/46 API are labeled as the historical Phase 10 snapshot; 148/148 unit and 75/75 API are current.
4. **Phase 4–10 completion reports** carry historical-report notes and point to current status.
5. **P3.2A status** is implementation Complete/Verified; P3.2B is not authorized; P3.3–P3.9 remain not implemented.
6. **Phase 10** remains local-preparation complete; public deployment is not approved or performed.
7. **D1–D8** remain pending; P3.2A was a specific authorization, not blanket D7 approval.

No unresolved phase-name/count contradiction remains in the audited documents. Historical values are preserved as historical; current values are dated and scoped.

---

## 16. Final recommendation

**The current 55-tool build is ready for owner manual acceptance testing.**

**It is not ready for public launch.** Public launch requires:

1. Owner acceptance testing and defect closure.
2. A decision on remaining P3.3–P3.9 scope (or explicit deferral).
3. Resolution or explicit acceptance of Office→PDF Conditional.
4. D5 decision if AI/Translate is in scope.
5. D1–D4, D6 and D8 governance/legal completion.
6. License/notices/SBOM and private Git release.
7. Production infrastructure, DNS/TLS/Cloudflare/hosting approval.
8. Full security/load/regression and public smoke/rollback validation.
9. Separate approval to replace or re-route the existing live APOS site.

**P3.2A completion is real and verified, but it is one tool in the P3 track — not completion of P3, Phase 10, or public launch.**
