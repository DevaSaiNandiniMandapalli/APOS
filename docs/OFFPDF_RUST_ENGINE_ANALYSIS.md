# OffPDF — Rust/Tauri Engine Analysis

**Repository:** `acquisitions/offpdf`
**Commit:** `51cb4c48e01eb85a43d55944e4af9227d5252858`
**Project licence:** MIT
**Verdict:** **Powerful reference architecture, but not a distributable APOS foundation in its current form.** The Rust/Tauri app is unavailable here (no Cargo), its native tools are not bundled in this clone, and two native dependencies (Poppler GPL, x265 GPL) create serious distribution obligations.

---

## 1. Architecture

```text
src/                         React 18 + Vite UI
src/lib/tools.ts             23-tool registry
src-tauri/src/lib.rs         Tauri builder, commands, CSP, plugins
src-tauri/src/commands/      file dialogs, PDF commands, render, text edit
src-tauri/src/pdf_engine/    qpdf orchestration + custom Rust PDF work
src-tauri/src/utils/         process supervision, temp files
src-tauri/vendor/heif-rs/    patched HEIC decoder crate
src-tauri/binaries/          bundled qpdf/poppler runtime (placeholder here)
src-tauri/tesseract/         bundled Tesseract (placeholder here)
src-tauri/libreoffice/       bundled LibreOffice (placeholder here)
src-tauri/share/             poppler data (placeholder here)
```

The backend is offline-only. The UI sends **file paths**, not PDF bytes, over
Tauri IPC. Long operations run on blocking worker threads and publish
`job:update` events. A `JobRegistry` supports cancellation. The Tauri CSP is
`default-src 'self'`, with no network egress.

## 2. Tool inventory and engine mapping

| OffPDF tool | Implementation | Engine |
| --- | --- | --- |
| Merge PDFs | `pdf_engine::merge` / `commands::pdf::merge_pdfs` | qpdf |
| Split PDF | `pdf_engine::split` | qpdf |
| Organize pages | `pdf_engine::edit`/assemble/reorder/rotate/delete | qpdf + Rust |
| Page numbers | `pdf_engine::overlay` + qpdf | Rust/qpdf |
| Watermark | `pdf_engine::overlay::add_watermark` | Rust/qpdf |
| Crop pages | `pdf_engine::crop` | qpdf + Rust box math |
| Stamp / Sign | `pdf_engine::stamp` | Rust + qpdf |
| Edit PDF | `pdf_engine::text_edit`, `edit_overlay`, `edit_forms`, `edit_annots`, `edit_links`, `edit_redact` | Rust (lopdf read, qpdf write) |
| Poster / tile print | `pdf_engine::poster` | Rust/qpdf |
| N-up / Booklet | `pdf_engine::nup` | Rust/qpdf |
| Compare | `render::diff_pages` | Poppler + Rust |
| Office / HTML to PDF | `commands::render::office_to_pdf` / `office.rs` | LibreOffice |
| PDF to Office | `commands::render::pdf_to_office` | LibreOffice |
| PDF to images | `render::to_images` | Poppler `pdftoppm` |
| OCR | `pdf_engine::ocr` | Tesseract |
| PDF/A | `pdf_engine::pdfa_pdf` | LibreOffice |
| Compress | `pdf_engine::compress` | Poppler for lossy; qpdf optimize for lossless |
| Protect | `pdf_engine::protect` | qpdf AES-256 |
| Unlock | `pdf_engine::unlock` | qpdf |
| Repair | `pdf_engine::repair` | qpdf rewrite/check |
| Remove blank pages | `pdf_engine::blank` | Poppler grayscale + Rust |
| Edit metadata | `pdf_engine::metadata` | Rust/qpdf |
| PDF to text | `pdf_engine::textexport` | Poppler `pdftotext` |

The registry in `src/lib/tools.ts` contains 23 entries. Commands also expose
`assemble_pdf`, `edit_pdf`, `render_thumbnails`, form/annotation/outline/link
readers, and text-source tools used by the editor.

## 3. Native tool requirements

OffPDF's README is explicit: it uses local qpdf, Poppler, Tesseract, and
LibreOffice. The build scripts download/prepare them:

- `scripts/prepare-qpdf-windows.ps1` → `src-tauri/binaries/qpdf.exe` + DLLs.
- `scripts/prepare-poppler-windows.ps1` → `pdftoppm`/`pdftotext` + DLLs/data.
- `scripts/prepare-tesseract-windows.ps1` → Tesseract + tessdata.
- `scripts/prepare-libreoffice-windows.ps1` → LibreOffice runtime.
- `scripts/prepare-macos-arm64.sh` → qpdf, Poppler, Tesseract and tessdata.

