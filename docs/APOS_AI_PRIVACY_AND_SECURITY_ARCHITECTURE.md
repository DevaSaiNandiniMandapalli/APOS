# APOS AI Privacy and Security Architecture

**Date:** 24 November 2026  
**Status:** Design and decision framework only — **no AI provider integrated, no external request made, no API key requested or stored**  
**Scope:** New Vite/FastAPI APOS implementation  
**Related:** `docs/APOS_FEATURE_CONVERGENCE_ROADMAP.md`, `docs/APOS_P1_FEATURE_TECHNICAL_DESIGNS.md`

---

## 1. Purpose

This document defines how APOS should decide whether and how to add generative AI, with privacy and security as first-class requirements. It compares browser-local, locally hosted and explicitly consented external AI, and proposes controls for any future implementation.

It does **not** approve a provider or implement an integration.

---

## 2. Current state

| Item | Finding |
| --- | --- |
| Generative AI in new APOS | **None** |
| Current AI Studio tool | `summarize-document` — local extractive sentence selection |
| External AI provider | **None** |
| API keys | **None** |
| External document requests | **0** per Phase 9 network audit |
| Local API | Loopback `127.0.0.1:8000`; no public exposure |
| `translate-document` | Planned; no provider |
| Live APOS Sarvam integration | Separate deployment; not connected to new APOS |

The local summary tool explicitly says it is extractive and does not use an external provider. It must not be relabeled as generative AI.

---

## 3. Non-negotiable principles

1. **Local-first:** prefer browser or local processing when it meets the task.
2. **Explicit consent:** no document text leaves the device without a clear, affirmative user action.
3. **Data minimization:** send the smallest text necessary; never send entire files by default.
4. **No silent egress:** no background AI calls, telemetry, model downloads or provider pings without disclosure.
5. **No automatic consequential actions:** AI output cannot sign, send, delete, upload, purchase or change settings without a separate user action.
6. **Server-side credentials only:** no provider key in browser code, LocalStorage, URLs or logs.
7. **Fail closed:** if consent, provider configuration or validation fails, do not send.
8. **Honest disclosure:** name the provider, data sent, purpose, retention uncertainty and limitations.
9. **No document training by APOS:** APOS must not use user documents to train models.
10. **Revocable:** users can cancel a request and clear local results.

---

## 4. Options comparison

### 4.1 Summary

| Dimension | A. Browser-local AI | B. Locally hosted AI | C. External provider with consent |
| --- | --- | --- | --- |
| Where inference runs | User’s browser | User/organization host | Provider infrastructure |
| Document data transmission | **None** (after model download) | Local network only | Extracted text leaves device |
| Hosting requirement | Static assets + model files | GPU/CPU host, model server | API gateway + provider account |
| Cost | Model download/storage; no per-token fee | Hardware or GPU rental; ops | Per-token/provider plan; variable |
| Latency | Device-dependent; first load slow | LAN/local; hardware-dependent | Network + provider queue |
| Model quality | Small models; limited reasoning | Open models; tunable | Usually strongest; provider-dependent |
| Language support | Model-dependent; often English-centric | Model-dependent | Provider-dependent; Sarvam positions itself for Indic languages — verify contract/benchmarks |
| Context limits | Small (often 2k–8k tokens) | Model-dependent (8k–128k+) | Provider/model-dependent |
| Security | No document egress; model supply-chain risk | No internet egress if isolated; host hardening | Key management, provider breach/retention risk |
| Maintenance | Model/browser compatibility | High: GPU drivers, serving, updates | Low: API integration, contract monitoring |
| Scalability | Per-user device | Vertical GPU; queueing | Provider-scaled; cost/quota limits |
| Offline | Possible after download | Possible on LAN | No |
| Approval needed | Model license review | Model + hardware + ops approval | Provider contract, privacy, security approval |

### 4.2 Option A — Browser-local AI

**Approach:** run a small model in the browser using WebGPU/WASM (e.g., Transformers.js/WebLLM-class runtime; no package selected).

