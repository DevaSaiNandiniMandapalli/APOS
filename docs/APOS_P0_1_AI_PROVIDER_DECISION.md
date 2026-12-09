# APOS P0.1 AI Provider Decision

**Date:** 24 November 2026  
**Status:** Decision preparation only — **no provider selected, integrated or contacted; no API key requested or stored**  
**Decision ID:** D5  
**Related:** `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`, `docs/APOS_P0_1_OWNER_DECISION_REGISTER.md`, `docs/APOS_P0_1_P1_IMPLEMENTATION_ORDER.md`

> This is an engineering/privacy decision document, not a legal opinion. Provider contracts and data-processing terms require qualified review before any external AI use.

---

## 1. Current situation

| Item | Finding |
| --- | --- |
| Generative AI in new APOS | None |
| Current AI Studio tool | `summarize-document` — local extractive sentence selection |
| External AI provider | None |
| API keys | None |
| External document requests | 0 (Phase 9 network audit) |
| Local API | Loopback `127.0.0.1:8000`; not public |
| Planned `translate-document` | No provider |
| Live APOS AI | Sarvam 105B via Cloudflare Worker; separate deployment, not connected |

The new stack already has a privacy-preserving default: local extractive summary. Any generative AI must be added without weakening that default.

---

## 2. Decisions the owner must make

1. Is generative AI required for the product now?
2. Which mode is the default: none, browser-local, local-hosted, or external?
3. Which provider(s), if any, are approved?
4. What data categories may be sent, and what must never be sent?
5. What retention/deletion/training terms are acceptable?
6. What cost ceiling and abuse model apply?
7. What is the fallback when AI is unavailable?

No answer is assumed.

---

## 3. Option A — Browser-local AI

**Approach:** run a small model in the browser via WebGPU/WASM (runtime and model not selected).

| Criterion | Assessment |
| --- | --- |
| Document confidentiality | **Strongest** — no document text leaves the browser after model download |
| Data retention/deletion | APOS/provider has no document data; browser cache can be cleared |
| Provider processing | No external provider |
| Credential management | No API key |
| Prompt injection | Still possible in output; no tool authority |
| File upload limits | No upload; browser memory/model limits |
| Cost/rate limiting | Model download/storage; no per-token fee; user hardware |
| Consent/transparency | Consent for model download; clear local processing badge |
| Failure/fallback | Falls back to local extractive or no AI |
| Model licensing | Must review weights/runtime licenses |
| Operations | Model hosting/CDN, cache, compatibility |

**Advantages:** privacy, offline potential, no provider contract, no key.
**Disadvantages:** large downloads, weak devices, lower quality/context, browser compatibility, model supply-chain risk.
**Best for:** short summaries, classification, simple rewrites, privacy-critical workflows.

---

## 4. Option B — Self-hosted/local AI

**Approach:** run an open-weight model on a controlled host (llama.cpp/vLLM/Ollama-class; not selected), reachable over loopback/private network.

| Criterion | Assessment |
| --- | --- |
| Document confidentiality | Strong if host/network isolated; no third-party egress |
| Data retention/deletion | Controlled by operator; must define logs/retention |
| Provider processing | APOS/operator-controlled |
| Credential management | Local secret; network access control |
| Prompt injection | Same output risks; no tool authority |
| File upload limits | Controlled by APOS; text-only preferred |
| Cost/rate limiting | GPU/CPU capex or rental; power; ops |
| Consent/transparency | Disclose local model, data stays on host |
| Failure/fallback | Local extractive or queue; no provider outage |
| Model licensing | Weights/licenses vary; must review |
| Operations | **High** — GPU drivers, serving, updates, concurrency |

**Advantages:** stronger than browser, no external provider, controllable retention, larger context.
**Disadvantages:** hardware cost, ops burden, model licensing, scaling limits.
**Best for:** organization-controlled deployment, batch processing, users with hardware.

---

## 5. Option C — Consent-based external AI (including Sarvam as a candidate)

**Approach:** same-origin APOS gateway sends minimized text to an approved provider after explicit user consent.

| Criterion | Assessment |
| --- | --- |
| Document confidentiality | Weakest — extracted text leaves the device |
| Data retention/deletion | Provider terms; may retain/log/train unless contract says otherwise |
| Provider processing | Third-party subprocessors; residency/DPA review required |
| Credential management | Server-side secret; rotation; abuse controls |
| Prompt injection | APOS must delimit data, deny tool authority, validate output |
| File upload limits | Text-only; char/body caps; no original file |
| Cost/rate limiting | Per-token/provider plan; budgets, quotas, per-IP limits |
| Consent/transparency | **Explicit, specific, revocable**; provider/data/purpose/retention disclosure |
| Failure/fallback | Local extractive fallback; clear outage message |
| Model quality | Usually strongest; provider-dependent |
| Language support | Provider-dependent; Sarvam positions itself for Indic languages — verify contract/benchmarks |
| Operations | Lower than self-hosted; contract/vendor monitoring |

**Advantages:** quality, language coverage, no GPU ops, provider scaling.
**Disadvantages:** privacy/contract risk, retention uncertainty, key management, cost variability, vendor lock-in.
**Best for:** optional, consent-based tasks where local quality is insufficient and terms are approved.

