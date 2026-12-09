# APOS P3.3–P3.9 Implementation Design Package

**Date:** 25 November 2026  
**Status:** **P3.3 IMPLEMENTED AND BROWSER-VERIFIED; P3.4–P3.9 DESIGN COMPLETE — NOT YET IMPLEMENTED**  
**Scope:** PDF to HTML, header/footer/background/metadata editing, spreadsheet viewer/editor, presentation viewer/editor, annotation/object editing, conversion fidelity, offline/PWA  
**Authorization:** P3.3 is implemented under the 27 November 2026 P3.3–P3.9 development authorization. P3.4–P3.9 still require implementation slices and acceptance.

---

## 1. Common principles

All P3.3–P3.9 work must follow the existing APOS architecture and restrictions:

1. **Local-first.** Browser processing is preferred. A local-service path requires explicit disclosure, signature validation, temporary workspaces and no permanent storage.
2. **No new database.** No PostgreSQL/MySQL/MongoDB/SQLite/Redis or persistent job store.
3. **No new dependency without approval.** Reuse PDF.js 6.5.438, pdf-lib 1.17.1, fflate 0.8.3, markdown-it, pdfmake and existing React components where possible.
4. **No fake output.** If a format cannot be preserved, report the limitation and preserve the source; do not present screenshots as editable content.
5. **No silent upload.** Browser-local tools must not send document bytes to the API or any external origin.
6. **Bounded inputs.** Size, page/slide/sheet/cell/object counts, time and output size must be capped.
7. **Safe output.** Escape text, sanitize URLs, never execute document scripts/actions, and validate generated files.
8. **Preserve source.** Never modify the original file.
9. **Accessible UI.** Keyboard, focus, labels, progress and mobile layout are acceptance criteria.
10. **Separate authorization.** Each milestone gets its own implementation plan, security review, tests and owner acceptance.

---

## 2. P3.3 — PDF to HTML

### 2.1 Objective

Convert selectable-text PDFs into safe, semantic, standalone HTML with page/section mapping, headings, paragraphs, lists, tables, links and image references. Approximate layout is disclosed; exact PDF layout is not promised.

### 2.2 Scope

**In scope (P3.3A):**

- Browser-local conversion using the existing PDF.js text model and P3.2A structure heuristics.
- Semantic HTML5: headings, paragraphs, lists, tables, blockquotes, pre/code where confidently detected.
- `<section data-page="N" id="page-N">` page containers.
- CSS for readable screen and print output.
- Sanitized external links (`http`, `https`, `mailto`).
- Page-level image references (consistent with P3.2A).
- Page range selection, progress, cancellation, warnings and preview.
- Single `.html` download when no images/large assets; `.zip` containing HTML/CSS/assets when needed.
- Limits: 50 MB, 300 pages, 200k text items, 8M characters, 5 MB output, 5k table rows, 50k cells.

**Out of scope:**

- Exact visual reproduction of PDF layout.
- OCR/scanned PDFs.
- Binary image extraction/embedding (P3.3B separate).
- Forms, comments, attachments, internal anchors.
- Scripts, iframes, embedded objects or external resources.

### 2.3 Technical design

```text
PDF file
  → existing PDF.js loader/worker
  → pdf-text-model (text items, links, image refs)
  → pdf-structure (lines, paragraphs, headings, lists, tables, columns, page map)
  → html-renderer (escape + semantic mapping + CSS)
  → output validator (well-formedness, unsafe URL/script scan, size)
  → preview + download (.html or .zip)
```

Reuse the P3.2A modules rather than creating a second parser:

- `pdf-text-model.ts`
- `pdf-structure.ts`
- `pdf-markdown.ts` escape/safe-link helpers where applicable
- `MarkdownPreview` only for Markdown; HTML preview uses a sandboxed `iframe` with `sandbox=""` and `srcdoc`, or a restricted DOM renderer.

HTML mapping:

| Structure | HTML |
| --- | --- |
| Heading levels | `<h1>`–`<h3>` (relative-size mapping) |
| Paragraph | `<p>` |
| List | `<ul>/<ol>/<li>` with nesting |
| Table | `<table><thead><tbody><tr><th>/<td>` |
| Page | `<section class="page" data-page="N" id="page-N">` |
| Image reference | `<figure class="image-ref" data-page="N"><figcaption>…</figcaption></figure>` |
| Link | `<a href="…" rel="noopener noreferrer">` |

