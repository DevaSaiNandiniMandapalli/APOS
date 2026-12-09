# APOS Master Approval Gates

**Date:** 25 November 2026  
**Decision in force:** Option C — live and new APOS remain independent.  
**Public deployment:** Not approved.

---

## 1. Gate summary

| ID | Decision | Status | Effect |
| --- | --- | --- | --- |
| D1 | Ownership/provenance attestation | PENDING OWNER DECISION | Blocks licensing/distribution claims |
| D2 | Root license and terms | PENDING OWNER DECISION | Blocks distribution/commercial terms |
| D3 | Third-party notices and SBOM policy | PENDING OWNER DECISION | Blocks release packaging |
| D4 | Acquisition repository handling | PENDING OWNER DECISION | Blocks consolidation; acquisitions stay independent |
| D5 | AI mode, provider, consent/data policy | PENDING OWNER DECISION | Blocks all generative AI runtime |
| D6 | Git initialization and private remote | PENDING OWNER DECISION | Git remains absent |
| D7 | Broader P1/P2/P3 authorization | PENDING OWNER DECISION | P3.2A specifically authorized and implemented; no broader signed D7 record; P3.3+ runtime not authorized |
| D8 | Qualified legal review | PENDING OWNER DECISION | Blocks public/commercial release |

> **P2.0 audit note (25 November 2026):** D7 was previously shown here as "Partial" because the P1 feature-convergence work was authorized operationally by the master assignment. That is not a signed D7 owner decision. All eight decisions remain **PENDING OWNER DECISION**. The current gate index is `docs/APOS_P2_0_OWNER_DECISION_DASHBOARD.md`.

---

## 2. D5 AI gate

No AI provider is approved. The following remain prohibited:

- External AI request or document/text upload.
- Requesting, storing or displaying API keys.
- Provider SDK integration.
- Model download.
- Mock AI output presented as real.
- Enabling AI Assistant, Generative Summary, AI Document Agent or Translate Document.

What is permitted:

- Local extractive summarization.
- Dormant provider contract and policy.
- AI security/evaluation documentation.
- Planned registry entries.
- Provider comparison and approval package.

Required before P2.2–P2.4:

- Owner-selected AI mode/provider.
- Consent/data-minimization policy.
- Key management/secret store.
- Provider contract/DPA, retention/residency review.
- Rate/cost limits.
- Prompt-injection/output validation.
- Evaluation dataset and acceptance thresholds.
- Security review and network audit.

---

## 3. D1–D4/D6–D8 gates

### D1 - Ownership

No ownership attestation was signed. No claim that the new repository is legally cleared.

### D2 - Root license

No root `LICENSE` created or assigned. Package remains unlicensed/UNLICENSED.

### D3 - Notices/SBOM

No `THIRD-PARTY-NOTICES.md` was published or modified. SBOM policy remains pending.

### D4 - Acquisitions

Acquired projects were inspected only. They were not copied, merged, modified or deleted.

### D6 - Git

No root `.git` was initialized, no commit/stage/push, no remote created.

### D7 - Broader authorization

The owner authorized the P1 feature-convergence sequence and this master assignment operationally, and separately authorized P3.2A PDF to Markdown. Those are **not** a blanket signed D7 owner decision; D7 remains `PENDING OWNER DECISION` in the gate summary. The authorizations do not authorize:

- Root license.
- Git.
- External AI.
- Public deployment.
- Purchasing services.
- Infrastructure changes.
- P3.3–P3.9 implementation.
- P3.2B (local-service image/table enhancement).

P2/P3 runtime work requires separate scope/risk decisions where noted. P3.2A is complete and verified; it does not authorize further P3 work.

### D8 - Legal review

Not performed. No public or commercial distribution claim is made.

---

## 4. Preservation gates

| Item | State |
| --- | --- |
| Live APOS | Unchanged, HTTP 200 |
| DNS/Cloudflare/TLS/hosting | Unchanged |
| Public deployment | Not performed |
| Authoritative backup | Preserved and verified |
| Acquired repositories | Unmodified |
| AI integration | None |
| Git | Absent |
| Root license/notices | Absent |
| Document Passport / Redact | Implemented locally |

---

## 5. What can proceed without new approval

- Fixing defects in already-authorized P1 tools.
- Tests, docs, security reviews, accessibility/responsive fixes.
- Local Docker verification.
- P3 audit/roadmap documentation.
- Dormant AI contract improvements that do not add network/provider/key behavior.
- Backups and preservation verification.

## 6. What cannot proceed

- Public deployment.
- DNS/TLS/hosting changes.
- Live-site modification.
- External AI/provider/key integration.
- Git initialization/remote.
- License/notice assignment.
- Acquired-repository modification.
- Purchasing commercial services.
- Claiming unfinished P2/P3 features as complete.

---

## 7. Approval package status

Prepared/available:

- P0/P0.1 decision documents.
- P1.4/P1.5 implementation/security/test reports.
- P2 AI architecture/security/evaluation documents.
- P3 gap audit/roadmaps.
- Master roadmap/task register/final report.

Still requiring owner/legal action:

- D1–D4, D6, D8.
- D5 provider/consent decision for AI.
- P2/P3 runtime scope approval where blocked.
