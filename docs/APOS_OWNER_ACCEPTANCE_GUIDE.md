# APOS Owner Acceptance Guide

**Date:** 25 November 2026  
**Purpose:** Practical guide for the owner to execute manual acceptance of the current 55-tool local build  
**Build:** `apos-web:p3.2a-local` / `apos-api:p3.2a-local` at `http://127.0.0.1:8080`  
**Status:** **NOT STARTED — owner action required**  
**Rule:** No test is PASS until the owner observes the actual result and records evidence.

---

## 1. What the owner is accepting

The owner is accepting the **current local build**, not the long-term 200+ tool vision and not a public deployment.

| Scope | Count |
| --- | ---: |
| Studios | 15 |
| Registered tools | 55 |
| Available tools to test | **50** |
| Conditional tool to validate honestly | **1** (`office-to-pdf`) |
| Planned pages to validate as non-functional | **4** |
| Focused P3.2A cases | **30** |
| Cross-cutting cases | **10** |

Automated verification is already complete for the current build. Manual acceptance answers a different question: does the product behave acceptably for the owner in a real browser, including usability, fidelity, error handling, mobile layout and privacy expectations?

---

## 2. Documents to use

| Document | Use |
| --- | --- |
| `docs/APOS_OWNER_MANUAL_ACCEPTANCE_CHECKLIST.md` | 50 Available tools + Conditional + Planned + cross-cutting |
| `docs/APOS_P3_2A_OWNER_ACCEPTANCE_CHECKLIST.md` | 30 focused PDF-to-Markdown cases |
| `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md` | Record every real failure and retest |
| This guide | Order, setup, fixtures, evidence and triage |

Do not edit the checklists to make a result pass. Add notes in the actual/evidence columns.

---

## 3. Before starting

### 3.1 Confirm the build

```powershell
docker ps --filter "name=apos-" --format "{{.Names}}|{{.Status}}|{{.Ports}}"
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/healthz).Content
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/api/health).Content
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/api/health/ready).Content
```

Expected:

- `apos-web-1` and `apos-api-1` are healthy.
- `/healthz` returns `ok`.
- `/api/health` returns `status: ok`.
- `/api/health/ready` returns `status: ready` and `officeToPdf: conditional`.

If the containers are not running:

```powershell
docker compose -f deploy/compose/docker-compose.production.yml up -d
```

Do **not** rebuild, change images, publish ports, or modify the live APOS.

### 3.2 Browser and viewport matrix

Use current stable browsers:

- [ ] Microsoft Edge, desktop.
- [ ] Google Chrome, desktop.
- [ ] Firefox, desktop (where available).
- [ ] 390 × 844 mobile viewport (DevTools device mode).
- [ ] 1440 × 900 desktop viewport.
- [ ] Light theme.
- [ ] Dark theme.

Record the exact browser version and OS in the sign-off.

### 3.3 Test data

Use only non-sensitive fixtures under `.apos/fixtures/`. Do not use real client, medical, financial or personal documents.

Key fixtures:

| Fixture | Use |
| --- | --- |
| `sample-2page.pdf`, `sample-3page.pdf` | Merge/split/rotate/extract/counter |
| `p1_2-image-heavy.pdf` | Compression |
| `p1_3-form-all.pdf` | Fill/edit forms |
| `p1_3-no-form.pdf`, `p1_3-xfa.pdf` | Form error handling |
| `p1_4-text.pdf`, `p1_4-mixed.pdf`, `p1_4-rotated.pdf` | Secure redaction |
| `phase4-report.pdf` | Conversion, Markdown, text extraction |
| `phase4-table.pdf` | PDF to Excel / Markdown tables |
| `phase4-scanned.pdf` | Scanned-PDF behavior |
| `phase4-malformed.pdf` | Malformed rejection |
| `phase4-unicode.pdf` | Unicode |
| `phase5-rotated.pdf` | Crop |
| `phase6-damaged-xref.pdf` | Repair |
| `phase6-test.pfx` | Signing (test certificate) |
| `phase6-scan.pdf` | OCR |
| `phase7-sample.docx`, `.xlsx`, `.pptx` | Office renderers |
| `phase7-alpha.png`, `phase7-photo.jpg`, `sample.webp` | Images |
| `phase7-sample.csv`, `phase7-long.csv` | CSV |
| `phase8-summary.txt` | Extractive summary |
| `phase8-compare-a.pdf`, `phase8-compare-b.pdf` | Compare |
| `phase9-json-300.pdf` | 300-page P3.2A case |
| `p3_2-*.pdf` | P3.2A structure, links, injection, columns |

Limits not bundled:

- A **>50 MB** file for the P3.2A size-limit test.
- A **301+ page** PDF for the page-limit test.

Create them only from synthetic data. Example (PowerShell, no admin required):