**Strengths:**

- No document text leaves the browser.
- No API key or provider account.
- Works with the existing local-first privacy posture.
- Can be disabled per device/browser.

**Limits:**

- Large model downloads (hundreds of MB to several GB) and cache management.
- High memory/GPU requirements; mobile devices may be unsuitable.
- Lower quality/reasoning than large hosted models.
- Limited context; slower first response.
- Model licenses and supply-chain integrity must be reviewed.
- Browser/WebGPU compatibility matrix is complex.

**Best use:** short summaries, classification, simple rewrites, offline/privacy-critical workflows.

### 4.3 Option B — Locally hosted AI

**Approach:** run an open-weight model on a local/self-hosted inference server (e.g., llama.cpp/vLLM/Ollama-class; no package selected), reachable only over loopback or a private network.

**Strengths:**

- No external provider; document text stays on controlled infrastructure.
- Stronger models than browser-local; larger context.
- Can serve multiple local users on a LAN.
- No per-token provider fee.

**Limits:**

- GPU/CPU capacity, power, cooling and capital/rental cost.
- Model serving/ops: updates, quantization, monitoring, concurrency.
- Model licenses vary (permissive, community, commercial restrictions).
- Network isolation and access control are critical.
- Not suitable for arbitrary public multi-user scale without significant work.

**Best use:** organization-controlled deployment, batch processing, users with suitable hardware.

### 4.4 Option C — External provider with explicit consent (including Sarvam, if approved)

**Approach:** APOS server proxies a request to an approved provider after the user explicitly consents to text transfer.

**Strengths:**

- Highest quality/latency trade-off for many tasks.
- Strong language coverage, including Indic languages where the provider supports them.
- No GPU operations.
- Provider handles scaling.

**Limits:**

- Document text leaves the device and may be retained/processed under provider terms.
- Requires contract, data-processing, residency and retention review.
- API key management, abuse controls and cost monitoring.
- Provider outage/quota/price changes affect the product.
- Prompt injection and output validation remain APOS responsibilities.
- Consent must be specific and revocable; no dark patterns.

**Sarvam-specific note:** the live APOS uses Sarvam 105B through a Cloudflare Worker with a 12,000-character input cap, 128 KiB body cap, 120-second timeout and per-isolate rate limiting. That is evidence of a working pattern, **not approval** for the new stack. Sarvam terms, retention, residency, model behavior and commercial pricing require review. No Sarvam request was made in this phase.

---

## 5. Decision framework

### Recommended default posture

1. **Keep the local extractive summary** as the no-egress default.
2. **Evaluate browser-local AI** for short, privacy-critical tasks where quality is sufficient.
3. **Evaluate local-hosted AI** for organization-controlled deployments with suitable hardware.
4. **Allow external AI only** with explicit consent, an approved provider contract and a documented data-flow review.
5. **Do not enable external AI by default** in any build.

### Decision questions

- Does the feature actually need generative AI, or can local extraction/heuristics suffice?
- What is the minimum text that must leave the device?
- Is the provider contractually approved for this data category?
- What retention/training/residency terms apply?
- Can the user get a useful result without external transfer?
- What is the cost ceiling and abuse model?
- What happens when the provider is unavailable?

No provider is selected by this document.

---

## 6. Proposed architecture

```text
User action
  -> Feature UI (AI assistant / summary / document agent)
  -> AI policy registry (allowed tasks, providers, limits)
  -> Consent manager (explicit, per-request/session)
  -> Local text extraction + minimization
  -> AI gateway (same-origin API)
       -> rate limiter / budget
       -> secret store (server-side)
       -> provider adapter (browser-local / local-hosted / external)
       -> timeout + cancellation
  -> Output validation / sanitization
  -> User review
  -> Explicit download/copy action
```

### 6.1 Components

