# APOS Master Final Execution Roadmap

**Date:** 25 November 2026  
**Scope:** Remaining work from the current local build to owner acceptance, governance approval and a responsible public launch  
**Rule:** No fictional dates. Estimates are engineering ranges. No item is authorized merely because it appears here.

---

## 1. Current position

| Classification | State |
| --- | --- |
| Product implementation | **PRODUCT INCOMPLETE** against the long-term vision; substantial current build |
| Current 55-tool build | **IMPLEMENTED WITH LIMITATIONS** |
| Automated verification | **PASS WITH DOCUMENTED GAPS** |
| Independent output verification | **STRONG FOR P1/P3.2A; UNEVEN ELSEWHERE** |
| Owner manual acceptance | **PENDING — NOT STARTED** |
| Governance | **APPROVAL PENDING** |
| Legal review | **PENDING** |
| Public deployment | **NOT AUTHORIZED** |
| Public launch | **NOT READY** |

The local build is ready for owner acceptance testing. It is not ready for public launch.

---

## 2. Already completed and verified

### 2.1 Product slices

| Item | Evidence |
| --- | --- |
| Original Phases 1–10 local foundation | Phase reports; local Docker stack; no public deployment |
| P1.1 page operations | 23/23 current |
| P1.2 Compress PDF | 24/24 current |
| P1.3 PDF Forms | 64/64 current |
| P1.4 Secure Redact PDF | 57/57 current; independent inspection |
| P1.5 Document Passport | 18/18 current |
| P3.2A PDF to Markdown | 33/33 E2E; 36/36 audit; independent verification |

### 2.2 Platform and controls

- 15 studios / 55 registered tools / 50 Available / 1 Conditional / 4 Planned.
- Browser-local PDF engine and local-service API.
- Docker hardening, bounded uploads, temp cleanup, single-use downloads, rate/concurrency limits.
- Zero external network requests in current 51-route/8-operation audit.
- Production security headers on the current build.
- 70/70 route checks; 828/207/138/2 responsive/accessibility checks.
- 148/148 unit; 75/75 API; Phase 3–8 suites green.
- Live APOS HTTP 200 and unchanged; authoritative backup PASS.

### 2.3 Preparation completed in this mission

- Current-state audit.
- 55-tool feature tracker.
- 50-tool QA report.
- Owner acceptance guide and checklists.
- Security/privacy audit.
- Performance/reliability report.
- Test/regression report.
- Governance completion report.
- Phase 10 public launch readiness plan.
- P3.3–P3.9 implementation design package.
- AI implementation readiness package.
- Documentation reconciliation and preservation record.

---

## 3. Implemented with limitations

These are not "done forever"; they are accepted only if the owner accepts the documented limits.

| Area | Limitation | Next action |
| --- | --- | --- |
| PDF→Word/Excel/PowerPoint | Approximate layout; scanned PDFs need OCR | Owner fidelity acceptance; P3.8 benchmark |
| Office→PDF (Word/Excel/PowerPoint renderers) | Content renderer, not Office-identical | Owner acceptance; LibreOffice separate |
| PDF text editing | Overlay only | P3.7 research; no native-edit claim |
| Spreadsheet/Presentation | Renderers only | P3.5/P3.6 viewers first |
| Security/signing | Trust/CA UX limited | Owner acceptance; document limits |
| OCR | English only, 25 pages | Language/limits decision |
| Image/document tools | Bounded formats/quality | Owner acceptance |
| AI summary | Extractive only | Keep separate from generative |
| Automation | Bounded queue/workflow | Owner acceptance |
| Utility/Developer | Bounded scope | Owner acceptance |

---

## 4. Remaining authorized work

**No additional product implementation is currently authorized.**

Authorized/eligible now:

1. Owner manual acceptance execution (owner action).
2. Bug triage and investigation of owner-reported failures.
3. Documentation/test maintenance that does not change product behavior (with care).
4. Read-only verification, backups and evidence preservation.
5. Preparation/design updates requested by the owner.

Not authorized:

- P3.2B.
- P3.3–P3.9 implementation.
- P2.2–P2.4/Translate runtime.
- External AI/provider/key/model.
- Public deployment/DNS/TLS/Cloudflare/hosting.
- Root Git/license/notices/SBOM.
- Acquired-repository modification.
- Unapproved production database/infrastructure changes.

---

## 5. Preparation complete but implementation unauthorized