```powershell
# 51 MiB placeholder for the size-limit rejection path.
$bytes = New-Object byte[] (51MB)
[IO.File]::WriteAllBytes("$PWD\.apos\fixtures\p3_2-oversize-51mb.pdf", $bytes)
```

A zero-filled `.pdf` is expected to be rejected by size before parsing. Do not use it for any other test.

For a 301-page PDF, use a synthetic generator or a disposable copy; do not use a real document.

### 3.4 Evidence setup

- [ ] Fresh private window or cleared cache.
- [ ] Downloads folder empty and visible.
- [ ] DevTools Console open for error checks.
- [ ] DevTools Network open for privacy checks.
- [ ] Screenshot tool ready.
- [ ] A scratch folder for downloaded outputs, e.g. `.apos/owner-acceptance/`.
- [ ] A text file for notes.

---

## 4. Recommended testing order

Do not test all 50 tools blindly in one session. Use this order so a critical failure is found early.

### Session 1 — Smoke and P3.2A (60–90 minutes)

1. Health checks.
2. Overview, studios, search, themes.
3. P3.2A focused checklist PM-01–PM-30.
4. Cross-cutting privacy PM-23 and source preservation PM-28.
5. Record any failure immediately.

Why first: P3.2A is the most independently verified tool; it validates the browser/PDF pipeline, and its focused checklist is the clearest acceptance gate.

### Session 2 — P1 core (90–120 minutes)

1. Page operations: PE-01–PE-05.
2. Compress: PE-03.
3. Forms: ED-04–ED-06.
4. Secure Redact: SE-04.
5. Document Passport: UT-03.
6. Source-preservation and download-integrity checks.

Why next: these are the strongest verified slices and cover common high-risk operations.

### Session 3 — Conversion, editor, organizer (120–180 minutes)

1. PDF conversion PC-01–PC-06 and PC-C1.
2. Editor/organizer ED-01–ED-03, OR-01–OR-06.
3. Security/repair SE-01–SE-03, RP-01–RP-03.
4. Download and reopen each output.

### Session 4 — Studio breadth (90–120 minutes)

1. Image IM-01–IM-03.
2. OCR OC-01.
3. Document DO-01–DO-03.
4. Spreadsheet SS-01–SS-02.
5. Presentation PR-01.
6. AI AI-01 + four Planned pages.
7. Automation AU-01–AU-02.
8. Utility UT-01, UT-02, UT-04.
9. Developer DV-01–DV-03.

### Session 5 — Cross-cutting (60–90 minutes)

1. X-01 upload validation.
2. X-02 privacy/network.
3. X-03 source preservation.
4. X-04 mobile responsiveness.
5. X-05 keyboard accessibility.
6. X-06 dark/light themes.
7. X-07 download integrity.
8. X-08 error handling and cancellation.
9. X-09 large-file behavior.
10. X-10 browser compatibility.

### Session 6 — Retest

Only after fixes are authorized and implemented. Retest the original case and the focused regression, then update the bug register.

---

## 5. How to execute a case

For every case:

1. Read the precondition.
2. Follow the exact steps.
3. Observe the actual result, not the expected result.
4. Mark **PASS**, **FAIL** or **BLOCKED**.
5. Record evidence.
6. If FAIL, file a bug immediately with the checklist ID.
7. Do not retry repeatedly hoping for a different result; record the reproducible sequence.

### Result definitions

| Result | Meaning |
| --- | --- |
| **PASS** | Actual behavior matches the expected result and evidence is recorded. |
| **FAIL** | Actual behavior differs, is incomplete, unsafe or misleading. |
| **BLOCKED** | The case cannot be executed because a prerequisite is missing (e.g. LibreOffice, test certificate, browser capability). Record why. |

### Evidence naming

```text
APOS-<testID>-<YYYYMMDD>-<browser>-<PASS|FAIL|BLOCKED>.png
APOS-<testID>-output-<YYYYMMDD>.<ext>
APOS-<testID>-notes-<YYYYMMDD>.txt
```

Examples:

```text
APOS-PM-01-20261126-edge-PASS.png
APOS-PC-01-20261126-edge-output.docx
APOS-SE-04-20261126-chrome-FAIL.png
```

### File integrity evidence

```powershell
Get-FileHash .apos\fixtures\phase4-report.pdf -Algorithm SHA256
Get-FileHash .apos\owner-acceptance\phase4-report.md -Algorithm SHA256
```

Record both hashes. The source hash must not change after an operation.

### Network evidence

For browser-local tools:

1. Open DevTools → Network.
2. Clear the log.
3. Run the operation.
4. Filter by “Third-party” or inspect request origins.
5. Confirm no document-bearing request leaves the APOS origin.

Record:

- Number of external origins (expected **0**).
- Whether any `/api/convert`, `/api/security`, `/api/pages`, `/api/forms`, `/api/redact` or `/api/passport` request carried a document for a browser-local tool (expected **no**).

Do not attach a full HAR file unless it has been reviewed for sensitive content. Screenshots of the request list are safer.

---

## 6. Expected warnings and limitations

These are **not** failures unless the observed behavior contradicts them.

| Area | Expected limitation |
| --- | --- |
| Office to PDF | Conditional; no LibreOffice; no conversion output |
| PDF text editing | Overlay-based, not native text replacement/reflow |
| PDF→Word/Excel/PowerPoint | Approximate layout; scanned PDFs need OCR |
| PDF→Markdown | No OCR; images are references; complex tables/columns may fall back; 50 MB/300 pages |
| Redaction | Image-only output; complete marking required; not reversible |
| Signing | Self-signed/private trust is reported honestly; no CA management |
| OCR | English only; 25 pages; no layout reconstruction |
| Spreadsheet/Presentation | Renderers to PDF, not editors |
| Passport | Integrity only; authenticity is not evaluated |
| AI | Extractive summary only; no generative provider; four AI tools Planned |
| Compare | Page-image differences, not semantic text diff |
| Public deployment | Not approved; local build only |

If a tool claims a capability beyond these limits, that is a potential bug or an overclaim.

---

## 7. Bug reporting

Use `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`.

Minimum bug record:

- Bug ID.
- Checklist/test ID.
- Tool and route.
- Build/image tag.
- Browser/OS/viewport/theme.
- Exact reproduction steps.
- Expected behavior.
- Actual behavior.
- Severity (Critical/High/Medium/Low).
- Evidence filenames.
- Whether the source file changed.
- Whether the issue reproduces in a fresh session.

### Stop conditions

Stop testing and report immediately if:

- A document is uploaded unexpectedly by a browser-local tool.
- Sensitive content appears in a log, preview, URL or external request.
- A tool claims success without a usable output.
- Redaction leaves selectable text or hidden content.
- The source file is modified.
- A server path, token or password is exposed.
- A crash or hang blocks the browser.

### Severity

| Severity | Meaning | Release action |
| --- | --- | --- |
| Critical | Data loss, sensitive-content exposure, unexpected upload, destructive output, security bypass | Stop; fix before any release |
| High | Core operation fails or produces invalid/dangerous output; no safe workaround | Fix before release candidate |
| Medium | Significant defect with a workaround | Fix or written owner acceptance |
| Low | Cosmetic/wording/minor layout | Backlog |

Actual fixes require separate owner authorization. Do not change application code or tool status during acceptance.

---

## 8. Retest procedure

1. Confirm the fix authorization and changed files.
2. Pull/rebuild only the approved local image.
3. Repeat the original reproduction steps.
4. Run the focused suite for the affected tool.
5. Run the relevant P1/Phase regression.
6. Record retest result and evidence.
7. Close the bug only after owner confirmation.
8. If the fix changes behavior, update the checklist expectation and documentation.

Do not mark a bug fixed because a test suite passes; the owner must confirm the original scenario.

---

## 9. Acceptance decision

At the end, the owner records:

| Field | Owner entry |
| --- | --- |
| Owner/authorized tester | |
| Date(s) | |
| Build/image tag | `p3.2a-local` |
| Browser(s)/OS | |
| Tests executed | |
| PASS count | |
| FAIL count | |
| BLOCKED count | |
| Critical/High open | |
| Medium accepted | |
| Low backlog | |
| Acceptance result | ☐ ACCEPT ☐ ACCEPT WITH LIMITATIONS ☐ REJECT |
| Signature/record reference | |

Recommended decision rules:

- **ACCEPT**: all Critical/High fixed; no unresolved privacy/source-integrity issue; Medium issues fixed or explicitly accepted in writing; P3.2A focused cases pass.
- **ACCEPT WITH LIMITATIONS**: only documented limitations and owner-accepted Medium/Low issues remain; no Critical/High.
- **REJECT**: any Critical/High open, core tool failure without workaround, or privacy/source-integrity breach.

Acceptance of the local build does **not** approve public deployment, licensing, Git, AI or legal clearance.

---

## 10. After acceptance

Only after owner acceptance:

1. Record the signed result in the checklists and bug register.
2. Decide whether to authorize fixes for accepted-with-limitations items.
3. Resolve D1–D8 and legal review for distribution.
4. Approve public infrastructure, monitoring, DNS/TLS and rollback.
5. Run a controlled public-launch rehearsal.
6. Do not replace or redirect the existing live APOS without explicit approval.

Until then, the correct status is **OWNER ACCEPTANCE PENDING — PUBLIC DEPLOYMENT NOT AUTHORIZED**.