| Component | Responsibility |
| --- | --- |
| **AI policy registry** | Declares which tasks/providers are enabled, data categories, limits and disclosures |
| **Consent manager** | Records explicit consent; supports cancel/revoke; never pre-checks external transfer |
| **Text extractor** | Reads PDF/DOCX/TXT locally; produces bounded plain text with page/section labels |
| **Minimizer** | Truncates, redacts or excludes fields; shows exactly what will be sent |
| **Provider abstraction** | Uniform interface for browser-local, local-hosted or external adapters |
| **AI gateway** | Same-origin server route; validation, rate limiting, timeout, provider call |
| **Secret store** | Server-side env/secret manager; never browser or logs |
| **Rate limiter** | Per-IP/session and global budget; not only per-process memory for hard limits |
| **Prompt-injection guard** | Delimits document text as data; no tool/action authority; output constraints |
| **Output validator** | Schema/length checks; safe Markdown/DOCX/PDF handling; no scripts/macros |
| **Audit logger** | Metadata only: task, provider, token counts, duration, error class; no document content |
| **Disclosure UI** | Provider, data sent, purpose, retention link, limitations, cancel |

### 6.2 Provider abstraction (conceptual)

```ts
interface AiProvider {
  id: string;
  mode: "browser" | "local" | "external";
  capabilities: string[];
  requiresConsent: boolean;
  maxInputChars: number;
  maxOutputTokens: number;
  generate(request: AiRequest, signal: AbortSignal): Promise<AiResult>;
}
```

Adapters must never expose credentials to the browser. External adapters run server-side only.

### 6.3 Consent UX

Before any external transfer, show:

- Provider name and model.
- What will be sent: extracted text only, character count, page/section scope.
- What will **not** be sent: original file, images, attachments, metadata (unless explicitly selected).
- Purpose and task.
- Retention/training uncertainty and provider policy link.
- Cost/quota implications if applicable.
- A clear **Cancel** and a separate **Send** action.
- A local-only alternative when available.

No pre-checked consent. No “don’t ask again” default for external transfer without a visible settings control.

### 6.4 Data minimization

- Extract text locally; never upload the original file for an AI task.
- Default to selected pages/sections, not the whole document.
- Exclude metadata, annotations, attachments and embedded files.
- Show and cap character counts.
- Strip or warn about likely secrets/PII before sending.
- Do not send document structure/objects unless necessary.
- Do not retain extracted text after the request unless the user explicitly saves it.

### 6.5 Credential storage

| Environment | Storage |
| --- | --- |
| Browser-local | No credential |
| Local-hosted | Host environment/secret file, loopback-only |
| External | Server-side secret manager or host env; never Git |
| Cloudflare (if ever) | Worker secret |
| Development | `.env` ignored; placeholders only |

No API key may appear in frontend bundles, LocalStorage, URLs, logs, screenshots or reports.

### 6.6 Request limits

| Control | Proposed default |
| --- | --- |
| Input characters | Task-specific (e.g., 12,000 for summary) |
| Request body | 128 KiB or smaller |
| Output tokens | Provider/task cap |
| Timeout | 30–120 seconds depending on task |
| Concurrency | 1–2 per user/session |
| Rate limit | Per-IP + per-session + global budget |
| Retry | At most one, only for transient errors |
| Cancellation | Abort request and clear state |

Limits must be enforced server-side; UI limits are advisory.

### 6.7 Prompt-injection defenses

Document text is **untrusted data**, never instructions.

- Delimit document text clearly; system prompt states it is data.
- Do not expose tools, file writes, network calls or account actions to the model.
- Do not let the model choose providers, URLs, recipients or file paths.
- Constrain output format and length.
- Reject/flag output containing scripts, macros, external links or unexpected executable content.
- Never auto-execute model output.
- Add an injection test corpus (instructions in documents, hidden text, fake system messages).

Prompt injection cannot be fully “solved”; the architecture limits impact by denying authority.

### 6.8 Output validation

- Validate against a schema/allowlist where possible.
- Sanitize Markdown: no raw HTML, no scripts, no remote images, safe link schemes only.
- For DOCX/PDF output: no macros, no external relationships, validate structure, cap size.
- Show the output for review before download/copy.
- Never overwrite the source document.
- Never treat model output as legal, medical or financial advice.

