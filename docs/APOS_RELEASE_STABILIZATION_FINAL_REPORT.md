# APOS Release Stabilization — Final Report

**Date:** 25 November 2026  
**Mission:** APOS-OWNER-ACCEPTANCE-2026  
**Build:** Local Docker `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Existing live APOS:** `https://apos.nxtgensec.org` — HTTP 200, independent, untouched  
**Final classification:** **RELEASE-STABILIZED LOCALLY — OWNER ACCEPTANCE PENDING — PUBLIC DEPLOYMENT NOT AUTHORIZED**

---

## 1. Current registry and studio counts

| Item | Verified current state |
| --- | ---: |
| Studios | **15** |
| Registered tools | **55** |
| Available | **50** |
| Conditional | **1** — `office-to-pdf` |
| Planned | **4** — Translate Document, AI Assistant, Generative Summary, AI Document Agent |
| Owner-accepted tools | **0** |

Registry source: `apps/apos-web/src/lib/tools.ts`; parsed 25 November 2026.

---

## 2. Tools actually exercised

**50/50 Available tools were exercised by current automated suites with real fixtures.**

| Studio | Available exercised | Evidence suite |
| --- | ---: | --- |
| PDF Essentials | 5 | Phase 3; P1.1/P1.2 |
| PDF Conversion | 6 | Phase 4; P3.2A |
| PDF Editor | 6 | Phase 5; P1.3 |
| PDF Organizer & Layout | 6 | Phase 5; P1.1 |
| PDF Security & Signature | 4 | Phase 6; P1.4 |
| PDF Repair & Optimization | 3 | Phase 6 |
| Image Studio | 3 | Phase 7 |
| OCR & Scanning | 1 | Phase 6 |
| Document Studio | 3 | Phase 7 |
| Spreadsheet Studio | 2 | Phase 7 |
| Presentation Studio | 1 | Phase 7 |
| AI Studio | 1 | Phase 8 |
| Automation Studio | 2 | Phase 8 |
| Utility Studio | 4 | Phase 3/8; P1.5 |
| Developer Studio | 3 | Phase 8 |

Routes: **70/70** (15 studios + 55 tools). Planned AI pages were inspected as honest non-functional pages; `office-to-pdf` was validated as honestly Conditional.

---

## 3. Tool-by-tool results

| Classification | Count |
| --- | ---: |
| VERIFIED | **10** |
| VERIFIED WITH LIMITATIONS | **40** |
| FAILED | **0** |
| BLOCKED — Conditional | **1** |
| NOT TESTED — Planned | **4** |
| OWNER ACCEPTANCE PENDING | **50** |

The 10 VERIFIED tools are P1.1–P1.5 + P3.2A:

- Delete Pages, Duplicate Pages, Add Blank Pages.
- Compress PDF.
- Fill/Create/Edit PDF Forms.
- Secure Redact PDF.
- Document Passport.
- PDF to Markdown.

The 40 VERIFIED WITH LIMITATIONS include strong current E2E but narrower independent verification or documented fidelity/cancellation limits.

Full per-tool evidence: `docs/APOS_RELEASE_STABILIZATION_TOOL_AUDIT.md`.

---

## 4. P3.2A verification results

| Check | Current result |
| --- | ---: |
| Docker E2E | **33/33** |
| Independent read-only audit | **36/36 VERIFIED** |
| Report recall | 1.0 |
| Report table cells | 28/28 |
| Table fixture cells | 37/37 |
| Lists recall | 1.0 |
| Unicode recall | 1.0 |
| 3 / 20 / 300 pages | 348 / 406 / 1,268 ms |
| 50 MB boundary | 51 MB rejected |
| 300-page boundary | 300 pages accepted; 301 rejected |
| Cancellation | PASS |
| Encrypted/malformed/scanned | Rejected clearly |
| Network | 0 external; no API upload |
| Source preservation | 18/18 audited files unchanged |
| Mobile | 390×844, 0 overflow |
| Keyboard | Focus reached control |
| None-marker mode | No comments/visible markers |
| Console errors | 0 |