| Item | Design/evidence | Authorization needed |
| --- | --- | --- |
| P3.3 PDF→HTML | `APOS_P3_3_TO_P3_9_IMPLEMENTATION_DESIGN_PACKAGE.md` | P3 owner approval |
| P3.4 Header/footer/background/metadata | Same package | P3 owner approval |
| P3.5 Spreadsheet viewer/editor | Same package | P3 owner approval; dependency decision |
| P3.6 Presentation viewer/editor | Same package | P3 owner approval |
| P3.7 Annotation/object editing | Same package | Research approval |
| P3.8 Fidelity/OCR paths | Same package | P3 approval + licensing |
| P3.9 Offline/PWA | Same package | P3 approval |
| P2.2 AI Assistant | `APOS_AI_IMPLEMENTATION_READINESS_PACKAGE.md` | D5 + D7 |
| P2.3 Generative Summary | Same package | D5 + D7 |
| P2.4 AI Document Agent | Same package | D5 + D7 + agent security |
| Translate Document | Same package | D5 + D7; layout claim corrected |

---

## 6. Owner decisions pending (D1–D8)

| ID | Decision | Blocks |
| --- | --- | --- |
| D1 | Ownership/provenance | License, distribution |
| D2 | Root license/terms | Distribution/commercial use |
| D3 | Notices/SBOM | Release packaging |
| D4 | Acquired repository handling | Consolidation/distribution |
| D5 | AI provider/privacy/consent | All generative AI |
| D6 | Git/private remote | Versioned release workflow |
| D7 | Future development authorization | P3/AI implementation |
| D8 | Qualified legal review | Public/commercial release |

All eight are **PENDING**. No approval/signature/date exists.

---

## 7. Legal review pending

Required before public/commercial release:

- Ownership and chain of title.
- Root license and terms.
- Third-party notices/SBOM obligations.
- Acquired-repository boundaries (MIT/AGPL research).
- Privacy notice, retention and user-data flows.
- AI provider terms (if D5 external).
- Trademark/branding.
- Accessibility claims.
- Jurisdiction/consumer terms.

No legal clearance is claimed.

---

## 8. Technical dependencies pending

| Dependency | Blocks | Safe resolution |
| --- | --- | --- |
| LibreOffice | `office-to-pdf` | Install in the approved image/host, enable explicitly, test DOCX/XLSX/PPTX, review MPL-2.0 |
| Current 20-file batch benchmark | Capacity claims | Run a bounded benchmark; record hardware/memory |
| Per-job memory instrumentation | Capacity/limits | Add measurement without changing behavior |
| OOXML parser decision | P3.5/P3.6 | Approve in-house parser or a licensed dependency |
| Multilingual fonts/shaping | OCR/translation fidelity | Font/license review; do not claim unsupported scripts |
| Edge WAF/DDoS/rate limiting | Public launch | Edge configuration + abuse policy |
| External monitoring/alerting | Public operations | Choose a health-only monitor; no document data |
| TLS/DNS/Cloudflare approval | Public launch | Owner/infra decision; keep live site independent |
| Continuous SCA/SBOM | Release assurance | CI or documented release process |

---

## 9. Owner manual acceptance pending

| Checklist | Cases | State |
| --- | --- | ---: |
| `APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md` | 50 tools + 1 Conditional + 4 Planned + 10 cross-cutting | Not started |
| `APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md` | 30 focused cases | Not started |
| Bug register | — | No owner bugs recorded |

Acceptance must be performed by the owner/authorized tester with evidence. Automated tests do not substitute.

---

## 10. Public deployment pending

Launch blockers:

1. Owner acceptance signed.
2. D1–D8 resolved; legal review complete.
3. License/terms/privacy notice published.
4. Notices/SBOM policy approved.
5. Edge WAF/DDoS/rate limiting and abuse policy.
6. External monitoring/alerting/on-call.
7. Backup/restore/DR tested on target host.
8. Rollback rehearsed.
9. Staging load/security test passed.
10. DNS/TLS/Cloudflare/hosting approved; live APOS kept independent or explicit cutover.
11. Release tag/image digest/SBOM recorded.
12. Capacity thresholds set.

**Current launch decision: NO-GO.**

---

## 11. Critical path

```text
Owner manual acceptance
  → bug triage/fixes (only if authorized)
  → D1/D2/D3/D4/D6/D8 governance + legal
  → D5 if AI is in scope
  → release engineering (tag/digest/SBOM/SCA)
  → staging + load/security test
  → edge/monitoring/backup/rollback approval
  → controlled public launch (Option A or approved cutover)
```

