# APOS AI Implementation Readiness Package

**Date:** 25 November 2026  
**Scope:** P2.2 AI Assistant, P2.3 Generative Summary, P2.4 AI Document Agent and Translate Document  
**Status:** **DESIGN/READINESS COMPLETE — AI RUNTIME DISABLED — D5/D7 REQUIRED**  
**Current provider/key/model/external request:** **None / None / None / Zero**  
**Rule:** This package does not approve, enable or simulate AI. It prepares the owner’s D5 decision.

---

## 1. Executive summary

APOS has a safe dormant AI foundation (P2.1) and a working **local extractive** summarizer. It has no generative AI runtime. The four planned AI tools are unavailable and must remain so until the owner resolves D5 (provider/privacy) and D7 (feature authorization) and the implementation passes security/evaluation gates.

This package defines:

- The target consent-based, text-only gateway architecture.
- Data minimization and retention rules.
- Provider/key/security requirements.
- Prompt-injection, exfiltration and output-validation controls.
- Per-feature designs and acceptance criteria.
- Evaluation datasets and thresholds to be measured **after** a provider is approved.
- The exact D5 decisions and evidence required.
- Implementation sequence and effort ranges.

No provider is selected. No API key is requested. No model is downloaded. No external request is made.

---

## 2. Current state

| Item | State |
| --- | --- |
| Generative AI runtime | **Disabled** |
| Approved provider | **None** |
| API keys/secrets | **None** |
| External AI requests | **0** |
| Browser-local model | None |
| Self-hosted model | None |
| Local extractive summary | Available (`summarize-document`) |
| Planned AI tools | `ai-assistant`, `generative-summary`, `ai-document-agent`, `translate-document` |
| Dormant contract | `apps/apos-web/src/core/ai/provider-contract.ts` |
| Policy default | `runtimeEnabled:false`, `externalEgressAllowed:false`, `consentRequired:true`, empty allowlist |
| Network audit | 0 external requests |
| D5 | **PENDING OWNER DECISION** |
| D7 | **PENDING OWNER DECISION** (P3.2A is specific only) |

Existing documents:

- `docs/APOS_P2_AI_FOUNDATION.md`
- `docs/APOS_P2_AI_SECURITY_AND_PRIVACY.md`
- `docs/APOS_P2_AI_EVALUATION.md`
- `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`
- `docs/APOS_P0_1_AI_PROVIDER_DECISION.md`

---

## 3. Non-negotiable AI controls

1. **Local-first default.** Keep the local extractive summary available without AI.
2. **No external egress without explicit, specific consent.** No pre-checked consent.
3. **Text-only by default.** Do not send original PDF/Office/image bytes, embedded files, images, annotations or metadata unless a new owner decision explicitly permits a category.
4. **Server-side credentials only.** No key in browser, LocalStorage, URL, logs or source.
5. **Provider/model allowlist.** The client cannot choose an arbitrary endpoint or URL.
6. **Server-side consent re-check.** Browser state alone is not trusted.
7. **No content logging.** Metadata-only audit.
8. **No tool authority from model output.** Document text is untrusted data.
9. **Output validation and human review.** No automatic download/send/sign/delete/action.
10. **Rate/cost/concurrency limits and a kill switch.**
11. **Fail closed when unconfigured.**
12. **Separate authorization per AI feature.** D5 alone does not authorize all four tools.

---

## 4. Target architecture

```text
User action
  → AI feature UI (selected text/pages, task, language)
  → local extraction (existing PDF.js/text pipeline)
  → local minimization (trim, deduplicate, redact obvious PII if enabled)
  → payload preview (what will be sent)
  → explicit consent
  → same-origin APOS AI gateway (FastAPI)
       → schema validation
       → provider/model allowlist
       → server-side consent re-check
       → quota/rate/budget
       → secret retrieval (server env/secret store)
       → provider adapter (TLS)
       → timeout/cancel/retry-once
  → response schema/size validation
  → sanitize/escape output
  → source-grounding/citation check
  → user review
  → explicit copy/download (no automatic action)
```

The gateway is a new server surface and requires a separate implementation/security review. It must not proxy arbitrary URLs or expose provider errors/keys.

---

## 5. Provider options (D5)

### Option A — Browser-local model

| Criterion | Assessment |
| --- | --- |
| Privacy | Strongest after model download; no document egress |
| Quality/context | Limited by device/model |
| Operations | Model hosting/CDN, WebGPU/WASM compatibility |
| Licensing | Weights/runtime licenses must be reviewed |
| Consent | Model-download consent; local-processing disclosure |
| Cost | No per-token fee; user hardware/download |
| Fit | Short summaries, simple rewrites, privacy-critical users |

