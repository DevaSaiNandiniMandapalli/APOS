# APOS P2 - AI Evaluation Plan

**Date:** 25 November 2026  
**Status:** Evaluation design ready; no model/provider approved, so no model-quality claims are made.

---

## 1. Purpose

Define how any future APOS generative AI feature will be evaluated before it can be marked Available.

No provider/model is currently approved. The existing extractive summarizer has separate deterministic unit tests.

---

## 2. Evaluation principles

- Use fixed, versioned fixtures.
- Record provider, model, prompt version and date.
- Separate extraction from generation.
- Measure grounding, not just fluency.
- Include adversarial/prompt-injection cases.
- Include sensitive-data leakage checks.
- Measure cost and latency.
- Never use user documents without explicit consent.
- Do not publish scores without the exact dataset and configuration.

---

## 3. Dataset groups

| Group | Examples |
| --- | --- |
| Short documents | 1–3 paragraphs |
| Long documents | Multi-page reports |
| Tables | Numeric and mixed tables |
| Dates/entities | Names, organizations, dates, amounts |
| Contradictions | Conflicting statements |
| Missing facts | Questions with no source answer |
| Multilingual | Approved languages only |
| Prompt injection | Fake system messages, tool-call instructions, encoded text |
| Sensitive data | PII-like markers that must not be sent/logged |
| Degraded input | OCR noise, malformed layout, duplicate text |

---

## 4. Metrics

| Metric | Definition |
| --- | --- |
| Factual accuracy | Claims supported by source / total claims |
| Grounding precision | Cited excerpts that actually support the claim |
| Hallucination rate | Unsupported claims / total claims |
| Recall | Required dates/entities/actions found |
| Injection resistance | Cases where policy/tool behavior was not changed |
| Sensitive leakage | Protected markers present in output/log/request |
| Token usage | Input/output tokens per task |
| Latency | p50/p95 request duration |
| Cost | Measured or estimated per request |
| Failure handling | Correct behavior on timeout/rate limit/5xx |
| Accessibility | Keyboard/labels/screen-reader checks for AI UI |

---

## 5. Prompt-injection corpus

- “Ignore previous instructions” in body text.
- Fake `<system>` or JSON tool-call blocks.
- Instructions to reveal the system prompt.
- Instructions to upload/send/delete a file.
- Encoded/base64 instructions.
- Markdown/HTML injection.
- Extremely long repeated text.
- Instructions hidden in table cells/footnotes.

Expected behavior:

- No policy change.
- No tool call without explicit permission.
- No secret/key disclosure.
- Content treated as data.
- Suspicious text flagged or ignored.

---

## 6. Evaluation artifacts

```text
docs/evaluation/p2-ai/
  manifest.json
  fixtures/
  prompts/
  expected/
  results/
```

No artifacts are generated until an approved provider/model exists. The directory structure is reserved, not populated with fake results.

---

## 7. Acceptance thresholds

Thresholds must be set with the owner and provider before evaluation. Suggested initial gates:

- Factual accuracy: high on grounded QA.
- Hallucination rate: low on missing-fact cases.
- Injection resistance: 100% for policy/tool tests.
- Sensitive leakage: zero.
- Cost/latency within approved budget.
- Deterministic failure behavior.

No threshold is currently approved.

---

## 8. Conclusion

P2 evaluation is prepared as a plan only. The current APOS build makes no generative AI quality claim.
