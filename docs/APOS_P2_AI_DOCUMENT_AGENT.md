# APOS P2.4 - AI Document Agent

**Date:** 25 November 2026  
**Status:** Safety design prepared; **no agent runtime**. Tool remains **Planned**.  
**Tool ID:** `ai-document-agent`

---

## 1. Current state

| Item | Status |
| --- | --- |
| Agent runtime | Not implemented |
| Tool execution | None |
| Shell/filesystem/network tools | None |
| Provider | None |
| Registry status | Planned |
| External requests | 0 |

No fake agent loop, hidden tool execution or simulated document modification exists.

---

## 2. Intended safe capabilities

When approved:

- Read selected document text.
- Answer questions with source references.
- Extract structured information.
- Compare documents.
- Generate reports/summaries.
- Propose explicitly authorized document workflows.

The agent never receives unrestricted local filesystem, shell or network access.

---

## 3. Safety architecture

```text
User instruction
  -> intent/policy validation
  -> document context minimization
  -> model proposal
  -> tool allowlist check
  -> permission check
  -> explicit user confirmation (for modifications)
  -> validated tool call
  -> audit event
  -> result review
```

### Defaults

- Read-only.
- No automatic writes, deletes, uploads, sends, signatures or purchases.
- No arbitrary URL fetches.
- No shell or OS commands.
- Tool allowlist only.
- Per-request permission scope.
- Explicit confirmation for any modification.
- Document text is marked as untrusted data.

---

## 4. Tool contract

Each tool must declare:

- ID, description and input schema.
- Read/write classification.
- Required permission.
- Resource limits.
- Output schema and validation.
- Audit event fields.
- Failure/rollback behavior.

Proposed initial read-only tools:

- Search document text.
- Read a page/section.
- Extract table-like text (where already supported).
- Compare text regions.

No write tool will be enabled before a separate approval.

---

## 5. Prompt-injection defenses

- System instructions and document content are separated.
- Document text cannot change policy, permissions or tool allowlists.
- Model output is untrusted until schema validation passes.
- No tool arguments are executed directly from free-form model text.
- Suspicious instructions in documents are surfaced, not obeyed.
- No hidden chain-of-thought storage.

---

## 6. Audit and privacy

- Metadata-only audit: task, tool ID, permission, duration, status, token/cost.
- No document text, prompts or completions in logs.
- No cross-session memory by default.
- No document training by APOS.
- Provider egress only after explicit consent.
- All outputs require human review.

---

## 7. Required tests before Available

- Tool allowlist/permission denial.
- Read-only default.
- Modification confirmation.
- Prompt-injection corpus.
- Path traversal/shell/network attempts.
- Output schema validation.
- Audit log content.
- Provider failure/timeout/cancel.
- Sensitive-data leakage.
- No external requests without consent.

## 8. Blocked reason

D5 AI approval, provider/consent policy and agent tool permissions are not approved. The agent remains Planned and is not implemented.