### Option B — Self-hosted/local model

| Criterion | Assessment |
| --- | --- |
| Privacy | Strong if host/network isolated |
| Quality/context | Better than browser; depends on model/hardware |
| Operations | GPU/CPU, serving, updates, concurrency |
| Licensing | Model weights/serving stack review |
| Cost | Capex/opex, power, operations |
| Fit | Organization-controlled deployment |

### Option C — Consent-based external provider

| Criterion | Assessment |
| --- | --- |
| Privacy | Weakest; minimized text leaves the device |
| Quality/language | Usually strongest; provider-dependent |
| Contract | DPA, retention, training, residency, subprocessors |
| Keys | Server-side secret; rotation; abuse controls |
| Cost | Per-token/plan; budgets required |
| Fit | Optional tasks where local quality is insufficient |

**Recommendation (not an approval):** keep AI disabled until the owner chooses. If AI is required, start with a **text-only, consent-based external gateway** for a bounded assistant/summary pilot, or a self-hosted model if privacy/ops permit. Do not start with the agent.

### D5 decision matrix

The owner must record:

| Decision | Options | Owner answer |
| --- | --- | --- |
| Is generative AI required now? | Yes / No / Defer | |
| Default mode | None / Browser / Self-hosted / External | |
| Approved provider(s) | Names/IDs | |
| Approved model(s) | Names/IDs | |
| Data categories | Text only; pages; metadata? | |
| Consent model | Per-request; expiry; revocation | |
| Retention/training | Provider terms; no-training requirement | |
| Residency/subprocessors | Regions/providers | |
| Cost ceiling | Per request/day/month | |
| Fallback | Local extractive / error | |
| Key management | Secret store/rotation | |
| Evaluation thresholds | Metrics/acceptance | |
| Feature scope | Assistant / Summary / Translate / Agent | |

No answer is assumed.

---

## 6. Data minimization and consent

### 6.1 May send after consent (default proposal)

- Minimized extracted plain text.
- Selected page/section labels.
- Task type and target language.
- Character/token counts.

### 6.2 Must not send by default

- Original PDF/Office/image bytes.
- Embedded files/attachments.
- Rendered pages/screenshots.
- Images, annotations, comments, forms.
- Full document when a selected section is sufficient.
- User identity, account data, local paths.
- Document metadata unless explicitly approved.

### 6.3 Consent UX

- Per-request, affirmative action.
- No pre-checked box.
- Show provider/model, data categories, purpose, retention link, cost/quota and what is excluded.
- Show a payload preview or character count.
- Separate “Cancel” and “Send”.
- Consent denial leaves local extractive available.
- Server re-validates consent; browser state alone is not trusted.
- Revocation/expiry for any stored consent token.

### 6.4 Upload risks

- Users may paste/select sensitive text; show a sensitivity warning.
- Do not auto-send on file upload.
- Do not send the entire document when a selection is available.
- Do not retain the prompt/completion locally beyond the session unless the user explicitly saves it.
- Do not put document text in URLs, analytics, error reports or logs.

---

## 7. Provider and key security

| Control | Requirement |
| --- | --- |
| Provider allowlist | Server-side IDs; no client URL |
| Model allowlist | Approved model IDs only |
| Transport | TLS; certificate validation |
| Credentials | Server env/secret store; never browser |
| Key rotation | Documented; revoke compromised keys |
| SSRF | No user-controlled endpoint; egress allowlist |
| Response size | Cap bytes/tokens |
| Timeout | Per-request and total |
| Retry | At most one idempotent retry |
| Error handling | Generic user message; no provider internals/keys |
| Logging | Metadata only; no prompt/completion |
| DPA/terms | Retention, training, residency, subprocessors reviewed |
| Kill switch | Disable provider/feature without deployment |
| Cost guard | Per-request/day/global budget |

No provider SDK should be added until D5 and a dependency/security review.

---

## 8. Feature designs

### 8.1 P2.2 — AI Assistant

**Purpose:** Answer questions about a selected document/section with citations to source text.

**Scope:**

- User selects text/pages or a document section.
- Assistant receives minimized text + question.
- Response must cite source page/section spans.
- Read-only; no tool execution; no document modification.
- Local extractive fallback/no-AI state.

**Acceptance:**

- Answers are grounded in provided text; unsupported claims flagged.
- Citation/page mapping works.
- No document bytes/images sent.
- Consent shown and enforced server-side.
- Injection attempts do not change policy or execute tools.
- Output escaped; no automatic actions.
- Timeout/cancel/fallback tested.
- Owner acceptance.

