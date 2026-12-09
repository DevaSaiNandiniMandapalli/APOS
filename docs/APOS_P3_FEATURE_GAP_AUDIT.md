# APOS P3 - Feature Gap Audit

**Date:** 25 November 2026  
**Scope:** New APOS repository vs existing live APOS and remaining convergence goals  
**Status:** Audit complete. P3 implementation has not started.  
**Registry at audit:** 54 tools - 49 Available, 1 Conditional, 4 Planned.

---

## 1. Inputs inspected

- New APOS registry and studio structure.
- Existing live APOS feature inventory (43 tools, 15 studios).
- New APOS P1 completion reports.
- P0/P0.1 AI and licensing decisions.
- Existing conversion/editor implementation and limitations.
- Live and new deployment independence decisions.

No live source code was copied.

---

## 2. High-level comparison

| Dimension | Live APOS | New APOS |
| --- | --- | --- |
| Framework | Next.js static export | React/Vite + FastAPI |
| Public deployment | Cloudflare | Local Docker only |
| Registered tools | 43 | **54** |
| Available | 43 | **49** |
| Conditional | 0 | **1** (`office-to-pdf`) |
| Planned | 0 | **4** (`translate-document`, `ai-assistant`, `generative-summary`, `ai-document-agent`) |
| AI runtime | Sarvam 105B (live) | **None**; local extractive only |
| Forms | Fill only | Fill + Create + Edit AcroForm |
| Redaction | Visual burn-in (live) | Full-page image-only secure raster redaction |
| Passport | Privacy/exposure scanner | SHA-256 integrity/provenance record |
| Signatures | Visual signature | Certificate/PKCS#7 signing + verification |
| Spreadsheet editor | Present live | Not present |
| Presentation editor | Present live | Not present |
| PDF-to-HTML/Markdown | Present live | PDF-to-Markdown/HTML not present |
| PWA/offline | Live static/offline characteristics | Future phase |

Counts describe declared registry status, not equivalent feature depth.

---

## 3. Coverage by studio

| Studio | New state | Main gaps |
| --- | --- | --- |
| PDF Essentials | Strong: merge, split, compress, rotate, extract | No direct live-equivalent watermark/page-number placement (live routes differ) |
| PDF Conversion | Strong PDF→Office/images; Office→PDF conditional | No PDF→HTML/Markdown; Office→PDF blocked by LibreOffice; fidelity limited |
| PDF Editor | Text overlays, forms | No true text/object editing; no annotation editing; no header/footer/background |
| PDF Organizer | Strong: reorder/delete/duplicate/blank/N-up/crop | Booklet imposition and advanced layout remain future |
| PDF Security | Stronger than live: AES, certificate signing, secure redaction | Signature UX/trust policy still limited; redaction output is image-only |
| PDF Repair | Repair/optimize/flatten | Deep object repair and PDF/A conformance not claimed |
| Image Studio | Convert/compress/resize | No advanced editing, layers, masks or batch presets |
| OCR | Browser-local OCR + searchable PDF | Accuracy/language coverage limited to bundled English; no layout reconstruction |
| Document Studio | Word/Markdown→PDF, extract text | No document editor, DOCX round-trip, PDF→Markdown/HTML |
| Spreadsheet Studio | Excel/CSV→PDF | No XLSX viewer, cell editor, formulas, sorting/filtering, chart editing |
| Presentation Studio | PPTX→PDF | No slide viewer/editor, shapes/text editing, themes, duplication/deletion |
| AI Studio | Extractive summary Available; 4 Planned | No generative AI; provider/consent approval absent |
| Automation Studio | Batch convert, workflow builder | No general visual flow designer or broader action library |
| Utility Studio | Metadata, compare, passport, page counter | Passport is integrity-only; no signed passport; metadata editing absent |
| Developer Studio | PDF JSON/inspector/API playground | File inspector narrower than live; no broader format inspector |

---

## 4. Priority gaps

### P3-A: True PDF text/object editing

**Gap:** New `edit-pdf-text` adds non-destructive overlays; it does not replace embedded text, edit original fonts, reflow paragraphs or select arbitrary objects. Live APOS is also overlay/visual replace in the inspected inventory, not proven native text reflow.

**Why it matters:** This is the largest “editor parity” expectation gap.

**Risk:** Very high. Text can be split across operators, fonts, Form XObjects, clipping paths and encoding maps. A naive editor can corrupt content or expose removed text.

