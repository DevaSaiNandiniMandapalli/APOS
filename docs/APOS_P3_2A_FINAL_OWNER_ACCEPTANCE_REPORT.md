# APOS P3.2A — Final Owner Acceptance Report

**Date:** 25 November 2026  
**Audit type:** Independent, read-only owner acceptance audit  
**Scope:** P3.2A browser-local PDF to Markdown only  
**Audited application:** `http://127.0.0.1:8080` (Docker `p3.2a-local`)  
**Audit result:** **36/36 independent checks VERIFIED; 0 partial; 0 failed**  
**Additional checks:** page-marker “none” mode PASS; 300-page conversion PASS  
**Final recommendation:** **ACCEPT P3.2A as COMPLETE AND VERIFIED within the approved scope**, with the audit limitations recorded below.

---

## 1. Executive summary

The delivered `/tools/pdf-to-markdown` tool is a genuine browser-local PDF to Markdown converter. It:

- Loads the PDF with the existing PDF.js worker.
- Extracts text items, link annotations and image references.
- Reconstructs lines, paragraphs, H1–H3 headings, lists, clear two-column layouts and conservative simple tables.
- Escapes Markdown/HTML, allows only safe URL schemes and previews through the existing safe `MarkdownPreview`.
- Produces a UTF-8 `.md` download with page markers and source-page mapping.
- Rejects encrypted, malformed, scanned, invalid-signature, oversized and over-page-limit files.
- Keeps all document processing in the browser with zero external origins and zero API calls observed during conversion.

The independent audit ran 36 checks against the production Docker UI. All 36 passed. A separate “no page markers” check and a 300-page conversion check also passed.

No source file or previous report was modified during the audit. Eighteen audited source/report files had identical SHA-256 hashes before and after the audit.

---

## 2. Scope compliance

| Approved P3.2A scope | Audit result | Evidence |
| --- | --- | --- |
| Browser-local PDF processing | **Verified** | No external origins; no `/api/` requests during conversion |
| PDF signature/size/page validation | **Verified** | 51 MB rejected; 301 pages rejected; invalid signature rejected |
| PDF.js text extraction | **Verified** | Real fixtures converted; independent pdfplumber/pypdf comparison |
| Paragraph reconstruction | **Verified** | Report fixture output and preview |
| Conservative H1–H3 detection | **Verified** | `# APOS Quarterly Report`, `## Summary`, `### Embedded image` |
| Ordered/unordered lists | **Verified** | Lists fixture with nesting and preserved numbering |
| Conservative simple tables | **Verified** | Two-page table fixture; 37/37 independent cells |
| Safe external links | **Verified** | HTTPS/mailto preserved; `javascript:`/`data:` absent |
| Image references | **Verified** | 800 × 600 page image reference; no binary export |
| Page markers/source mapping | **Verified** | Comments and visible modes; page map; separate “none” check |
| Safe Markdown preview | **Verified** | No script/iframe/object/embed; no unsafe links; no external images |
| `.md` download | **Verified** | Real download, 1,256-byte report, valid UTF-8 |
| Per-page progress | **Verified** | Genuine progress during report/300-page runs |
| Cancellation | **Verified** | PDF to Markdown was cancelled; no result |
| Quality warnings | **Verified** | Table heuristic, layout, hidden-text, empty-page, header/footer, rotated and column warnings |

### Excluded features — not present

- OCR.
- AI/generative processing or external providers.
- Backend/local-service PDF-to-Markdown conversion.
- Binary image export or ZIP packaging.
- P3.2B enhanced layout.
- Batch conversion, PWA/offline, public deployment or infrastructure changes.

No excluded control or endpoint was found.

---

## 3. Architecture verification

### 3.1 Code inspection

| Component | Finding |
| --- | --- |
| Route registration | `pdf-to-markdown` is in `conversionToolIds`, `ConversionWorkspace`, and `tools.ts` |
| Registry status | `status: "available"`, `testStatus: "verified"` |
| Processing mode | `browser` |
| PDF loading | Existing `getDocument` / bundled PDF.js worker |
| Document upload | None; no API request during conversion |
| Text model | `pdf-text-model.ts` extracts text items, annotations and image operator references |
| Structure model | `pdf-structure.ts` builds lines, tables, columns, headings, lists and page maps |
| Renderer | `pdf-markdown.ts` escapes text, tables and URLs; validates output |
| UI | `PdfToMarkdownTool.tsx` uses existing APOS shell, dropzone, progress, warnings, summary and preview |
| Limits | 50 MB / 300 pages / 200k items / 8M chars / 5 MB output / 5k table rows / 50k cells / 150 images |
| Dependencies | No new dependency added |