CSS strategy:

- Embedded `<style>` in single-file output; `styles.css` in ZIP output.
- System font stack only; no external fonts.
- Responsive max-width, readable line length, print `@page` rules.
- High contrast; no color-only semantics.
- No external CSS/JS/images.

Output strategy:

- If no images or total assets ≤2 MB: single `.html` with inline CSS.
- If image assets are added later: ZIP with `document.html`, `styles.css`, `images/`.
- P3.3A uses image references only (no binary images), so single `.html` is the default.

### 2.4 Security and privacy

| Risk | Control |
| --- | --- |
| XSS via PDF text | Escape all text; no raw HTML insertion |
| Unsafe links | Allow only `http`, `https`, `mailto`; add `rel`; reject `javascript:`, `data:`, `file:` |
| Script/iframe injection | No script/iframe/object/embed generated; preview sandbox |
| External resource fetch | No external CSS/JS/images; CSP meta; network audit |
| Path traversal in ZIP | Fixed internal names; no user-controlled paths |
| Huge output | Character/item/output caps; abort |
| Hidden/occluded text | Warn that extracted text may include hidden content |
| Sensitive document in preview | Browser-local only; no upload |

### 2.5 Test and acceptance plan

Fixtures:

- `phase4-report.pdf` (headings/table/image/two-column).
- `p3_2-lists.pdf`.
- `phase4-table.pdf`.
- `phase4-unicode.pdf`.
- `p3_2-links.pdf` (safe/unsafe links).
- `p3_2-injection.pdf` (HTML/script injection).
- `p3_2-columns-complex.pdf`.
- `p1_4-rotated.pdf`.
- `phase4-scanned.pdf`, `sample-protected.pdf`, `phase4-malformed.pdf`.
- 300-page and over-limit fixtures.

Acceptance:

1. Route loads as Available.
2. Real HTML output; valid document structure; UTF-8.
3. Page sections and page markers match selected range.
4. Headings/lists/tables/links preserved where confidently detected.
5. All text escaped; no script/iframe/object/embed; unsafe links absent.
6. Preview sandboxed; no execution.
7. Scanned/encrypted/malformed/oversized rejected clearly.
8. Source unchanged.
9. No external request during conversion/preview.
10. Mobile/keyboard checks pass.
11. Owner acceptance recorded.

### 2.6 Dependencies, licensing, complexity

- **Dependencies:** existing PDF.js, fflate, React; no new dependency.
- **Licensing:** no new license obligation.
- **Complexity:** Medium.
- **Estimate:** 2–3 engineering weeks including tests, preview and security review (not a delivery date).
- **Risks:** structure inference errors; HTML sanitization; image references may disappoint users expecting embedded images.

### 2.7 Authorization

**Requires explicit P3 owner authorization.** Not authorized by P3.2A.

---

## 3. P3.4 — Header, Footer, Background and Metadata Editing

### 3.1 Objective

Add non-destructive, browser-local page furniture and metadata editing to existing PDFs, with preview and strict content preservation.

### 3.2 Scope

**In scope:**

- Header/footer text with tokens: `{page}`, `{pages}`, `{date}`, `{title}`, `{filename}`.
- Position (left/center/right, top/bottom margin), font size/family/color, first-page/odd-even options, page ranges.
- Text or local image logo (PNG/JPEG) with bounded dimensions.
- Background color and optional local image with opacity, page ranges.
- Metadata editing: Title, Author, Subject, Keywords, Creator, Producer; creation/modification dates where supported.
- Preview via PDF.js overlay; apply to a derived output.
- Output validation by reopening with pdf-lib/PDF.js.

**Out of scope:**

- Native text/object editing.
- Secure redaction.
- Digital signature preservation claim (any byte change invalidates signatures).
- XMP schema authoring beyond fields supported by pdf-lib.
- External image URLs.

### 3.3 Technical design

```text
PDF + options
  → validation (signature, size, pages, encryption)
  → pdf-lib load
  → for each selected page:
       draw background (color/image)
       draw header/footer text/image at computed margins
  → metadata update (setTitle/setAuthor/...)
  → save + reopen validation
  → preview/download
```

Details:

- Compute margins from page MediaBox/CropBox and rotation; normalize coordinates.
- Embed a standard font or a bounded local font; do not fetch fonts.
- Image decode via `createImageBitmap`; reject oversized dimensions/bytes.
- Page ranges use the existing 1-based parser; validate bounds.
- Do not flatten forms/annotations.
- Do not claim metadata changes in encrypted PDFs; reject or require unlock.
- Warn that signatures are invalidated and XMP/embedded metadata may be partially preserved.
- Metadata editing must not alter page content; verify page count/text/image checks before/after.

### 3.4 Security and privacy

- All processing browser-local; no upload.
- Local image only; no URL fetch.
- Escape text; no HTML.
- Bound image dimensions/pixels, text length, page count, output size.
- Reject encrypted/malformed PDFs.
- Metadata may contain sensitive data: show a privacy warning and a “remove metadata” option separate from editing.
- Do not log document metadata.

### 3.5 Test and acceptance plan

Fixtures: `sample-3page.pdf`, `p1_4-rotated.pdf`, `phase5-rotated.pdf`, `phase4-report.pdf`, `p1_3-form-all.pdf`, `sample-protected.pdf`, `phase4-malformed.pdf`, local logo PNG/JPEG, oversized image.

Acceptance:

1. Header/footer appears on selected pages/positions; first-page/odd-even correct.
2. Page count/content/forms/links preserved.
3. Background color/image opacity correct; no content loss.
4. Metadata fields persist on reopen; unknown metadata not falsely claimed.
5. Rotated pages place furniture correctly.
6. Encrypted/malformed rejected; signatures warning shown.
7. Source unchanged; no external request.
8. Mobile/keyboard pass; owner acceptance recorded.

### 3.6 Dependencies, licensing, complexity

- **Dependencies:** pdf-lib, PDF.js, browser Canvas; no new dependency.
- **Licensing:** no new obligation.
- **Complexity:** Medium.
- **Estimate:** 2–3 engineering weeks.
- **Risks:** coordinate/rotation errors; font embedding; metadata/XMP expectations; signature invalidation confusion.

### 3.7 Authorization

**Requires explicit P3 owner authorization.**

---

## 4. P3.5 — Spreadsheet Viewer and Editor

### 4.1 Objective

Provide a real XLSX/CSV viewer first, then bounded editing/export. The current Excel/CSV-to-PDF tools are renderers, not editors.

### 4.2 Phased scope

| Phase | Scope | Authorization |
| --- | --- | --- |
| **P3.5A** | Read-only XLSX viewer: sheets, cells, formulas/cached values, merged cells, dimensions, virtualization | Separate P3 approval |
| **P3.5B** | Sort/filter view, CSV export, optional XLSX export | Separate approval |
| **P3.5C** | Limited cell editing preserving unknown parts | Separate approval + security review |
| **P3.5D** | Charts/styles/advanced formatting | Research/separate approval |

### 4.3 Technical design (P3.5A)

```text
XLSX (ZIP)
  → fflate unzip with bounds
  → DOMParser for workbook.xml, rels, sharedStrings.xml, styles.xml, sheetN.xml
  → workbook model (sheet names, dimensions, merged cells, hidden rows/cols)
  → cell model (type, raw value, formula, cached value, number format)
  → virtualized grid (rows/columns on demand)
  → formula/cached-value inspector
```

Parsing rules:

- Support `.xlsx` only for the viewer; CSV/TSV via existing parser.
- Reject `.xls`, `.xlsm`, macro-enabled and encrypted workbooks with a clear message.
- Handle shared strings, inline strings, numbers, booleans, errors, dates (serial → date with format), formulas (`<f>` + `<v>` cached).
- Do not recalculate formulas.
- Preserve `#REF!`, `#N/A`, etc. as displayed.
- Bound: 20 MB, 20 sheets, 5,000 rows/sheet, 200 columns, 100,000 cells total, 5,000 merged ranges.
- ZIP limits: entries, uncompressed size, compression ratio.

### 4.4 Editing/export design (P3.5B/C)

- Keep the original ZIP; rewrite only changed sheet XML/sharedStrings/styles.
- Preserve unknown parts (charts, drawings, pivot caches, comments) byte-for-byte where possible.
- Do not execute macros; refuse `.xlsm` or strip macros only with explicit warning and approval.
- CSV export: choose sheet/range; neutralize formula injection by prefixing `'` or escaping leading `= + - @` when the target is a spreadsheet; document behavior.
- XLSX export: validate by reopening with an independent parser (openpyxl in tests; runtime can reopen with the viewer parser). Do not claim Excel-identical recalculation.
- If unknown parts cannot be preserved safely, refuse destructive export rather than silently dropping them.