In this clone those resource directories contain only `.gitkeep` files. Even
with Cargo installed, the native tools would be missing until those download
scripts are run.

## 4. Rust crate audit (596 Cargo.lock entries)

Because Cargo is not installed, the 596 locked crates were resolved against
crates.io version metadata and cached:

- **588 permissive**
- **8 weak copyleft** (MPL-2.0 crates, `r-efi` tri-licensed, `heif-rs` native
  wrapper)
- **0 strong-copyleft crate metadata**
- **0 unresolved**

Details: `docs/licenses/offpdf-rust-crates.json` and
`docs/licenses/offpdf-rust-crates.md`.

The MPL-2.0 crates (`cssparser`, `cssparser-macros`, `dtoa-short`, `option-ext`,
`selectors`) are file-level copyleft; keep notices and publish modifications to
those files if distributed. `r-efi` is offered under MIT OR Apache-2.0 OR
LGPL-2.1-or-later; choose MIT/Apache. `heif-rs` itself is Apache-2.0 but its
build statically links libheif, libde265 and x265.

### Native licences that metadata cannot capture

| Native component | Licence | Impact |
| --- | --- | --- |
| qpdf | Apache-2.0 | Compatible with notices. |
| Poppler (`pdftoppm`, `pdftotext`) | **GPL-2.0-or-later** | A distributed OffPDF binary that bundles Poppler is subject to GPL obligations. This is a blocker for a closed APOS distribution. |
| Tesseract | Apache-2.0 | Compatible; check tessdata language files. |
| LibreOffice | MPL-2.0 / LGPL-3.0 | Dynamic linking/notice obligations; review before bundling. |
| libheif | LGPL-3.0 | Static linking requires relinkable object files/source under LGPL. |
| libde265 | LGPL-3.0 | Same. |
| x265 | **GPL-2.0 or commercial** | Static linking into `heif-rs` is a GPL distribution problem. HEIC decoding does not require x265, but the prebuilt static archive includes it. |
| PDF.js / standard fonts | Apache-2.0 / OFL / Foxit | Preserve notices; standard-font licences are shipped. |

**Conclusion:** OffPDF's MIT project licence does not make its distribution
MIT-only. Poppler and x265 are the decisive blockers. A decode-only libheif
build without x265, dynamically linked, would need its own legal review.

## 5. Browser-independent reuse

- The `pdf_engine` functions are not a standalone library: they take Tauri
  `AppHandle`, `JobHandle`, and emit Tauri events.
- qpdf/Poppler/Tesseract/LibreOffice are external processes. They could be
  invoked by a different host, but that is a new adapter, not reuse of OffPDF's
  app.
- There is no WASM build and no browser fallback.
- Some custom Rust (text editing, redaction, forms, overlays) is substantial and
  could in principle be extracted into a pure Rust crate, but it is coupled to
  Tauri types and has a large test corpus. That is a long-term research project,
  not a Phase 3 shortcut.

## 6. Security strengths

- Loopback/desktop-only; no network calls.
- Tauri CSP restricts resources to self and IPC.
- argv arrays for qpdf/poppler; no shell string interpolation.
- Job IDs validated to `[A-Za-z0-9_-]{1,128}` before being used in temp paths.
- Output publish gate uses `qpdf --check` and rejects fatal validation failures;
  original files are not overwritten.
- Staged writes and temp directories are used.
- Some explicit resource caps exist in the text-edit path (e.g. 400 MiB link
  scan, 5,000 links, 120 s subprocess timeouts, capped reads).
- The HEIC decoder patch hardens FFI pointer/stride checks.

## 7. Security and operational gaps

- No Rust build/audit execution on this machine.
- Native resource directories are empty; runtime behavior without resources is
  unverified.
- External tool versions are downloaded at build time; reproducibility and
  checksums must be verified.
- Not all operations have uniform page/size/time budgets.
- The app is desktop-only; mobile support is a separate mobile app not covered
  by this repository's licence.
- Do not claim any of the 23 tools works in APOS; only the frontend builds here.

## 8. Recommendation

- Keep OffPDF as a **reference for desktop UX, job cancellation, output
  validation, and Rust PDF editing**.
- Do **not** integrate its distribution or bundle its native tools into APOS.
- If a desktop edition is pursued, replace Poppler with a permissive renderer
  (e.g. PDF.js/PDFium with licence review), rebuild libheif without x265 or use a
  compliant HEIC decoder, and complete a `cargo license`/`cargo deny` run.
- For APOS web/desktop engine work in Phase 3, prefer pdfcpu/qpdf (permissive)
  and pdf-lib/PDF.js (browser) over OffPDF's native stack.