**P3.2A remains stable. No regression found.**

---

## 5. Defects discovered

| ID | Severity | Defect | Status |
| --- | --- | --- | --- |
| STAB-01 | Medium (test harness) | Phase 10 expected “40 tools” instead of current 50 | **Fixed** |
| STAB-02 | Medium (test harness) | Phase 4 security hardcoded `127.0.0.1:5173` | **Fixed** |
| STAB-03 | Low (test harness) | Phase 9 probes hardcoded ports; stale dev-header message | **Fixed** |
| STAB-04 | Low (application copy) | Overview says "4 tool remains Planned" | **Open - owner approval required** |
| STAB-05 | Low (environment) | Local ports 8000/8001 occupied by unrelated services | Documented; no fix |
| **BUG-001** | **High (owner-reported)** | PDF to Word duplicated clipped strip-form text; 27-page DOCX | **Fixed; owner retest pending** |
| **BUG-002** | **Medium (owner-reported)** | PDF to Word link labels were black/non-clickable | **Fixed; owner retest pending** |

No other Available tool failed its functional suite. BUG-001 and BUG-002 are the only owner-reported defects so far.

---

## 6. Defects fixed

### BUG-001 — PDF to Word duplicated clipped text layers (owner-reported)

**Reported:** The owner converted a resume PDF and received a 27-page DOCX with the name, email, phone and body text repeated hundreds of times.

**Root cause:** The PDF page is composed of 36 clipped horizontal Form XObjects, each drawing the same full-page text layer. PDF extractors see all 36 copies; the converter wrote them as real text. The normal paragraph grouping also merged lines into very large paragraphs.

**Fix:**
- Detect the strip-form pattern.
- Decode the shared base form’s text once using a bounded ToUnicode/CMap reader.
- Reconstruct line/paragraph structure from that base layer.
- Fall back only for this pattern; normal PDFs keep the existing path.
- Add resource caps for CMap size/entries, form count and records.
- Add regression test `test_pdf_to_word_reconstructs_clipped_strip_forms_once`.

**Retest:**
- API **77/77**.
- Phase 4 conversion **175/175**.
- Actual UI conversion: **1 section, 51 paragraphs, 575 words, 1 image, 2 Word-rendered pages**, each name/email/phone token once.
- Phase 4 security **13/13**; production smoke **27/27**.

**Changed files:**
- `apps/apos-api/app/conversion/pdf_common.py`
- `apps/apos-api/tests/test_converters.py`

The owner must still verify the corrected DOCX visually/editorially.

### BUG-002 - PDF to Word link colors/hyperlinks (owner-reported)

**Reported:** Link labels were black instead of the original blue, and not clickable.

**Root cause:** PDF `/Link` annotations and blue text spans were not carried into DOCX runs.

**Fix:**
- Extract link annotations and URI actions.
- Match annotation rectangles to blue labels.
- Add blue `#1F3A93` runs and hyperlinks for unambiguous external targets.
- Add synthetic link regression test.

**Retest:**
- API **77/77**.
- Owner DOCX: 6 hyperlinks; blue link labels.
- Phase 4 security **13/13**; production **27/27**.

**Changed files:**
- `apps/apos-api/app/conversion/pdf_common.py`
- `apps/apos-api/app/conversion/pdf_to_word.py`
- `apps/apos-api/tests/test_converters.py`

### STAB-01 - Phase 10 count

- **Root cause:** hardcoded stale `40 tools available`.
- **Fix:** count `status: "available"` from `tools.ts` dynamically.
- **Retest:** official Phase 10 **27/27**.
- **Changed file:** `scripts/verification/phase10-production-check.mjs`.

### STAB-02 — Phase 4 target

- **Root cause:** hardcoded `:5173`.
- **Fix:** `APOS_BASE_URL` environment override.
- **Retest:** official Phase 4 security **13/13** on `:8080`.
- **Changed file:** `scripts/verification/phase4-security-check.mjs`.

### STAB-03 — Phase 9 probe target/detail