### 4.5 Security and privacy

| Risk | Control |
| --- | --- |
| ZIP bomb | Entry/size/ratio caps |
| XML entity expansion | Browser DOMParser; no external entities; reject malformed XML |
| Formula execution | Never evaluate formulas; display text/cached values |
| CSV injection | Neutralize leading formula characters on export/display |
| External links | Do not fetch; show as text |
| Macros | Reject `.xlsm`; no execution |
| Huge grid | Virtualize; cell/row/sheet caps |
| Document upload | Browser-local by default; no upload |

### 4.6 Test and acceptance plan

Fixtures: `phase7-sample.xlsx`, `phase9-large.xlsx`, `phase7-long.csv`, `phase7-sample.csv`, `phase7-sample.tsv`, malformed/oversized/macro workbooks, formula/date/merged-cell fixtures.

Acceptance (A):

1. Sheet navigation and dimensions correct.
2. Cell types/formulas/cached values displayed honestly.
3. Merged/hidden cells handled without inventing data.
4. Large sheet remains responsive within caps.
5. No macro execution/external fetch/upload.
6. Invalid/encrypted/macro files rejected.
7. Mobile/keyboard pass; owner acceptance.

Acceptance (B/C) additionally:

- Sort/filter is view-only unless applied.
- CSV/XLSX export reopens with expected cells.
- Unknown workbook parts preserved or export refused.
- Formula injection neutralized.
- No recalculation claim.

### 4.7 Dependencies, licensing, complexity

- **Dependencies:** fflate + DOMParser (existing); no new dependency for A.
- **Alternative:** SheetJS CE (Apache-2.0) would accelerate parsing but requires a dependency/licensing/security decision; not selected.
- **Complexity:** A = Medium/High; C = High.
- **Estimate:** A 3–4 weeks; B 2–3 weeks; C 6–10 weeks (ranges, not dates).
- **Risks:** OOXML edge cases, style/date fidelity, destructive export, formula injection.

### 4.8 Authorization

**P3.5A–D each require explicit approval.** Do not add a spreadsheet dependency without a separate decision.

---

## 5. P3.6 — Presentation Viewer and Editor

### 5.1 Objective

Provide a read-only PPTX viewer/navigation first, then bounded slide organization and text editing. The current PowerPoint-to-PDF tool is a renderer.

### 5.2 Phased scope

| Phase | Scope | Authorization |
| --- | --- | --- |
| **P3.6A** | Read-only slide viewer: thumbnails, navigation, text/images/shape bounds, unsupported-object report | Separate P3 approval |
| **P3.6B** | Reorder/duplicate/delete slides; export PPTX/PDF | Separate approval |
| **P3.6C** | Edit existing text runs; preserve formatting | Separate approval + security review |
| **P3.6D** | Shape/image insertion, themes, charts/media | Research/separate approval |

### 5.3 Technical design (P3.6A)

```text
PPTX (ZIP)
  → fflate unzip with bounds
  → presentation.xml (slide size/order)
  → slide rels → slideN.xml, layouts, masters, theme, images
  → shape model (position/size/rotation, text runs, fill/line, image rel)
  → SVG/HTML slide renderer (approximate)
  → thumbnail strip + canvas/SVG viewer
  → unsupported object report
```

Rules:

- Support `.pptx` only; reject `.ppt`, `.pptm`, macro-enabled/encrypted decks.
- Convert EMU to CSS/SVG coordinates; preserve slide aspect ratio.
- Render text with system fonts; report font substitution.
- Render images from the package as data URLs; bound total image bytes.
- Render simple shapes/tables; report charts, SmartArt, media, animations, transitions, notes and embedded objects as unsupported.
- Do not claim PowerPoint-identical layout.
- Bound: 50 MB, 200 slides, 5,000 shapes, 10,000 text runs, 50 MB uncompressed assets.

### 5.4 Organization/export (P3.6B)

- Keep the original ZIP; rewrite `presentation.xml` slide order/relationships and `[Content_Types].xml` for duplicated/deleted slides.
- Preserve masters/layouts/theme/media; do not flatten the deck.
- Validate export by reopening with python-pptx in tests and comparing slide count/text.
- If relationships cannot be preserved safely, refuse export.

