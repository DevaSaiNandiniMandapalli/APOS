# APOS P2.0 — Development Readiness Matrix

**Date:** 25 November 2026  
**Scope:** New APOS implementation only. The existing live APOS remains independent.  
**Status:** Planning and gate classification for the P2.0 baseline. **P3.2A is now implemented and verified; P3.3–P3.9 remain unauthorized.**  
**Registry baseline at P2.0:** 54 tools — 49 Available, 1 Conditional (`office-to-pdf`), 4 Planned (`translate-document`, `ai-assistant`, `generative-summary`, `ai-document-agent`).

> **Post-P3.2A note (25 November 2026):** P3.2A PDF to Markdown is implemented and verified; the current registry is 55 tools — 50 Available, 1 Conditional, 4 Planned. The P3.2 row below remains as the historical readiness classification. See `docs/APOS_P3_2A_IMPLEMENTATION_REPORT.md`.

---

## 1. Classification rules

| Classification | Meaning | What is permitted now |
| --- | --- | --- |
| **Preparation only — permitted now** | Documentation, audits, requirement definitions, fixture/test-plan design, non-destructive verification and dependency research that do not change runtime behavior. | Yes, within the task scope. No application functionality changes. |
| **Requires owner approval** | Implementation, distribution, licensing, Git, AI enablement or scope expansion needs an explicit owner decision. | No implementation until the named decision is recorded. |
| **Requires legal review** | Ownership, license, notices/SBOM, AGPL boundary, trademark, provider terms or public release needs qualified counsel. | No public/commercial release or legal claim. |
| **Requires technical dependency** | A required engine, library, model, data set, service or environment capability is missing or unverified. | Research/feasibility only; do not fake the capability. |
| **Not authorized** | Explicitly outside the current owner authorization or prohibited by the master rules. | No work beyond documentation and risk analysis. |

A task may have a primary classification plus additional gates. A feature is **Available** only after genuine implementation, real input/output processing, independent output validation, automated tests, browser E2E, security review, regression testing and documentation. This matrix does not promote any planned or conditional feature.

---

## 2. Governance decisions

| ID | Task | Current verified state | Primary classification | Additional gates | Key dependencies | Main risk | Acceptance evidence required |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **G1 / D1** | Ownership and provenance attestation | No signed attestation; authorship undocumented | Requires owner approval | Legal review | Provenance inventory, source inventory, distribution model | Unproven chain of title | Completed, signed, dated attestation with disclosures |
| **G2 / D2** | Root license and terms | `UNLICENSED`; no `LICENSE` | Requires owner approval | Legal review | D1, distribution model, contribution policy | Distribution without rights | Approved license text, package metadata, legal review |
| **G3 / D3** | Third-party notices and SBOM | Audit complete; no notice file/SBOM | Requires owner approval | Legal review | D1/D2, dependency trees, image contents | Attribution/source-obligation breach | Approved notice structure and per-release SBOM policy |
| **G4 / D4** | Acquisition repository handling | Five independent MIT clones; pins verified; not in images | Requires owner approval | Legal review | Provenance inventory, Dockerfile review | Accidental relicensing/foreign history | Owner-approved exclusion/submodule/vendor decision |
| **G5 / D5** | AI provider and privacy policy | Dormant contract; no provider, key or request | Requires owner approval | Legal review for external; technical dependency for any runtime | Provider/consent/key/evaluation package | Document-data exposure, retention, cost | Approved mode/provider/data policy/consent/security review |
| **G6 / D6** | Git initialization and private remote | No `.git`, no remote; ignore corrections not applied | Requires owner approval | Technical dependency | D1–D4, backup, secret/large-file scan | Secret/foreign-history leak | Approved plan, ignore review, dry-run, private remote policy |
| **G7 / D7** | Future development authorization | P1.1–P1.5 complete; P3.1 audit complete; P3.2+ not authorized | Requires owner approval | Technical dependency per slice | D1–D4/D6 or local-only exception; D5 for AI | Scope creep, unverified claims | Explicit per-slice authorization and acceptance criteria |
| **G8 / D8** | Qualified legal review | Not scheduled; no legal clearance claimed | Requires legal review | Owner approval | D1–D5 inputs | Legal/IP exposure | Engagement record and documented review outcome |