- **Root cause:** hardcoded API/web ports; stale “Vite dev server” message.
- **Fix:** `APOS_API_URL`/`APOS_BASE_URL`; neutral header detail.
- **Retest:** **17/17**, 0 gaps.
- **Changed file:** `scripts/verification/phase9-security-probes.mjs`.

STAB-01–03 are test-only. BUG-001/BUG-002 are targeted application fixes in PDF-to-Word. No assertion was weakened, and no unrelated tool behavior was changed.

---

## 7. Defects requiring approval

### STAB-04 — Overview grammar

Current rendered copy:

> “4 tool remains Planned because no approved translation provider exists.”

Expected:

> “4 tools remain Planned…”

Proposed minimal fix in `apps/apos-web/src/pages/Overview.tsx`: pluralize Conditional/Planned counts and add a copy regression. This is an **application source change** and requires owner authorization. Not fixed.

### STAB-05 — Local port conflicts

Ports 8000 and 8001 are occupied by unrelated local services. The Docker API is correctly internal-only. Verification used an isolated API on 8010. No process was killed. This is an environment note, not an APOS product defect.

---

## 8. Security findings

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| SEC-R1 | High residual (launch-gating) | Anonymous public processing without edge WAF/DDoS/abuse monitoring | Open; public deployment blocked |
| SEC-R2 | Medium | Temp volume not encrypted; no forensic erasure | Open; risk decision |
| SEC-R3 | Medium | CSP uses `wasm-unsafe-eval` and inline styles | Accepted trade-off; review before launch |
| SEC-R4 | Medium | No continuous SCA/SBOM monitoring | Open |
| SEC-R5 | Medium | No external uptime/alerting | Open |
| SEC-R6 | Low | Local port conflicts | Environment |
| SEC-R7 | Low | Overview grammar | Owner approval needed |
| SEC-R8 | Low | Test keys/tunnel-token hygiene | Operational control |

Current security evidence:

- **17/17** API security probes.
- Phase 3/4/5 security **3/3, 13/13, 24/24**.
- Network **51/51 routes + 8/8 operations, 0 external**.
- Production **27/27**.
- Temp output dirs **0/0**.
- No active Critical/High local code vulnerability identified.

Full report: `docs/APOS_RELEASE_STABILIZATION_SECURITY_REPORT.md`.

---

## 9. Current regression results

| Suite | Current |
| --- | ---: |
| Typecheck | PASS |
| Build | PASS — 15.64 s |
| Unit | **148/148** |
| API | **77/77** |
| P1.1–P1.5 | 23/24/64/57/18 |
| Phase 3–8 | 138/175/152/121/139/123 |
| P3.2A | 33/33 + 36/36 |
| Routes | 70/70 |
| Layout/theme/contrast/keyboard | 828/207/138/2 |
| Network | 51/51 + 8/8; 0 external |
| Phase 10 | 27/27 |
| npm / Python audits | 0 known / no known |

No product regression found.

---

## 10. Docker and local environment status

| Item | State |
| --- | --- |
| `apos-web-1` | Healthy |
| `apos-api-1` | Healthy |
| Web URL | `http://127.0.0.1:8080` |
| API exposure | Internal Docker network only |
| `/healthz` | `ok` |
| Readiness | `ready` |
| Office to PDF | `conditional` |
| Web image | `apos-web:p3.2a-local` |
| API image | `apos-api:p3.2a-local` |
| Temp root | No leftover job directories |
| Live APOS | HTTP 200, unchanged |
| Authoritative backup | PASS — 79 artifacts / 184 checks |

Owner instructions: `docs/APOS_OWNER_TESTING_ENVIRONMENT_REPORT.md`.

---

## 11. Owner manual acceptance status

| Item | State |
| --- | --- |
| 50-tool checklist | **NOT STARTED** |
| P3.2A 30-case checklist | **NOT STARTED** |
| Cross-cutting cases | **NOT STARTED** |
| Owner PASS / FAIL / BLOCKED | **0 / 0 / 0** |
| Owner bugs reported | **2 — BUG-001 and BUG-002 fixed; retest pending** |
| Acceptance decision | **PENDING** |