### 5.5 Text editing (P3.6C)

- Edit existing text runs only; preserve run formatting where possible.
- No new text boxes/shapes in the first editing slice.
- Export modified slide XML; reopen validation; no animation/theme engine claim.
- Warn about overflow/clipping because APOS is not a PowerPoint layout engine.

### 5.6 Security and privacy

- No macros or external media fetch.
- ZIP/XML bounds; no XML external entities.
- Escape text; no HTML/script injection.
- Do not execute OLE/embedded objects.
- Browser-local; no upload.
- Report unsupported content instead of silently dropping it.

### 5.7 Test and acceptance plan

Fixtures: `phase7-sample.pptx`, `phase9-large.pptx`, image-heavy deck, malformed/oversized/macro deck, charts/SmartArt/media deck.

Acceptance (A):

1. Slide count/order/size correct.
2. Text/images/simple shapes visible and navigable.
3. Unsupported objects reported, not silently missing.
4. No macro/external fetch/upload.
5. Large deck responsive within caps.
6. Mobile/keyboard pass; owner acceptance.

Acceptance (B/C) additionally:

- Reorder/duplicate/delete persists in exported PPTX.
- Original deck unchanged.
- Text edits persist and other slides preserved.
- Export reopens in an independent parser.
- No false claim of exact layout/animation preservation.

### 5.8 Dependencies, licensing, complexity

- **Dependencies:** fflate + DOMParser/SVG (existing); no new dependency for A.
- **Alternative:** a presentation rendering library would require a separate license/security decision; not selected.
- **Complexity:** A = High; B = High; C = Very High.
- **Estimate:** A 4–6 weeks; B 3–5 weeks; C 8–12 weeks.
- **Risks:** OOXML complexity, font/layout fidelity, destructive export, unsupported objects.

### 5.9 Authorization

**P3.6A–D each require explicit approval.** Do not promise a full PowerPoint editor.

---

## 6. P3.7 — Annotation and Object Editing (Research)

### 6.1 Objective

Determine whether APOS can safely inspect and modify PDF annotations and, separately, edit page objects. This is **research only** until authorized.

### 6.2 Findings

| Capability | Feasibility | Recommendation |
| --- | --- | --- |
| List/inspect annotations | High | Feasible with PDF.js annotation layer |
| Add APOS-created text/highlight/freeText/stamp annotations | Medium | Feasible with pdf-lib/low-level PDF objects; must generate appearance streams |
| Move/resize/delete existing annotations | Medium/High | Requires appearance/rectangle handling and preservation tests |
| Preserve arbitrary third-party annotation appearances | Low/Medium | Hard; do not claim |
| Edit existing text objects natively | Low | Not recommended; content streams/fonts/encodings are unsafe |
| Edit images/vector objects | Low | Research only |
| Flatten annotations | Medium | Existing flatten covers forms; annotation flatten needs separate work |

### 6.3 Security risks

- Annotation actions can contain JavaScript, launch, URI, submitForm, rich media or embedded files. **Never execute them.**
- Appearance streams are untrusted PDF content; render through PDF.js, do not eval.
- URI actions must be sanitized; external content must not be fetched.
- Removing an annotation is not secure redaction; underlying content may remain.
- Modifying annotations invalidates signatures.
- Malformed annotation dictionaries can crash parsers; bound and validate.

### 6.4 Research acceptance

Before any implementation:

- Inventory annotation types from real fixtures.
- Prove safe rendering with actions stripped/ignored.
- Prove add/update/delete preserves unrelated content.
- Prove output reopens and annotations render.
- Security review of action/appearance handling.
- Explicit statement that annotation removal ≠ redaction.

### 6.5 Complexity/authorization

- **Complexity:** High.
- **Estimate:** research 1–2 weeks; implementation 6–10 weeks if scoped.
- **Authorization:** **Research only; implementation requires explicit P3 approval.** Native text/object editing is not recommended.

---

## 7. P3.8 — Conversion Fidelity and OCR-Assisted Paths

### 7.1 Objective

Measure and improve conversion fidelity honestly, without adding unapproved engines or claiming pixel-perfect output.

### 7.2 Fidelity tiers

