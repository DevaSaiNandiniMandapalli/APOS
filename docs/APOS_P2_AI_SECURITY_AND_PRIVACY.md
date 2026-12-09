# APOS P2 - AI Security and Privacy

**Date:** 25 November 2026  
**Status:** Design and dormant-contract review. No provider integrated, no external request, no key stored.  
**Related:** `docs/APOS_P2_AI_FOUNDATION.md`, `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`

---

## 1. Summary

| Area | Result |
| --- | --- |
| AI runtime enabled | **No** |
| Provider configured | **No** |
| External document/text requests | **0** |
| API keys requested/stored | **None** |
| Mock AI output | **None** |
| Local extractive summary | Available, no egress |
| Provider contract | Implemented, fails closed |
| Consent gate | Designed and policy-enforced as disabled |
| Prompt-injection design | Documented |
| Output sanitization helper | Implemented/tested |
| Cost budget | $0 / runtime disabled |
| Data logging | No content logging |
| Planned AI tools | `ai-assistant`, `generative-summary`, `ai-document-agent`, `translate-document` |
| Available AI tools | `summarize-document` only (extractive) |

No high-severity AI security issue is active because no AI runtime exists. The risk is future integration; controls below gate it.

---

## 2. Non-negotiable controls

1. Local-first default; extractive summary remains available.
2. No external text transfer without explicit, specific consent.
3. Text-only transfer; no original file by default.
4. Server-side credentials only.
5. No provider URL from client input.
6. Provider allowlist and model allowlist.
7. Timeout, cancellation, rate limit and budget.
8. No document/prompt/completion logging.
9. Prompt injection has no tool authority.
10. Output schema/sanitization; no automatic actions.
11. Fail closed when unconfigured.
12. Owner approval required before any provider integration.

---

## 3. Threat model

| Threat | Impact | Control | Status |
| --- | --- | --- | --- |
| Silent document egress | Privacy breach | Runtime disabled; external egress false; network audit | PASS |
| Consent bypass | Privacy breach | Policy/consent re-check server-side; disabled | PASS |
| Key leakage in browser | Credential theft | No key path; server-side-only design | PASS |
| Provider URL injection/SSRF | Network abuse | Server allowlist; client cannot choose endpoint | PASS |
| Prompt injection | Harmful output/actions | Document text as data; no tools; output validation | PASS (design) |
| Hallucinated facts | Misinformation | Source grounding/evaluation required before Available | BLOCKED |
| Sensitive data in logs | Leak | Metadata-only audit; no content logs | PASS |
| Cost runaway | Financial abuse | Rate limit, budget, runtime disabled | PASS |
| Provider outage | Availability | Timeout/error/fallback to local extractive | PASS (design) |
| Unsafe HTML/script output | XSS | Sanitization; no script execution | PASS helper |
| Model download supply chain | Malware/license risk | No model selected/downloaded | PASS |
| Cross-session memory | Privacy | No memory default; approval required | PASS |
| Agent tool abuse | Data loss/exfiltration | Read-only default; allowlist; confirmation | PASS (design) |

---

## 4. Data categories

Proposed default for any future external task:

**May send after consent:**

- Minimized extracted plain text.
- Page/section labels needed for grounding.
- Character count/task metadata.

**Must not send by default:**

- Original PDF/Office/image file bytes.
- Embedded files/attachments.
- Images/rendered pages.
- Metadata, annotations, comments.
- Full document when a selected section is sufficient.
- User identity, account data or local paths.

Any expansion requires a new owner decision.

---

## 5. Consent design

- Per-request, affirmative action.
- No pre-checked box.
- Show provider/model, data, purpose, retention link, cost/quota.
- Show what is excluded.
- Cancel and Send separate.
- Consent denial leaves local extractive available.
- Server re-validates consent; browser state alone is not trusted.

Current runtime: no consent panel because no provider can be called.

---

## 6. Prompt-injection defenses

- Delimit document text as untrusted data.
- System/task instructions separate from content.
- No tool/action authority from model output.
- Tool calls require validated schema + allowlist + permission.
- Reject instructions embedded in documents that attempt policy changes.
- Output is labeled AI-generated and requires review.
- Evaluation corpus includes injection strings, fake system messages, encoded instructions and tool-call attempts.

---

## 7. Output handling

- Max length cap.
- Schema validation.
- Remove control chars/scripts/HTML tags where plain text is expected.
- No automatic download/send/sign/delete.
- No execution of model-provided code.
- Mark partial/streamed output as incomplete.
- Flag grounded vs generated content.

---

## 8. Credential and provider handling

- No key in browser, LocalStorage, URL, logs or source.
- Secret manager/env on server only.
- Key rotation and operator alerting required.
- Provider allowlist, not arbitrary URLs.
- DPA/retention/residency review before enablement.
- No provider request in default build.

Current state: no key, no provider endpoint, no network code.

---

## 9. Network privacy

- `apps/apos-web/src/core/ai/provider-contract.ts` contains no `fetch`.
- Tests verify `assertAiRuntimeEnabled()` fails closed without calling `fetch`.
- Phase 9 network audit and P1.4/P1.5 E2E report zero external origins.
- AI runtime tools are Planned and have no workspace route.

---

## 10. Residual risks

1. Future provider terms/retention may be unacceptable; approval gate.
2. Hash/extractive summary cannot substitute for generative quality; user expectations must be explicit.
3. Prompt injection remains an output-quality risk even with no tools.
4. Small local models may hallucinate or be weak for long/Indic documents.
5. Cost/abuse controls depend on deployment.
6. No AI incident-response process exists until a provider is approved.
7. Owner approval and legal review are still required.

---

## 11. Conclusion

APOS P2 is deliberately **architecture-only**. The provider contract, policy, minimization, sanitization and security design are ready, but no AI provider, key, model, external request or fake capability exists. The extractive summarizer remains the only Available AI-adjacent tool. Runtime AI tools remain Planned until D5 approval.