Automated verification is **not** owner acceptance. See `docs/APOS_OWNER_ACCEPTANCE_PROGRESS_REGISTER.md`.

---

## 12. D1–D8 status

| ID | Decision | Status |
| --- | --- | --- |
| D1 | Ownership/provenance | **PENDING OWNER DECISION** |
| D2 | Root license/terms | **PENDING OWNER DECISION** |
| D3 | Notices/SBOM | **PENDING OWNER DECISION** |
| D4 | Acquired repository handling | **PENDING OWNER DECISION** |
| D5 | AI provider/privacy | **PENDING OWNER DECISION** |
| D6 | Git/private remote | **PENDING OWNER DECISION** |
| D7 | Future development authorization | **PENDING OWNER DECISION** |
| D8 | Qualified legal review | **PENDING OWNER DECISION** |

No approval was fabricated.

---

## 13. Public launch blockers

1. Owner manual acceptance.
2. D1–D8 + qualified legal review.
3. Root license/terms/privacy notice.
4. Notices/SBOM/release engineering.
5. Edge WAF/DDoS/abuse controls.
6. External monitoring/alerting/on-call.
7. Temp-volume encryption/risk acceptance.
8. Target-host backup/restore/rollback rehearsal.
9. Public load/security testing.
10. DNS/TLS/Cloudflare/hosting approval.
11. Release tag/image digest/SBOM.

**Public launch remains NO-GO.**

---

## 14. Exact next owner actions

1. Read `docs/APOS_OWNER_TESTING_ENVIRONMENT_REPORT.md`.
2. Retest BUG-001 and BUG-002: reconvert the local PDF at `/tools/pdf-to-word` and confirm editable text/images and blue/clickable links.
3. Execute `docs/APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md` (30 cases).
4. Execute `docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md` (50 tools + cross-cutting).
5. Record results/evidence in `docs/APOS_OWNER_ACCEPTANCE_PROGRESS_REGISTER.md`.
6. File failures in `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`.
7. Decide whether to authorize STAB-04 copy fix.
8. Resolve D1-D4, D6, D8; D5 only if AI is in scope.
9. Authorize specific P3/AI scopes only when ready.
10. Approve public infrastructure/monitoring/legal readiness before any deployment.

---

## 15. Preservation

| Check | Result |
| --- | --- |
| Application source changed | **Yes — targeted PDF-to-Word backend fix only** (`apps/apos-api/app/conversion/pdf_common.py`) |
| Tool availability changed | **No** |
| Dependencies added | **No** |
| AI runtime/provider/key/model | **No** |
| P3.3–P3.9/P3.2B implemented | **No** |
| Acquired repositories modified | **No** |
| Root Git/license/notices/SBOM | **No** |
| Live APOS modified | **No** |
| DNS/Cloudflare/TLS/hosting changed | **No** |
| Public deployment performed | **No** |

Changed files:

- `apps/apos-api/app/conversion/pdf_common.py` — BUG-001 strip-form fallback; BUG-002 link extraction
- `apps/apos-api/app/conversion/pdf_to_word.py` — BUG-002 link runs/hyperlinks; layout/image ordering
- `apps/apos-api/tests/test_converters.py` — BUG-001/BUG-002 regressions
- `scripts/verification/phase10-production-check.mjs` — test-only harness fix
- `scripts/verification/phase4-security-check.mjs` — test-only harness fix
- `scripts/verification/phase9-security-probes.mjs` — test-only harness fix

Preflight backup: `backups/2026-11-25_release-stabilization-preflight/`.

---

## 16. Conclusion

**Release stabilization: COMPLETE FOR AUTHORIZED SCOPE.**  
**Current regression: PASS.**  
**P3.2A: STABLE.**  
**BUG-001 and BUG-002: fixed; owner retest pending. No open product functional failure.**  
**Owner acceptance: NOT STARTED.**  
**Public launch: NOT AUTHORIZED.**

The build is ready for the owner to execute manual acceptance. It is not owner-accepted and not publicly launch-ready.
