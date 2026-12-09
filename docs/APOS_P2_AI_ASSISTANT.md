# APOS P2.2 - AI Assistant

**Date:** 25 November 2026  
**Status:** Design prepared; **runtime blocked pending D5 provider/consent approval**. Tool remains **Planned**.  
**Tool ID:** `ai-assistant`

---

## 1. Current state

| Item | Status |
| --- | --- |
| Runtime implementation | **Not implemented** |
| Registry status | **Planned** |
| Provider | None |
| Consent backend | None |
| External requests | 0 |
| Mock responses | None |

No endpoint, UI playground, fake answer or simulated model is provided.

---

## 2. Intended user workflow

1. User selects a local document or pasted text.
2. APOS extracts and minimizes text locally.
3. User chooses: ask a question, explain, rewrite or summarize conversationally.
4. APOS displays the proposed text scope and character count.
5. If external mode is approved, a specific consent panel appears.
6. User explicitly sends; cancellation is available.
7. Response is streamed and marked AI-generated.
8. User reviews, copies or downloads; no automatic action is taken.

Until approval, only the local extractive summarizer remains available.

---

## 3. Context management

- Default context: selected pages/sections, not whole document.
- Cap: 12,000 characters initially.
- Page/section labels retained for source grounding.
- Attachments, embedded files and metadata excluded by default.
- Conversation history only if the owner approves persistence.
- No cross-document or cross-session context by default.
- Clear/reset removes local conversation state.

---

## 4. Streaming and cancellation

- Same-origin server route, not direct browser-to-provider.
- Streamed chunks rendered as plain text/Markdown with sanitization.
- Cancel aborts the provider request.
- Partial output is labelled incomplete.
- Timeout and provider errors return a clear message and local fallback suggestion.
- No background retry/stream after the user leaves the page.

---

## 5. Consent/UI requirements

Before any external transfer:

- Provider and model.
- Exact character count and selected scope.
- Data categories sent and excluded.
- Purpose.
- Retention/training/residency disclosure link.
- Cost/quota notice.
- Cancel and Send.
- No pre-checked consent.
- Local extractive alternative.

Current state: no consent UI is shown because no runtime/provider is enabled.

---

## 6. Source grounding

- Preserve page/section labels for citations.
- Do not present model interpretation as a source quote.
- Mark generated text clearly.
- Provide “not found in source” behavior rather than inventing facts.
- Flag unsupported claims when evaluation detects them.
- Never cite content that was not in the minimized input.

---

## 7. Security and privacy

- No provider key in browser.
- Text-only transfer.
- Prompt injection treated as untrusted document content.
- No tool/action authority.
- Output sanitized; no HTML/script execution.
- No document/prompt/completion logging.
- Rate limit, budget, timeout and cancellation.
- Provider allowlist; no client-provided endpoint URL.

---

## 8. Required tests before Available

- Consent denied/revoked -> no request.
- Provider not configured -> disabled.
- Input cap/truncation disclosure.
- Streaming/cancel/timeout.
- Rate limit/budget exhaustion.
- Prompt injection corpus.
- Source-grounding checks.
- Output sanitization.
- Network audit: zero external requests without consent.
- Key-leak scan.
- Accessibility/responsive UI.

## 9. Blocked reason

D5 AI mode/provider and consent/data policy are not approved. The tool must remain Planned and must not expose a fake assistant.
