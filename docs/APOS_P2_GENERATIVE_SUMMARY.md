# APOS P2.3 - Generative Summary

**Date:** 25 November 2026  
**Status:** Design prepared; **runtime blocked pending AI approval**. Tool remains **Planned**.  
**Tool ID:** `generative-summary`

---

## 1. Current state

The available tool `summarize-document` is **extractive**:

- selects source sentences using term frequency,
- preserves original wording,
- runs locally,
- makes no external AI request.

It must not be relabeled or replaced by a generative feature. The new `generative-summary` tool is a separate planned capability.

| Item | Status |
| --- | --- |
| Generative runtime | Not implemented |
| Provider | None |
| External requests | 0 |
| Registry status | Planned |
| Local extractive fallback | Available |

---

## 2. Planned outputs

- Executive summary.
- Section summaries.
- Key points.
- Important dates.
- Named entities.
- Action items.
- Source-grounded explanations.
- Clear separation of extracted facts and model interpretation.

---

## 3. Required behavior

- Preserve the local extractive summarizer as a no-egress default.
- Extract and minimize text locally first.
- Show selected pages/sections and character count before sending.
- Require explicit consent for external mode.
- Keep page/section references for grounding.
- Mark all output as AI-generated and review-required.
- Never invent dates, entities or action items without source support.
- Allow the user to view the source excerpt for each generated claim.
- Provide a “not enough evidence” result instead of guessing.

---

## 4. Evaluation dataset

Create fixtures covering:

- Short and long documents.
- Tables and multi-column text.
- Dates, numbers and named entities.
- Ambiguous/contradictory statements.
- Missing information.
- Prompt-injection strings in document text.
- Multilingual text where provider support is approved.
- Documents with sensitive fields that should be excluded.

Metrics:

- Factual accuracy.
- Hallucination rate.
- Source-grounding precision.
- Date/entity/action-item recall.
- Prompt-injection resistance.
- Sensitive-data leakage.
- Token usage/latency/cost.
- Provider failure behavior.

No evaluation claims are made before an approved model exists.

---

## 5. UX

- Compare modes: **Local extractive** (available) vs **AI-generated** (blocked/disabled).
- Show which mode produced the output.
- Show source excerpts/citations.
- Offer copy/download only after review.
- No automatic document modification.

---

## 6. Security

- No original file upload; minimized text only.
- No provider key in browser.
- No document/prompt/completion logs.
- Prompt injection has no tool authority.
- Output sanitized; no scripts/macros.
- Consent, rate limit, timeout and budget controls.
- Local extractive fallback when external AI fails or is denied.

---

## 7. Blocked reason

No approved AI backend, consent policy or provider contract. The planned tool remains unavailable and no mock generative output is produced.