| Tier | Meaning | Examples |
| --- | --- | --- |
| **A — Structured** | Text/structure preserved; layout approximate | PDF→Markdown/HTML, text extraction |
| **B — Visual approximate** | Page/slide layout approximated; editable objects where claimed | PDF→Word/Excel/PowerPoint, Office→PDF renderers |
| **C — Unsupported** | Content reported as unsupported; not silently lost | Animations, charts, macros, complex scripts |

### 7.3 Benchmark harness

```text
Fixture set
  → convert with APOS
  → reopen/parse output
  → compare text tokens, table cells, page/slide counts
  → render source/output pages to images
  → pixel/visual diff + human review
  → record tier, metrics, warnings, duration
```

Metrics:

- Text token recall/precision.
- Table cell recall and structure match.
- Page/slide count and order.
- Image count/placement.
- Visual similarity (bounded; not a universal quality score).
- Unicode/script coverage.
- Unsupported-object count.
- Duration and output size.

Do not invent a single “fidelity score” or compare to competitors without evidence.

### 7.4 OCR-assisted conversion

Feasibility:

- Tesseract.js English is already bundled for OCR PDF.
- Detect pages with no selectable text; OCR page images; feed text into P3.2A/P3.3 structure reconstruction.
- This is a new conversion path and requires approval; it may be slow and error-prone.
- Language packs beyond English require licensing/size review.
- OCR output must be labeled as OCR-derived; no claim of original text accuracy.

Do not implement OCR-assisted paths in P3.2A/P3.3 without separate authorization.

### 7.5 Unicode/multilingual and tables

- Verify font coverage for Latin/Greek/Cyrillic; RTL/complex scripts need a dedicated font/shaping review.
- Do not claim Arabic/Indic/Chinese/Japanese/Korean support without fixtures and shaping tests.
- Table fidelity depends on ruling lines/geometry; document borderless/merged/nested limitations.
- No new table engine without a dependency/licensing decision.

### 7.6 Dependencies/licensing

| Component | License | State |
| --- | --- | --- |
| LibreOffice | MPL-2.0 | Not installed; conditional |
| Tesseract.js / eng data | Apache-2.0 | Existing, English |
| pdfplumber/pypdf/reportlab | MIT/BSD | Existing |
| Fonts | OFL or system | Must review before bundling |

No AGPL/GPL engine may be added without an explicit legal boundary decision.

### 7.7 Acceptance/complexity

- **Complexity:** Medium (benchmark) to High (OCR/fidelity improvements).
- **Estimate:** benchmark 2–3 weeks; OCR-assisted path 4–8 weeks; fidelity improvements vary.
- **Authorization:** requires P3 approval and, for new engines/fonts, a dependency/licensing decision.

---

## 8. P3.9 — Offline/PWA

### 8.1 Objective

Allow the APOS app shell and browser-local tools to work offline after an explicit install/cache, without ever caching user documents.

### 8.2 Architecture

```text
Service worker
  ├─ precache: index.html, hashed JS/CSS, icons, manifest, PDF.js worker, required wasm
  ├─ runtime cache: same-origin static assets only
  ├─ network-only: /api/* (never cache documents/jobs)
  ├─ navigation fallback: cached app shell
  └─ update flow: detect new version → prompt → activate → clear old caches
```

Cache policy:

| Resource | Strategy |
| --- | --- |
| Hashed `/assets/*` | Cache-first, immutable |
| `index.html` / navigation | Network-first with cached shell fallback |
| PDF.js worker/wasm | Precache or cache-first |
| Tesseract assets | Optional, explicit download/cache (large) |
| `/api/*` | Network-only; no cache |
| User documents/outputs | **Never cached** |
| Blob/object URLs | Memory only; revoked on reset |

### 8.3 UX

- Install/offline explanation.
- “Available offline” indicator for browser-local tools.
- Local-service tools clearly unavailable offline.
- Storage usage estimate and “clear offline cache”.
- Update prompt; do not silently swap while a document is being processed.
- Offline error state with retry.

### 8.4 Security/privacy

- HTTPS required (localhost exception for dev).
- Service worker scope restricted to app origin.
- No document bytes in CacheStorage/IndexedDB.
- No background sync of documents.
- CSP/service-worker update integrity.
- Cache versioning and cleanup.
- Do not cache authenticated/secret responses (no auth exists).
- Shared-device risk: app shell cache contains no user documents; still provide clear-cache.