### 3.2 Browser-local boundary

During the audited conversions:

- **External origins:** 0.
- **API requests:** none.
- No `/api/convert`, `/api/redact`, `/api/passport`, `/api/security` or `/api/pages` request occurred.
- No document bytes were uploaded.
- No external image request occurred in the preview.

Status: **Verified.**

---

## 4. Functional testing

### 4.1 Representative documents

| Test | Result | Evidence |
| --- | --- | --- |
| Multi-page report | **VERIFIED** | 3 pages, H1/H2/H3, table, image reference, page markers, page map |
| Multi-column report page | **VERIFIED** | Left-column content precedes right-column content |
| Table-heavy PDF | **VERIFIED** | Region/Units/Revenue table and second-page Product table |
| Unicode PDF | **VERIFIED** | Café, Ελληνικά, Кириллица, €25.00; fatal UTF-8 decode passed |
| Lists | **VERIFIED** | Bullets, ordered numbering, nested items |
| Links | **VERIFIED** | HTTPS and mailto links; unsafe schemes absent |
| Injection/escaping | **VERIFIED** | `&lt;script&gt;` output; no script element or unsafe preview link |
| Rotated page | **VERIFIED** | Normalized text plus warning |
| Ambiguous columns | **VERIFIED** | Three-column-like layout warning; no false table |
| Empty page | **VERIFIED** | Explicit “No extractable text on this page” placeholder |
| Header/footer | **VERIFIED** | Content preserved; flag warning shown |
| Page range | **VERIFIED** | Range `1` produced only page 1 |
| Page markers | **VERIFIED** | Comments and visible modes; “none” mode separately verified |
| Cancellation | **VERIFIED** | Cancelled state reported; no result produced |
| 300-page success | **VERIFIED** | 707 ms; 300 page markers; valid UTF-8 |
| 301-page rejection | **VERIFIED** | Page-limit message |
| 51 MB rejection | **VERIFIED** | 50.0 MB limit message |
| Scanned PDF | **VERIFIED** | No-selectable-text/OCR guidance |
| Encrypted PDF | **VERIFIED** | Password-protected error |
| Malformed PDF | **VERIFIED** | Invalid-PDF error |
| Invalid signature | **VERIFIED** | “Does not contain a PDF” rejection |

### 4.2 Downloaded output

- The report download was a real `.md` file (`phase4-report.md`).
- Buffer decoded with `TextDecoder("utf-8", { fatal: true })` successfully.
- No U+FFFD replacement character.
- Expected headings, table and image reference were present.
- Source SHA-256 was unchanged before/after conversion.

Status: **Verified.**

---

## 5. Security and privacy assessment

| Area | Audit result |
| --- | --- |
| External network during conversion | **0 origins** |
| API calls during conversion | **None** |
| Document upload | **None** |
| Raw HTML/script preview | **No script/iframe/object/embed** |
| Unsafe URL links | **None rendered or generated** |
| Encrypted/malformed/scanned handling | **Safe rejection** |
| 50 MB/300 page limits | **Enforced** |
| Source mutation | **None** |
| Persistent document storage | **None observed** |
| Console document leakage | **No application errors; no content leakage observed** |
| PDF JS/actions | APOS does not call `getJSActions`; no action execution found |
| Attachments | Not enumerated or extracted |
| Object URL lifecycle | Revoked on reset/unmount in source review |
| New dependencies | **None** |
| AGPL/GPL dependency | **None introduced** |

### Security warnings reviewed

The tool visibly warns that:

- Text extraction can include hidden or occluded content.
- A black rectangle/visual overlay is not secure redaction.
- Users must use Secure Redact PDF when content must be permanently removed.

These warnings are present in the UI and in conversion warnings.

Status: **Verified within the declared browser-local scope.**

---

## 6. Regression assessment

### 6.1 Automated baseline

| Suite | Result |
| --- | ---: |
| TypeScript typecheck | **PASS** |
| Unit tests | **148/148** |
| API tests | **75/75** |
| Registry counts | **55 tools / 50 Available / 1 Conditional / 4 Planned** |

### 6.2 Representative unrelated browser tools

| Tool | Result | Evidence |
| --- | --- | --- |
| Page Counter | **VERIFIED** | Reported 3 pages for `sample-3page.pdf` |
| Document Passport | **VERIFIED** | Generated SHA-256 passport locally |
| Merge PDF | **VERIFIED** | Merged output reopened with 5 pages (2+3 fixtures) |