### Sarvam-specific note

The live APOS uses Sarvam 105B with:

- Server-side key (`SARVAM_API_KEY`) in a Cloudflare Worker.
- 12,000-character input cap.
- 128 KiB body cap.
- 120-second timeout.
- Per-IP/per-isolate rate limiting (not a global quota).

That is a working pattern, **not approval** for the new stack. Before use, review:

- Commercial terms, pricing, quotas.
- Data retention/training/residency/subprocessors.
- Whether the provider is acceptable for the document categories APOS handles.
- Model behavior for Indic languages and document tasks.
- DPA/security review and incident notification.

No Sarvam request or key was used in this phase.

---

## 6. Comparison matrix

| Criterion | A. Browser-local | B. Self-hosted | C. External consent |
| --- | --- | --- | --- |
| Confidentiality | **Best** | Strong (if isolated) | Weakest |
| Retention/deletion | No provider data | Operator-defined | Provider-defined |
| Provider processing | None | Operator | Third-party |
| Credential management | None | Local secret | Server-side secret + rotation |
| Prompt injection | Output risk | Output risk | Output + provider risk |
| File upload limits | No upload | No/controlled | Text-only, strict caps |
| Cost | Download/hardware | Hardware/ops | Per-token |
| Rate limiting | Device | Local quotas | Gateway quotas |
| Consent/transparency | Model download consent | Local disclosure | **Explicit per-transfer consent** |
| Failure/fallback | Local extractive | Local fallback/queue | Local extractive/offline |
| Quality | Low–medium | Medium–high | High |
| Language coverage | Model-dependent | Model-dependent | Provider-dependent |
| Context | Small | Medium–large | Provider-dependent |
| Maintenance | Medium | High | Medium |
| Scalability | Per device | Vertical | Provider-scaled |

---

## 7. Recommended default posture

**Recommendation (for owner decision):**

1. **Keep local extractive summary as the default.** It is already implemented, private and honest.
2. **Do not enable external AI by default.**
3. **Evaluate browser-local AI** first for short, privacy-critical tasks where quality is sufficient.
4. **Evaluate self-hosted AI** for organization-controlled deployments with suitable hardware.
5. **Allow external AI only** after D5 approval, provider contract/DPA review, consent UX and security testing.
6. **Sarvam is a candidate, not an approved provider.**

This preserves the strongest privacy default while leaving a path to higher quality.

---

## 8. Required controls for any external mode

- Explicit consent panel: provider, data sent, purpose, retention link, cancel/send.
- Text-only transfer; no original file by default.
- Character/body caps and page/section selection.
- Server-side key only; no browser/localStorage keys.
- Per-IP/session/global rate limits and cost budget.
- Timeout, cancellation, retry-once for transient errors.
- Prompt-injection defenses; no tools/actions.
- Output validation/sanitization; no auto-execution.
- Metadata-only logs; no document text/prompts/completions.
- Fallback to local extractive or clear error.
- Provider outage/error handling.

---

## 9. Failure handling and fallback

| Failure | Required behavior |
| --- | --- |
| Provider unconfigured | Hide/disable external mode; local extractive remains |
| Consent denied | Do not send; offer local alternative |
| Timeout | Cancel; clear message; no partial output presented as complete |
| Rate limit | Explain; retry-after; do not loop |
| Provider 5xx | Fallback/error; no automatic retry storm |
| Invalid output | Reject/flag; never auto-download |
| Key missing/rotated | Fail closed; operator alert; no client key |
| Cost budget exhausted | Disable external mode; local fallback |

---

## 10. Cost and operations implications

| Mode | Indicative cost | Operations |
| --- | --- | --- |
| Browser-local | Model download/storage; no per-token fee | CDN/cache, compatibility, model updates |
| Self-hosted | GPU/CPU hardware or rental; power; ops | Serving, drivers, monitoring, scaling |
| External | Per-token/provider plan; variable | Contract, quotas, key rotation, abuse control |

No provider quote or benchmark was obtained. Costs are indicative and require owner approval.

---

## 11. Decision options for the owner

| Option | Description | Recommendation |
| --- | --- | --- |
| **D5-A** | No generative AI now; keep local extractive | Safe, lowest cost |
| **D5-B** | Browser-local AI only | Privacy-first, hardware-limited |
| **D5-C** | Self-hosted AI only | Controlled, ops-heavy |
| **D5-D** | External AI with consent, approved provider | Quality-first, contract-heavy |
| **D5-E** | Hybrid: local-first + optional approved external | Flexible, most complex |

**Recommended default:** **D5-A now**, with **D5-B evaluation** before any external provider. Do not choose D5-D/E until provider terms and consent architecture are approved.

---

## 12. What requires explicit owner approval

- [ ] Whether generative AI is in scope now.
- [ ] Default mode (none/browser/local/external/hybrid).
- [ ] Provider(s) and contract/DPA.
- [ ] Data categories allowed to leave the device.
- [ ] Retention/deletion/training terms.
- [ ] Cost ceiling and rate-limit policy.
- [ ] Consent copy and privacy disclosure.
- [ ] Model licenses for browser/local.
- [ ] Fallback policy.
- [ ] Security review and test plan.

No provider is approved. No external request was made. No API key was requested or stored.