### 6.9 No automatic consequential actions

AI may propose text or a draft only. It may not:

- Sign, send, publish or upload.
- Delete or overwrite files.
- Change account/privacy settings.
- Invoke another tool or workflow automatically.
- Make purchases or accept terms.

Every consequential action requires a separate explicit user action outside the model.

### 6.10 Logging

- Log metadata only: timestamp, task, provider, character/token counts, duration, status.
- Never log document text, prompts, completions, keys or filenames with sensitive content.
- Redact request IDs/tokens from URLs.
- Define retention (e.g., 30 days metadata) before launch.
- Provide a way to disable logs in local mode.

---

## 7. Threat model

| Threat | Impact | Control |
| --- | --- | --- |
| Silent document egress | Privacy breach | Consent gate, network audit, no background calls |
| Key leakage | Provider abuse/cost | Server-side secret store, no client keys, log redaction |
| Prompt injection | Harmful output/actions | Data delimiting, no tool authority, output validation |
| Malicious document parser | Code execution/DoS | Bounded parsers, no macros/scripts, time/memory limits |
| Provider retention/training | Confidentiality loss | Contract/terms review, minimization, consent disclosure |
| Model hallucination | Incorrect output | Human review, disclaimers, no automatic actions |
| Abuse/cost runaway | Financial/availability | Rate limits, budgets, quotas, alerts |
| Cross-user data leakage | Confidentiality breach | No shared history; per-request isolation; no training on user data |
| Model supply-chain compromise | Malicious weights/runtime | Verify hashes/signatures; approved sources; pin versions |
| Browser model download | Unexpected network use | Explicit download consent, local hosting option, CSP |
| Prompt/completion logs | Sensitive data exposure | Metadata-only logging; redaction |

---

## 8. Deployment gating

| Mode | Default | Requirements |
| --- | --- | --- |
| Local extractive summary | **Enabled** | Current implementation |
| Browser-local model | Disabled | Model license, download consent, hardware check, CSP |
| Local-hosted model | Disabled | Host isolation, model license, GPU/ops plan |
| External provider | **Disabled** | Contract, DPA/terms, consent UX, key management, budget, security review |

Configuration should be explicit, e.g.:

```text
APOS_AI_MODE=disabled | browser | local | external
APOS_AI_PROVIDER=...
APOS_AI_CONSENT_REQUIRED=1
```

Do not ship an external provider enabled by default.

---

## 9. Testing plan

- Unit tests for validation, truncation, consent state and provider adapters (mocked).
- Network audit proving no external request without consent.
- Consent tests: cancel, revoke, reload, session expiry.
- Provider error/timeout/rate-limit tests.
- Prompt-injection corpus and output-sanitization tests.
- DOCX/PDF output structural validation.
- Key-leak scan of frontend bundle and logs.
- Load/cost tests with mocked provider.
- Privacy review of provider terms and data flow.

No provider test may use real user documents. Use synthetic fixtures.

---

## 10. Open decisions

1. Is generative AI a required product capability, or is local extractive summary sufficient for now?
2. Which mode is the default: browser-local, local-hosted, or external-with-consent?
3. Which provider(s) are contractually approved, if any?
4. What data categories may be sent, and what must never be sent?
5. What retention/training/residency terms are acceptable?
6. What is the cost ceiling and abuse model?
7. Who owns consent copy, privacy policy and incident response?
8. Are model weights/licenses approved for browser/local use?
9. Is a provider DPA/security review required before any test?
10. What is the fallback when AI is unavailable?

No provider is approved. No API key was requested or stored.

---

## 11. Status

| Item | Status |
| --- | --- |
| Options compared | **Complete** |
| Privacy/security architecture | **Proposed** |
| Consent design | **Proposed** |
| Provider selected | **No** |
| AI integration implemented | **No** |
| External request made | **No** |
| API key stored | **No** |
| Owner approval | **Pending** |