### 6.3 Audit limitation

The exhaustive Phase 3–8 browser regression suites were **not rerun during this read-only audit** because those scripts overwrite previous verification reports. The audit instead ran the full unit/API suites and three representative real browser operations across existing tools. No shared source files were changed.

Status: **Verified for representative unrelated tools; full browser regression not independently rerun in this audit.**

---

## 7. Known limitations reviewed

The following limitations are documented and consistent with the audit:

- No OCR.
- No binary image export or ZIP.
- No internal link destinations.
- No forms, comments, attachments or embedded files.
- No math/LaTeX or reliable code-block detection.
- Complex columns/sidebars and merged/multi-page tables may fall back or reorder.
- Image references are page-level, not exact visual placement.
- Rotated pages may still differ in order.
- Hidden/occluded text can be extracted; visual overlays are not secure redaction.
- 50 MB / 300 page maximum.
- Markdown is not a layout format.

Reference: `docs/APOS_P3_2A_LIMITATIONS.md`.

---

## 8. Outstanding risks

1. **PDF.js parser risk.** A malicious PDF could exploit the browser/PDF.js; browser sandboxing and updates remain the control.
2. **Heuristic structure errors.** Headings, columns, lists and tables can be misclassified; warnings and preview mitigate but do not eliminate this.
3. **Hidden text.** Extracted text may not match only visible content.
4. **Third-party Markdown rendering.** A downloaded file opened in a permissive renderer may behave differently from APOS preview.
5. **Limit-only coverage for extreme internals.** 50 MB/300 pages and 301-page/51 MB rejections were tested; 200k text-item, 8M-character and table-cell caps were verified by source inspection rather than stress fixtures.
6. **Audit limitation.** The full Phase 3–8 browser regression was not rerun read-only; representative unrelated tools and full unit/API suites passed.

No critical or high-severity product defect was found.

---

## 9. Evidence and commands

### Primary audit evidence

```text
.apos/p3_2a-audit.mjs
.apos/p3_2a-audit-evidence.json
.apos/output/p3_2a-audit/
```

The audit script is a local audit artifact under `.apos` and is not application source. It created no changes to source or previous reports.

### Commands run

```powershell
node .apos\p3_2a-audit.mjs

npm run typecheck
npm run test:unit
.\apps\apos-api\.venv\Scripts\python.exe -m pytest apps\apos-api\tests -q

# 300-page one-off acceptance check
# (uploaded phase9-json-300.pdf, downloaded .md, verified 300 markers)

# Page-marker "none" one-off check
# (uploaded phase4-report.pdf, selected None, downloaded .md; 0 markers)

Invoke-WebRequest http://127.0.0.1:8080/healthz
Invoke-WebRequest http://127.0.0.1:8080/api/health
node scripts/verification/verify-existing-live-backup.mjs
```

### Preservation results

| Check | Result |
| --- | --- |
| 18 audited source/report files unchanged | **PASS** |
| Docker `apos-web-1` / `apos-api-1` | Healthy |
| Route `/tools/pdf-to-markdown` | HTTP 200 |
| Live APOS | HTTP 200; normalized homepage match |
| `llms.txt` | 200; hash `efc6082b…168e2e5` |
| Authoritative backup | PASS — 79 artifacts / 184 checks |
| Root Git / LICENSE / notices / SBOM | Absent |
| Acquired repositories | Unmodified (OffPDF line-ending-only status retained) |
| External AI/provider | None |
| Public deployment / DNS / Cloudflare / TLS / hosting change | None |

---

## 10. Final owner acceptance recommendation

**Recommendation: ACCEPT P3.2A as COMPLETE AND VERIFIED within the approved browser-local scope.**

Basis:

- 36/36 independent acceptance checks verified.
- 300-page and 51 MB boundaries tested.
- Markdown output independently compared with pdfplumber/pypdf.
- Browser-local boundary and zero external/API requests verified.
- Unsafe HTML/URL injection tested.
- Representative unrelated tools and full unit/API suites passed.
- Live APOS and authoritative backup verified unchanged.

Recorded audit limitations:

- Full Phase 3–8 browser regression was not rerun in this read-only audit.
- Extreme text-item/character/table-cell caps were code-reviewed, not stress-tested.
- Heuristic structure limitations remain as documented.

No implementation, source, previous report, infrastructure or deployment change was made by this audit.