### 8.5 Tests/acceptance

1. First load online; service worker installs.
2. Offline reload shows app shell.
3. Browser-local tool works offline with a local file.
4. Local-service tool shows a clear offline error.
5. No `/api/*` or document response in caches.
6. Update flow activates a new version and removes old caches.
7. Clear-cache works; storage estimate shown.
8. Mobile/keyboard/installability checks.
9. No external requests/analytics.
10. Owner acceptance.

### 8.6 Dependencies/complexity

- **Dependencies:** hand-written service worker (no new dependency) preferred; Workbox requires approval.
- **Complexity:** Medium.
- **Estimate:** 3–5 weeks including offline tests.
- **Risks:** stale caches, storage pressure, misleading offline availability, accidental document caching.

### 8.7 Authorization

**Requires explicit P3 owner authorization.**

---

## 9. Cross-milestone test strategy

### 9.1 Required fixtures

- PDFs: report, table, lists, Unicode, links, injection, columns, rotated, empty, header/footer, scanned, encrypted, malformed, 300-page, over-limit.
- Office: DOCX/XLSX/PPTX normal, large, malformed, macro, encrypted.
- Images: PNG/JPEG/WebP/GIF, EXIF, alpha, oversized.
- Security: certificate, form, annotation, action-containing PDF.
- Performance: 20-file batch, large sheets/decks.

### 9.2 Required test layers

1. Unit: parser/model/escaping/validation.
2. Golden output: HTML/XLSX/PPTX/metadata snapshots.
3. Browser E2E: upload, options, progress, cancel, download, reopen.
4. Independent parse: pdfplumber/pypdf/python-docx/openpyxl/python-pptx.
5. Security: XSS, URL schemes, ZIP bombs, path traversal, actions, external egress.
6. Accessibility/responsive: keyboard, focus, mobile, themes, contrast.
7. Regression: existing P1/Phase 3–8 suites.
8. Performance: bounded large files, cancellation, memory.
9. Owner acceptance.

### 9.3 Definition of done for any P3 milestone

- Explicit authorization recorded.
- Implementation complete; no fake controls.
- Input/output validation and cleanup.
- Security/privacy review.
- Automated tests and independent output verification.
- Regression suites pass.
- Documentation/limitations updated.
- Owner acceptance recorded.
- Registry status updated only after all evidence exists.

---

## 10. Sequence, effort and approval

| Order | Milestone | Complexity | Estimate | Depends on | Authorization |
| ---: | --- | --- | ---: | --- | --- |
| 1 | P3.3 PDF→HTML | Medium | 2–3 weeks | P3.2A structure model | Explicit P3 approval |
| 2 | P3.4 Header/footer/background/metadata | Medium | 2–3 weeks | pdf-lib preview | Explicit P3 approval |
| 3 | P3.8 fidelity benchmark | Medium | 2–3 weeks | fixtures/metrics | Explicit P3 approval |
| 4 | P3.5A XLSX viewer | Medium/High | 3–4 weeks | OOXML parser | Explicit P3 approval |
| 5 | P3.6A PPTX viewer | High | 4–6 weeks | OOXML/render model | Explicit P3 approval |
| 6 | P3.9 PWA | Medium | 3–5 weeks | stable app shell | Explicit P3 approval |
| 7 | P3.5B/C editing | High | 8–13 weeks | viewer + export validation | Separate approval |
| 8 | P3.6B/C editing | High/Very High | 11–17 weeks | viewer + export validation | Separate approval |
| 9 | P3.7 annotation research | High | 1–2 weeks research | security review | Research approval |
| 10 | P3.8 OCR-assisted paths | High | 4–8 weeks | OCR/engine approval | Separate approval |

Estimates are engineering ranges, not delivery dates. No milestone is authorized by this document.

---

## 11. Conclusion

P3.3–P3.9 are now specified at implementation-preparation level. The lowest-risk next steps are P3.3 and P3.4, which reuse existing PDF.js/pdf-lib capabilities. Spreadsheet/presentation editing is high-risk and should start with read-only viewers. Annotation/object editing remains research. Fidelity/OCR and PWA require explicit scope and dependency decisions.

**No P3.3–P3.9 code was implemented. All milestones remain BLOCKED BY OWNER APPROVAL until explicitly authorized.**