---

## 3. P2 AI tasks

| ID | Task | Current verified state | Primary classification | Additional gates | Key dependencies | Main risk | Acceptance evidence required |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **P2.1** | AI foundation | Dormant provider contract, policy, minimization, sanitization; 6/6 tests | Preparation only — permitted now (maintenance) | Requires owner approval for any runtime | D5 for provider enablement | Accidental egress or fake capability | Contract remains disabled; no fetch/key/provider; tests green |
| **P2.2** | AI Assistant | Planned; no runtime, route or mock output | Requires owner approval | Legal review (provider terms), technical dependency (backend) | D5, D7, consent/key/evaluation | Data exposure, hallucination, prompt injection | Approved provider/consent/key design; streaming/cancel/timeout tests; source grounding |
| **P2.3** | Generative Summary | Planned; local extractive summary remains separate and Available | Requires owner approval | Legal review, technical dependency | D5, D7, approved model, evaluation dataset | Hallucination, source mismatch, silent replacement | Grounding/hallucination evaluation; extractive fallback preserved |
| **P2.4** | AI Document Agent | Planned; no agent loop, tools or permissions | Requires owner approval | Legal review, technical dependency, security review | D5, D7, tool permissions/audit design | Tool abuse, data loss, injection | Read-only default; allowlist; confirmation; injection/audit tests |
| **P2.5** | AI security and evaluation | Threat model and evaluation plan complete; no model-quality claim | Preparation only — permitted now | Requires owner approval to execute against a provider | D5, approved provider/model | Untested provider behavior | Approved dataset/thresholds; measured results; no fabricated scores |
| **P2.6** | Translate Document | Planned; no provider | Requires owner approval | Legal review, technical dependency | D5, D7, approved provider/model | Language quality, data exposure | Provider approval, consent, evaluation, output validation |

**AI runtime remains disabled.** No provider SDK, API key, model download, external request or mock AI response is authorized.

---

## 4. P3 feature roadmap

### P3.1 — Feature-gap audit

| Field | Value |
| --- | --- |
| Current state | Complete |
| Classification | Preparation only — completed |
| Implementation | None |
| Notes | The audit compares the new 54-tool registry with the live 43-tool inventory and documents capability gaps. It does not authorize implementation. |

### P3.2 — PDF to Markdown

| Field | Value |
| --- | --- |
| Current state | **Implemented and verified as P3.2A; Available** |
| Primary classification | Complete for P3.2A; P3.2B (local-service/image export) requires owner approval |
| Additional gates | P3.2A: none beyond completed tests; P3.2B: technical, security and owner approval |
| Key dependencies | PDF.js text/annotations, geometry heuristics, existing safe preview |
| Main risk | Medium - approximate structure; scanned pages need OCR; table fidelity is limited |
| Permitted now | Maintenance, regression, documentation and defect fixes within P3.2A scope |
| Not permitted now | P3.2B, binary image export, backend conversion, claims of layout fidelity |
| Acceptance evidence | 33/33 Docker E2E; 18 unit tests; independent pdfplumber/pypdf verification; source unchanged; documented limitations |

### P3.3 — PDF to HTML

| Field | Value |
| --- | --- |
| Current state | Not implemented; no Available registry entry |
| Primary classification | Requires owner approval (D7) for implementation; preparation only now |
| Additional gates | Technical dependency, security review, legal review if new library |
| Key dependencies | Text/layout extraction, image extraction, HTML/CSS packaging, sanitization, ZIP/asset bounds |
| Main risk | High — layout reconstruction, embedded images, XSS/escaping, package size |
| Permitted now | Self-contained-package design, sanitization requirements, test-plan design |
| Not permitted now | Runtime implementation, external asset fetching, claims of exact layout |
| Acceptance evidence | Offline HTML package opens with no external requests; escaped text; bounded images; independent parse/render check |

### P3.4 — Header/footer, background and metadata editing