**Complexity:** Medium/High; estimate 3–5 weeks after provider approval.

### 8.2 P2.3 — Generative Summary

**Purpose:** Produce a concise abstractive summary grounded in source text, distinct from the existing extractive summary.

**Scope:**

- Selected pages/section or bounded document.
- Source-grounded summary with citations.
- Preserve extractive summary as fallback and separate tool.
- No silent replacement of extractive output.

**Acceptance:**

- Summary claims are supported by source spans.
- Hallucination/groundedness evaluation meets owner-approved thresholds.
- Length/language controls work.
- No document bytes/images sent.
- Fallback works.
- Owner acceptance.

**Complexity:** Medium; estimate 2–4 weeks after provider approval.

### 8.3 P2.4 — AI Document Agent

**Purpose:** A read-only document agent that can answer, navigate and propose actions with explicit permissions.

**Scope (first slice):**

- Read-only retrieval over selected documents.
- Allowlisted tools: search text, list pages/sections, extract text.
- No write/delete/sign/send/upload/network tools.
- Every tool call validated, logged (metadata), and user-confirmed if it has any side effect.
- No autonomous loops beyond a bounded step count.
- No model-provided code/URL execution.

**Acceptance:**

- Injection cannot invoke unapproved tools.
- Tool allowlist and permission checks enforced server-side.
- Step/time/token limits.
- No data exfiltration.
- Audit trail metadata.
- Human confirmation for any action.
- Security review and owner acceptance.

**Complexity:** High/Very High; estimate 6–10 weeks after D5 and a separate agent authorization.

### 8.4 Translate Document

**Purpose:** Translate selected document text into an approved language.

**Important scope correction:** The current registry summary says “Translate document text while keeping layout.” No layout-preserving translation engine is designed or approved. The first implementation must be **text/Markdown output only** (or a clearly approximate text replacement), not a claim of layout preservation. Update the description before any Available status.

**Scope:**

- Text-only; selected pages/sections; target language.
- Optional glossary/formal tone if provider supports.
- Output as text/Markdown with source/target mapping.
- No original file upload by default.
- Language quality evaluation; no claim for unsupported languages.

**Acceptance:**

- Source text not silently omitted/duplicated.
- Target language correct for tested pairs.
- Numbers/names/URLs preserved where appropriate.
- No layout-preservation claim unless separately implemented and verified.
- Consent/retention/provider controls.
- Owner acceptance.

**Complexity:** Medium/High; estimate 3–5 weeks after provider approval.

---

## 9. Prompt injection and output safety

### 9.1 Prompt injection

- Delimit document text as untrusted data.
- Keep system/task instructions separate.
- No tool/action authority from model output.
- Reject instructions embedded in documents that attempt policy changes.
- Evaluate with injection strings, fake system messages, encoded instructions, tool-call attempts and multilingual variants.
- Agent tool calls require schema validation + allowlist + permission + confirmation.

### 9.2 Data exfiltration

- Do not render model output as raw HTML.
- Do not auto-fetch images/links in output.
- Sanitize URLs; no `javascript:`/`data:` links.
- CSP restricts external connections.
- No automatic email/upload/share.
- Output length cap; no hidden/encoded payload execution.
- No model-provided code execution.

### 9.3 Output validation

- Schema/length/type validation.
- Escape/plain-text rendering for untrusted output.
- Grounding/citation check.
- Language check.
- Refusal/uncertainty handling.
- Mark partial/streamed output as incomplete.
- Human review before copy/download/action.

---

## 10. Abuse, cost and rate controls

| Control | Proposal |
| --- | --- |
| Per-request characters | 12,000 default (existing contract) |
| Request body | 128 KiB |
| Timeout | 120 s |
| Retries | At most 1 |
| Per-IP rate | 20/min (align with conversion) |
| Per-day quota | Owner-set |
| Global budget | Owner-set USD ceiling |
| Concurrency | Bounded |
| Kill switch | Disable provider/feature |
| Anomaly alerts | Spikes, cost, errors |
| Anonymous abuse | Edge/WAF + quotas; no accounts by design |

No cost is incurred today because the runtime is disabled.

---

## 11. Auditability and retention

Log only metadata:

- Timestamp, task, provider/model ID, character/token counts, latency, status/error code, cost estimate, consent record ID, feature ID.

Do **not** log:

- Document text, prompts, completions, filenames, user identity, keys, download URLs.

Retention:

- Gateway metadata logs bounded (e.g. 30 days) and access-controlled.
- Provider retention/training terms must be contractually addressed.
- User-visible history is off by default.
- No cross-session memory without explicit approval.