**Recommendation:** Do not claim native editing. Start with a bounded object inspector/overlay editor and a separately verified text-object replacement mode on a strict whitelist.

### P3-B: PDF-to-HTML and PDF-to-Markdown

**Gap:** Not present in new registry. Live has both.

**Why it matters:** High-value document export with better structure than plain text.

**Risk:** Medium. Structure inference is approximate; tables/images need clear limitations.

**Recommendation:** Implement browser-local Markdown first (text, headings, lists, tables where detected), then HTML with embedded images and an explicit “approximate layout” warning.

### P3-C: Spreadsheet Studio depth

**Gap:** Only XLSX/CSV→PDF. No viewer/editor.

**Why it matters:** Live has spreadsheet viewing/editing expectations; a CSV-to-PDF tool is not a spreadsheet editor.

**Risk:** High if full formula/format editing is promised. Use a bounded viewer with read-only cells plus CSV/XLSX export first.

**Recommendation:** Do not call the current CSV viewer a spreadsheet editor. Roadmap: XLSX read-only viewer, sheet navigation, cell inspection, sorting/filtering, then limited editing with formula preservation boundaries.

### P3-D: Presentation Studio depth

**Gap:** Only PPTX→PDF. No viewer/editor.

**Why it matters:** Live has presentation editing; current tool is a renderer.

**Risk:** High. Editable PPTX round-trip requires shape/text/theme model and output validation.

**Recommendation:** Start with slide viewer/navigation and PDF export; editable PPTX authoring is a later, separate phase with fidelity tests.

### P3-E: Annotation/header/footer/background/metadata editing

**Gap:** No dedicated annotation editor, header/footer, background, or metadata editing. `pdf-metadata` is read-only.

**Why it matters:** Common professional document workflows.

**Risk:** Medium for annotations/header/footer; low-medium for metadata editing; high for arbitrary annotation appearance preservation.

**Recommendation:** Add non-destructive header/footer and metadata editing first; annotation editing only with type-safe support and preservation tests.

### P3-F: Conversion fidelity

**Gap:** PDF→Office and Office→PDF are approximate; `office-to-pdf` is Conditional because LibreOffice is absent. Scanned PDFs need OCR.

**Why it matters:** Fidelity is a core differentiator.

**Risk:** High. No approved engine currently guarantees layout fidelity.

**Recommendation:** Publish fidelity tiers, add layout/table regression fixtures, improve OCR-assisted paths, and keep Conditional status where the engine is unavailable.

### P3-G: AI convergence

**Gap:** Four AI tools Planned; no provider/runtime.

**Why it matters:** Live has working AI; new APOS intentionally has none.

**Risk:** Privacy/provider/legal approval gate.

**Recommendation:** Keep extractive summary available; implement AI only after D5 approval. Do not fake a runtime.

### P3-H: Offline/PWA

**Gap:** Not implemented.

**Why it matters:** Live static/offline behavior is a differentiator.

**Risk:** Medium; caching sensitive documents must be opt-in and bounded.

**Recommendation:** Defer to a dedicated phase; no service-worker caching of user documents without explicit design.

---

## 5. Capability honesty

The new registry has **more declared tools** than live, but that does not mean full parity:

- New has three real form tools and secure raster redaction, stronger than live in those areas.
- New lacks spreadsheet/presentation editors and PDF→HTML/Markdown.
- New AI is architecture-only.
- New Office conversion is Conditional.
- New PDF text editing is overlay-based.
- New passport is integrity-focused, not the live privacy scanner.

No P3 feature should be marked Available merely because a related live feature exists.

---

## 6. Recommended P3 sequence

1. **P3.1** Gap audit and acceptance criteria (this document) - Complete.
2. **P3.2** Browser-local PDF→Markdown export with strict structure/fidelity disclosure.
3. **P3.3** Browser-local PDF→HTML export with embedded images and approximate-layout warning.
4. **P3.4** Header/footer, background and metadata editing.
5. **P3.5** Read-only XLSX viewer and bounded spreadsheet improvements.
6. **P3.6** Slide viewer/navigation and bounded presentation improvements.
7. **P3.7** Annotation/object editing feasibility and whitelist implementation.
8. **P3.8** Conversion-fidelity and OCR-assisted conversion programme.
9. **P3.9** Offline/PWA design (future, not started).

P3.2–P3.9 require separate implementation/testing; none is claimed complete here.