| Field | Value |
| --- | --- |
| Current state | Not implemented; `pdf-metadata` is read-only; watermark/page-number tools exist separately |
| Primary classification | Requires owner approval (D7) for implementation; preparation only now |
| Additional gates | Technical dependency, security/privacy review |
| Key dependencies | pdf-lib page drawing, metadata handling, preservation policy, output reopen |
| Main risk | Medium — overlay vs original content confusion; metadata/XMP loss; page-box interactions |
| Permitted now | Requirements, field/placement matrix, metadata-preservation policy, acceptance criteria |
| Not permitted now | Runtime implementation or claims of native background removal |
| Acceptance evidence | Reopened output preserves pages/content; header/footer/background placement verified; metadata fields verified; source unchanged |

### P3.5 — Spreadsheet viewer/editor

| Field | Value |
| --- | --- |
| Current state | Only Excel/CSV→PDF renderers; no viewer, cell editor, formula engine, sort/filter or XLSX round-trip |
| Primary classification | Requires owner approval (D7) for implementation; preparation only now |
| Additional gates | Technical dependency, legal review if a new XLSX library is added, security review |
| Key dependencies | Workbook parsing, virtualized grid, formula/cached-value model, export validation, limits |
| Main risk | High — formula recalculation, macros, charts, merged cells, destructive export |
| Permitted now | Read-only viewer scope, format/limits research, fixture design, capability wording |
| Not permitted now | Calling the current tools a spreadsheet editor; implementing editing or formula recalculation |
| Acceptance evidence | Real XLSX fixtures; sheet navigation; formula vs cached value inspection; no invented data; bounded grid; output reopen validation |

### P3.6 — Presentation viewer/editor

| Field | Value |
| --- | --- |
| Current state | Only PPTX→PDF renderer; no slide viewer, editor, shape/text/theme model or PPTX round-trip |
| Primary classification | Requires owner approval (D7) for implementation; preparation only now |
| Additional gates | Technical dependency, legal review if a new PPTX library is added, security review |
| Key dependencies | Slide parsing, thumbnails, shape/text model, theme handling, export validation |
| Main risk | High — unsupported objects, fidelity loss, flattened output presented as editable |
| Permitted now | Read-only viewer scope, unsupported-object inventory, fixture design, capability wording |
| Not permitted now | Slide editing, theme authoring, claims of editable round-trip |
| Acceptance evidence | Slide count/order; visible text/images; unsupported content reported; bounded previews; independent reopen validation |

### P3.7 — Annotation and object editing research

| Field | Value |
| --- | --- |
| Current state | No annotation editor or object-selection/editing model |
| Primary classification | Preparation/research only for feasibility; implementation Requires owner approval (D7) |
| Additional gates | Technical dependency, high-risk security review |
| Key dependencies | Annotation dictionaries, appearance streams, object/resource model, producer variability |
| Main risk | Very high — corrupt content, lost annotations, false native-editing claims |
| Permitted now | Paper research, fixture inventory, whitelist/feasibility criteria, risk register |
| Not permitted now | Prototype code, object mutation, arbitrary annotation editing or native-text-editing claims |
| Acceptance evidence | Whitelist validated independently; unsupported annotations preserved/reported; output reopen/render checks |

### P3.8 — Conversion fidelity and OCR-assisted conversion

| Field | Value |
| --- | --- |
| Current state | PDF→Office/images and Office→PDF renderers available with documented limits; `office-to-pdf` Conditional because LibreOffice is absent; OCR is English-only |
| Primary classification | Requires owner approval (D7) for implementation; preparation only now |
| Additional gates | Technical dependency (LibreOffice/OCR data), legal review for new engines, security review |
| Key dependencies | Approved conversion engine, layout/table fixtures, OCR language data, rendered-page comparison |
| Main risk | High — layout/table/font loss, false “pixel-perfect” claims, AGPL/GPL engine exposure |
| Permitted now | Fidelity-tier definitions, fixture/benchmark design, engine/license comparison, limitation documentation |
| Not permitted now | Installing unapproved engines, promoting `office-to-pdf` without verification, claiming lossless conversion |
| Acceptance evidence | Independent page/text/table/image comparison; unsupported content report; source unchanged; regression fixtures |

### P3.9 — Offline/PWA

