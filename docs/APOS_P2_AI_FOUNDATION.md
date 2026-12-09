# APOS P2.1 - AI Foundation

**Date:** 25 November 2026  
**Status:** Safe architecture and dormant contract prepared. **No provider integrated, no external AI request, no API key requested or stored.**  
**Scope:** New APOS Vite/FastAPI implementation  
**Related:** `docs/APOS_AI_PRIVACY_AND_SECURITY_ARCHITECTURE.md`, `docs/APOS_P0_1_AI_PROVIDER_DECISION.md`

---

## 1. Current state

| Item | Status |
| --- | --- |
| Generative AI runtime | **Disabled** |
| Approved AI provider | **None** |
| API keys | **None** |
| External AI requests | **0** |
| Browser-local AI model | None |
| Local/self-hosted model | None |
| Existing AI Studio tool | `summarize-document` - local extractive only |
| Planned AI tools | `ai-assistant`, `generative-summary`, `ai-document-agent`, `translate-document` |
| D5 owner decision | **Pending** |

The existing local extractive summarizer remains available and is not relabeled as generative AI.

---

## 2. P2.1 objective

Prepare a provider-independent foundation so that an approved provider can be added without rewriting feature logic or weakening privacy.

P2.1 delivers:

- A typed provider/policy contract.
- Explicit disabled runtime state.
- Input/text minimization helpers.
- Consent and external-egress gates.
- Output sanitization helpers.
- Documented request/response, streaming, timeout, rate-limit, token/cost and audit designs.
- No provider SDK, network call or credential path.

---

## 3. Dormant contract

Module:

```text
apps/apos-web/src/core/ai/provider-contract.ts
```

Key policy:

```ts
{
  runtimeEnabled: false,
  defaultMode: "none",
  externalEgressAllowed: false,
  consentRequired: true,
  allowedProviders: [],
  tasks: ["assistant", "generative-summary", "document-agent"],
  maxInputChars: 12_000,
  maxRequestBytes: 128 * 1024,
  timeoutMs: 120_000,
  maxRetries: 1,
  rateLimitPerMinute: 20,
  costBudgetUsd: 0,
  auditContent: false
}
```

Provider descriptor fields:

- `id`, `label`.
- `mode`: browser / local / external.
- `requiresConsent`.
- `maxInputChars`, `maxOutputTokens`.
- `status`: disabled / configured.

The current provider registry is empty. `assertAiRuntimeEnabled()` fails closed with `ai-runtime-disabled`. No `fetch` call exists in the contract, and the test suite verifies no network request occurs.

---

## 4. Target architecture for a future approved provider

```text
User action
  -> AI feature UI
  -> AI policy registry
  -> Consent manager
  -> Local text extraction
  -> Text minimization/redaction
  -> Same-origin AI gateway (FastAPI)
       -> request schema validation
       -> provider allowlist + consent re-check
       -> rate limit / budget
       -> server-side secret
       -> provider adapter
       -> timeout/cancel/retry-once
  -> Output schema + unsafe-content validation
  -> User review
  -> Explicit copy/download/action
```

### Provider abstraction

```ts
interface AiProvider {
  id: string;
  mode: "browser" | "local" | "external";
  capabilities: AiTask[];
  requiresConsent: boolean;
  maxInputChars: number;
  maxOutputTokens: number;
  generate(request: AiRequest, signal: AbortSignal): Promise<AiResult>;
}
```

Only server-side adapters may hold external credentials. Browser-local adapters may use a downloaded model after separate model-download consent; no such model is selected or integrated.

---

## 5. Request/response schema proposal

```json
{
  "task": "assistant",
  "provider": "approved-provider-id",
  "model": "approved-model-id",
  "input": {
    "text": "minimized extracted text",
    "characters": 12000,
    "source": "selected-pages-or-document"
  },
  "consent": {
    "acknowledged": true,
    "dataCategories": ["text"],
    "provider": "approved-provider-id",
    "timestamp": "ISO-8601"
  }
}
```

Response:

```json
{
  "output": {
    "text": "validated model output",
    "groundedSpans": [],
    "warnings": []
  },
  "usage": {
    "inputTokens": 0,
    "outputTokens": 0,
    "estimatedCostUsd": 0,
    "durationMs": 0
  },
  "provider": "approved-provider-id",
  "model": "approved-model-id"
}
```

No file bytes are sent. Text-only transfer is the proposed minimum.

---

## 6. Streaming

- Server-sent events or chunked same-origin responses.
- Client cancellation aborts the gateway request and provider call.
- Partial output is marked as partial and is not downloadable as a complete result until finished.
- Timeouts and provider errors preserve already emitted text but mark it incomplete.
- No hidden retry after partial output unless the user explicitly requests a retry.

No streaming implementation exists until a provider is approved.

---

## 7. Limits and cost controls

| Control | Proposed default |
| --- | --- |
| Input characters | 12,000 |
| Request body | 128 KiB |
| Timeout | 120 s |
| Retry | At most 1 transient retry |
| Rate limit | 20/min per IP/session |
| Global budget | Owner-approved monthly ceiling |
| Output tokens | Provider/model-specific, capped |
| Cost tracking | Per request + daily/monthly aggregate |
| Key handling | Server-side only |

Current `costBudgetUsd` is 0 and runtime is disabled.

---

## 8. Consent and data minimization

Required before any external transfer:

- Provider/model name.
- What text will be sent and character count.
- What will not be sent (original file, images, attachments, metadata by default).
- Purpose/task.
- Retention/training/residency uncertainty and policy link.
- Cancel and a separate Send action.
- No pre-checked consent.
- No silent background calls.

Local extractive summary remains the fallback.

---

## 9. Audit events

Metadata only:

- Task, provider/model ID.
- Input/output token count and estimated cost.
- Duration, status/error class.
- Consent decision (yes/no, timestamp).
- No document text, prompts, completions, filenames or user identifiers in logs.

---

## 10. Security controls

- Fail closed when runtime/provider/consent/keys are missing.
- Server-side key only; no key in browser, URLs, LocalStorage or logs.
- SSRF-safe provider URL allowlist; no arbitrary provider URL from the client.
- Prompt injection: document text is delimited as untrusted data; no tool authority.
- Output validation: max length, schema, unsafe HTML/script removal.
- No auto-execution/download of model output.
- Provider error normalization; no stack traces to client.
- Network audit for zero-request default state.

---

## 11. P2.1 tests

File: `apps/apos-web/src/core/ai/provider-contract.test.ts`

| Test | Result |
| --- | --- |
| Runtime disabled, no providers, no external egress | PASS |
| `assertAiRuntimeEnabled` fails closed without network | PASS |
| External provider without consent/egress rejected | PASS |
| Invalid limits rejected; valid local descriptor accepted | PASS |
| Text minimization caps at policy limit | PASS |
| Output sanitization removes scripts/tags/NULs | PASS |

Full unit suite after P2.1: **130/130** (see P2 test report).

---

## 12. Blocked items

- Provider selection/contract (D5).
- Consent/data policy approval.
- API key acquisition/management.
- Actual assistant, generative summary, agent or translation runtime.
- Any external AI request.
- Any model download.

These are **not** treated as failures of P2.1; they are owner-approval gates.