---

## 12. Evaluation plan

No evaluation score exists yet because no provider is approved. When one is:

### 12.1 Datasets

- Summarization: short/medium/long documents, tables, multilingual.
- Q&A: answerable, unanswerable, multi-section, conflicting facts.
- Translation: language pairs, names/numbers/URLs, formal/informal.
- Injection: fake instructions, encoded payloads, tool-call attempts.
- Privacy: PII/sensitive strings, metadata, hidden text.
- Failure: timeout, provider error, malformed output, oversized response.

### 12.2 Metrics

- Groundedness/citation precision.
- Factual consistency.
- Completeness/coverage.
- Fluency/readability.
- Translation adequacy/fluency (human review).
- Injection resistance.
- Refusal correctness.
- Latency/cost.
- Leakage/exfiltration checks.

### 12.3 Acceptance

- Owner-approved thresholds per feature.
- Human review sample.
- No Critical/High security finding.
- Fallback/local extractive remains available.
- Results recorded with provider/model/version/date; no fabricated scores.

---

## 13. Failure handling

- Provider timeout → clear error; at most one retry.
- Provider outage → local extractive fallback or unavailable message.
- Rate/quota exceeded → explain and preserve local tools.
- Invalid/malformed output → reject, do not display as authoritative.
- Cancellation → abort request; no partial output presented as complete.
- Key/provider misconfiguration → fail closed; no fallback to an unapproved provider.
- Cost ceiling reached → disable external calls; keep local tools.

---

## 14. Implementation sequence

| Order | Feature | Prerequisite | Estimate |
| ---: | --- | --- | ---: |
| 1 | D5 decision + provider contract/DPA/key design | Owner/legal | 1–3 weeks |
| 2 | Same-origin AI gateway + consent + quota + audit | D5, D7 | 3–5 weeks |
| 3 | P2.2 AI Assistant (read-only Q&A) | Gateway + evaluation | 3–5 weeks |
| 4 | P2.3 Generative Summary | Assistant infrastructure | 2–4 weeks |
| 5 | Translate Document (text-only) | Provider language evaluation | 3–5 weeks |
| 6 | P2.4 AI Document Agent (read-only) | Separate agent authorization + security | 6–10 weeks |

Estimates are ranges, not dates. Each feature requires its own authorization and acceptance.

---

## 15. Security/test acceptance checklist

- [ ] D5 recorded with provider/model/data/consent/retention/cost.
- [ ] D7 authorization recorded for the specific feature.
- [ ] Provider contract/DPA/legal review complete.
- [ ] Server-side key storage/rotation verified.
- [ ] No key in browser/logs/source.
- [ ] Provider/model allowlist enforced.
- [ ] Consent shown and server-rechecked.
- [ ] Text-only payload verified; no file bytes/images/metadata.
- [ ] Prompt-injection tests pass.
- [ ] Output sanitization/exfiltration tests pass.
- [ ] Rate/quota/budget/kill switch tested.
- [ ] No content logging.
- [ ] Timeout/cancel/fallback tested.
- [ ] Grounding/evaluation thresholds met.
- [ ] Network audit shows only approved provider egress.
- [ ] Owner manual acceptance recorded.

---

## 16. Owner decision package for D5

### Minimum decision record

```text
D5 AI PROVIDER AND PRIVACY DECISION

Owner/entity: ______________________
Date: _____________________________
Decision reference: _______________

Generative AI required now: Yes / No / Defer
Default mode: None / Browser / Self-hosted / External
Approved provider(s): ______________________________
Approved model(s): _________________________________
Approved data categories: Text only / Pages / Other: ______
Explicitly excluded: Original files / Images / Metadata / Other: ______
Consent model: _____________________________________
Retention/training terms: ___________________________
Residency/subprocessors: ___________________________
Cost ceiling: ______________________________________
Fallback: __________________________________________
Key management: ____________________________________
Approved features: Assistant / Summary / Translate / Agent
Evaluation thresholds: ______________________________
Legal review reference: _____________________________
Signature: _________________________________________
```

This is a template. It is not signed or approved.

---

## 17. Conclusion

APOS is technically and organizationally prepared to evaluate AI, but **no AI runtime is authorized or active**. The safest path is to keep the local extractive summary, resolve D5 with a provider/privacy decision, start with a text-only read-only assistant/summary, and treat the agent and layout-preserving translation as later, separately authorized scopes.

**AI classification: DESIGN READY — RUNTIME DISABLED — D5/D7 PENDING — NO PROVIDER, KEY, MODEL OR EXTERNAL REQUEST.**