| Field | Value |
| --- | --- |
| Current state | Not implemented; online-first architecture |
| Primary classification | Preparation only (design/privacy threat model); implementation Requires owner approval (D7) |
| Additional gates | Technical dependency, legal/privacy review, security review |
| Key dependencies | Service worker/cache design, explicit opt-in, bounded cache expiry/deletion, stale-asset policy |
| Main risk | Medium–high — silent caching of sensitive documents, stale security assets, storage leakage |
| Permitted now | Threat model, cache/deletion UX requirements, offline-scope definition |
| Not permitted now | Service-worker implementation or document caching |
| Acceptance evidence | Explicit opt-in; bounded/expiring cache; clear deletion; no silent sensitive-data cache; offline security review |

---

## 5. Platform and operational tasks

| ID | Task | Current state | Classification | Notes |
| --- | --- | --- | --- | --- |
| **O1** | Public deployment / DNS / Cloudflare / TLS / hosting | Live APOS unchanged; local only | **Not authorized** | Requires separate explicit infrastructure approval; not part of D7 |
| **O2** | Root `LICENSE` creation | Absent | Requires owner approval (D1/D2) + legal review | Do not create |
| **O3** | Notices/SBOM publication | Absent | Requires owner approval (D3) + legal review | Do not create/publish |
| **O4** | Git initialization/remote | No `.git` | Requires owner approval (D6) + D1–D4 | Do not initialize |
| **O5** | Acquired repository modification | Independent clones at pinned commits | **Not authorized** | Do not modify/delete |
| **O6** | AI provider SDK/key/model/network | None | **Not authorized** until D5 | No mock output |
| **O7** | New AGPL/GPL or commercial dependency | None added | Requires legal review + owner approval | No purchase/license change |
| **O8** | Signed Document Passport / key management | Unsigned passport only | Requires owner approval + legal/security review | Do not claim authenticity |
| **O9** | True native PDF text editing | Overlay editor only | Preparation/research only; implementation **Not authorized** | Do not advertise as native editing |
| **O10** | Maintenance fixes to existing Available tools | Existing suites green | Permitted under existing authorization, with tests/regression | Not started in P2.0; do not expand scope |
| **O11** | Performance/load testing | Existing documented results only | Preparation only — permitted now | Non-destructive local checks; no production load |

---

## 6. Readiness summary

| Primary classification | Representative tasks |
| --- | --- |
| Preparation only — permitted now | Governance documents, P3 designs, feasibility notes, fixture/test plans, AI evaluation plan, performance-test design |
| Requires owner approval | D1–D7 decisions; P2.2–P2.6 AI runtime; P3.2–P3.9 implementation; license/notices/Git work |
| Requires legal review | D1/D2/D3/D8; new conversion engines; external AI provider terms |
| Requires technical dependency | LibreOffice, OCR data, XLSX/PPTX models, HTML packaging, service worker/cache, provider backend |
| Not authorized | Public deployment, AI runtime, Git initialization, root license/notices/SBOM, acquisition modification, native text editing |

The categories overlap because a task can require both owner approval and a technical dependency. The primary classification is the first gate that must be cleared. No count is presented because the roadmap contains overlapping gates, not a single mutually exclusive list.

---

## 7. Promotion rule

No planned or conditional tool may be promoted to **Available** by this matrix. Promotion requires:

1. Genuine implementation with real input/output processing.
2. Independent output validation.
3. Automated unit/API tests where applicable.
4. Browser E2E verification.
5. Security and privacy review.
6. Regression testing of existing tools.
7. Documentation with exact limitations.
8. Registry status change only after the evidence exists.

A feature that cannot meet these gates remains **Conditional** or **Planned** with the reason documented.

---

## 8. Recommended sequence after owner approval

1. **D1** ownership attestation.
2. **D2** root license/terms, **D3** notices/SBOM policy, **D4** acquisition handling.
3. **D6** Git initialization with corrected ignores and private remote.
4. **D7** authorization for **P3.2 PDF→Markdown** as the first bounded non-AI slice.
5. **P3.3 PDF→HTML**, then **P3.4** document editing, subject to separate acceptance.
6. **P3.5/P3.6** studio viewers before any editor claim.
7. **P3.7** research only until a whitelist is validated.
8. **P3.8** conversion fidelity and OCR-assisted paths.
9. **P3.9** offline/PWA only after privacy/cache design approval.
10. **D5** AI runtime only when a provider/consent/key/evaluation package is approved.

No step above is authorized by this document.
