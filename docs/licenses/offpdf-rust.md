# OffPDF — Rust/native licence audit (Phase 2)

- Repository: https://github.com/McanKul/offpdf.git
- Commit: `51cb4c48e01eb85a43d55944e4af9227d5252858`
- Project licence: MIT (`LICENSE` preserved)
- Build: Tauri 2 + Cargo
- Rust requirement: 1.85+
- Machine status: **no `cargo`/`rustc`**; `npm run tauri:dev` fails with
  `cargo metadata: program not found`.

## 1. Cargo.lock audit

The 596 Cargo.lock entries were resolved against crates.io version metadata and
cached locally, because Cargo is unavailable. This is a **metadata audit**, not a
`cargo license`/`cargo deny` build-time run.

| Classification | Count |
| --- | ---: |
| Permissive | **588** |
| Weak copyleft | **8** |
| Strong copyleft (crate metadata) | **0** |
| Unresolved | **0** |
| **Total** | **596** |

Flagged crates:

| Crate | Licence | Note |
| --- | --- | --- |
| cssparser, cssparser-macros, dtoa-short, option-ext, selectors | MPL-2.0 | File-level copyleft; preserve notices and publish modifications to MPL files. |
| r-efi 5.3.0 / 6.0.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | Choose MIT/Apache; not a blocker. |
| heif-rs 26.7.0 | Apache-2.0 wrapper; statically links libheif, libde265, x265 | Native terms below are the real issue. |

Raw data: `docs/licenses/offpdf-rust-crates.json`
Full table: `docs/licenses/offpdf-rust-crates.md`

## 2. Native tools and licences

OffPDF's README and build scripts bundle or require:

| Component | Licence | Distribution impact |
| --- | --- | --- |
| qpdf | Apache-2.0 | Compatible with notices. |
| Poppler (`pdftoppm`, `pdftotext`) | **GPL-2.0-or-later** | Bundling Poppler in a distributed binary triggers GPL obligations. **Blocker for a closed APOS distribution.** |
| Tesseract | Apache-2.0 | Compatible; check tessdata language data. |
| LibreOffice | MPL-2.0 / LGPL-3.0 | Review linkage/notices; optional in OffPDF. |
| libheif | LGPL-3.0 | Static linking requires relocatable objects/source; review. |
| libde265 | LGPL-3.0 | Same. |
| x265 | **GPL-2.0 or commercial** | Statically linked by the prebuilt heif-rs archive. **Blocker**; decode-only rebuild without x265 may avoid it, subject to review. |
| PDF.js / standard fonts | Apache-2.0 / OFL / Foxit | Preserve shipped notices. |

The build scripts download qpdf, Poppler, Tesseract and LibreOffice. In this
clone `src-tauri/binaries`, `share`, `tesseract` and `libreoffice` contain only
`.gitkeep` files, so even a successful Cargo build would not have its native
tools available without running those scripts.

## 3. Worktree note

Git reports `src-tauri/Cargo.toml` as modified, but the blob hash matches HEAD
(`b0f62e2…`). This is a line-ending normalisation artifact, not a source change.
The vendored `heif-rs` directory is tracked in the upstream index.

## 4. Verdict

- **Rust crate metadata:** mostly permissive, no strong copyleft.
- **Native distribution:** **blocked by Poppler GPL and x265 GPL**; libheif /
  libde265 LGPL conditions also need compliance.
- **Desktop build:** unavailable here.
- **APOS action:** keep OffPDF as a reference; do not bundle its native stack in a
  distributable APOS build. If a desktop edition is pursued, replace Poppler,
  rebuild HEIC decode without x265, and run `cargo deny check licenses`.