Parallelizable:

- Documentation/test-harness maintenance.
- P3.3/P3.4 designs and implementation only after D7.
- P3.5/P3.6 viewer research only after D7.
- P3.8 fidelity benchmark only after D7.
- AI evaluation only after D5.

Do not parallelize public deployment with unresolved legal/governance gates.

---

## 12. Implementation order if authorized

| Order | Work | Rationale | Estimate |
| ---: | --- | --- | ---: |
| 1 | Fix owner-confirmed Critical/High bugs | Release quality | Per bug |
| 2 | Test-harness maintenance (ports/counts) | Trustworthy evidence | 1–2 days |
| 3 | P3.3 PDF→HTML | Reuses P3.2A; low dependency risk | 2–3 weeks |
| 4 | P3.4 Header/footer/background/metadata | Reuses pdf-lib; high user value | 2–3 weeks |
| 5 | P3.8 fidelity benchmark | Makes quality claims measurable | 2–3 weeks |
| 6 | P3.5A XLSX viewer | Read-only; no destructive export | 3–4 weeks |
| 7 | P3.6A PPTX viewer | Read-only; report unsupported objects | 4–6 weeks |
| 8 | P3.9 PWA | Offline app shell; no document cache | 3–5 weeks |
| 9 | P3.5B/C spreadsheet editing | High risk; separate approval | 8–13 weeks |
| 10 | P3.6B/C presentation editing | Very high risk; separate approval | 11–17 weeks |
| 11 | P3.7 annotation research | Security-sensitive | 1–2 weeks research |
| 12 | AI gateway + P2.2/P2.3/Translate | Only after D5 | 8–14 weeks |
| 13 | P2.4 agent | Last; separate security | 6–10 weeks |

Ranges are not commitments. Each item needs its own authorization and acceptance.

---

## 13. Acceptance criteria by gate

### Owner acceptance

- All Critical/High fixed.
- Medium fixed or written acceptance.
- P3.2A focused cases pass.
- 50 tools have recorded results/evidence.
- Bug register signed.

### Governance/legal

- D1–D4/D6/D8 recorded with evidence.
- D5 recorded if AI.
- License/terms/privacy/notices/SBOM approved.
- Legal review outcome recorded.

### Release engineering

- Clean build from a recorded source state.
- Image digests/tags recorded.
- SCA/SBOM complete.
- Full regression/security/network/a11y suites pass.
- Staging smoke/load/rollback pass.

### Public launch

- Edge/TLS/DNS/monitoring approved.
- Incident response/on-call ready.
- Privacy/terms live.
- Capacity thresholds set.
- Rollback rehearsed.
- Owner gives explicit go.

---

## 14. Release blockers

| Blocker | Severity | Owner/action |
| --- | --- | --- |
| Owner acceptance not started | High | Execute checklists |
| D1–D8 pending | High | Record decisions |
| Legal review absent | High | Engage counsel |
| License/terms/privacy absent | High | D2/D8 + drafting |
| Notices/SBOM absent | High | D3 |
| No public monitoring/alerting | High | Operations setup |
| No edge WAF/abuse controls | High | Infrastructure |
| No public load/security test | High | Staging test |
| No release tag/digest/SBOM | Medium | Release engineering |
| Stale test harnesses | Medium | Test maintenance |
| Temp-volume encryption/forensic-erasure gap | Medium | Risk decision |
| Batch/per-job memory unmeasured | Medium | Performance work |
| `office-to-pdf` Conditional | Medium | LibreOffice decision |

---

## 15. Next owner actions

1. Read `docs/APOS_OWNER_ACCEPTANCE_GUIDE.md`.
2. Execute the P3.2A focused checklist first.
3. Execute the 50-tool checklist and cross-cutting checks.
4. Record real results/evidence; file bugs.
5. Decide which failures are fixes, accepted limitations or blockers.
6. Resolve D1–D4, D6, D8; D5 if AI is in scope.
7. Authorize specific P3/AI scopes only when ready.
8. Approve (or reject) public launch prerequisites.
9. Do not deploy publicly until all gates are genuinely satisfied.

---

## 16. Conclusion

The shortest responsible path is:

**Owner acceptance → fix confirmed blockers → governance/legal → release engineering → staging validation → controlled launch.**

The current build is ready to be tested by the owner. It is not ready to be launched to the public.
