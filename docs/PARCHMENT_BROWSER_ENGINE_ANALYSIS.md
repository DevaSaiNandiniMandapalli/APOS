# Parchment — Browser Engine Analysis

**Repository:** `acquisitions/parchment`
**Commit:** `ef3f023c3870f0c524131f89909466db15b6a991`
**Licence:** MIT
**Libraries:** pdf-lib 1.17.1 (MIT), PDF.js 3.11.174 (Apache-2.0), JSZip 3.10.1 (MIT), loaded from CDNs
**Verdict:** **Useful reference for browser-local page operations; not directly reusable as-is.** The core libraries are licence-compatible, but the implementation depends on public CDNs, ships analytics, has no resource limits, and uses weak custom encryption.

---

## 1. Architecture

Parchment is a static site with no build step or package manager. Each tool is a
standalone HTML page with an inline script; `js/common.js` provides navigation,
file-drop handling, status/progress helpers, download helpers, and usage
counters.

```text
index.html                 tool catalogue
merge.html                 pdf-lib merge
split.html                 pdf-lib extract / split-all
compress.html              pdf-lib re-save + optional PDF.js rasterize
rotate.html                pdf-lib page rotation
reorder.html               PDF.js thumbnails + pdf-lib reorder
extract.html               PDF.js thumbnails + pdf-lib page copy
flatten.html               pdf-lib forms / annotation removal
image-to-pdf.html          pdf-lib image embed (PNG/JPEG; WebP via canvas)
pdf-to-image.html          PDF.js render + JSZip
pdf-to-text.html           PDF.js text extraction
page-numbers.html          pdf-lib text overlay
watermark.html             pdf-lib text overlay
protect.html               custom RC4-128 encryption
unlock.html                PDF.js decrypt + rasterize into a new PDF
sign.html                  pdf-lib image/text signature overlay
overlay.html               pdf-lib image overlays
ai-*.html                  optional AI pages (external model downloads)
```

## 2. PDF.js usage

- Page thumbnails at `scale: 0.3` for split/rotate/reorder/extract.
- Thumbnail rendering is capped at **50 pages** in several tools (with a note).
- `pdf-to-image.html` renders selected pages at a user-selected scale and zips
  PNG/JPEG results with JSZip.
- `pdf-to-text.html` uses PDF.js `getTextContent()` to rebuild text.
- `unlock.html` opens an encrypted PDF with PDF.js, renders every page at
  `scale: 2` to a JPEG canvas, and builds a new PDF with pdf-lib. Text, links,
  forms, and bookmarks are lost.
- Worker URL is loaded from cdnjs, not a local asset.

## 3. pdf-lib usage

- `PDFDocument.load(..., { ignoreEncryption: true })` is used on most pages.
- Copy pages for merge/extract/split/reorder; rotate pages; draw text/images;
  flatten forms; save a new file.
- `protect.html` bypasses pdf-lib's missing encryption support with a hand-written
  PDF Standard Security Handler Rev 3 / 128-bit RC4 implementation.
- No server write or upload occurs in the core tools.

## 4. Operations and evidence

| Tool | Source | Status |
| --- | --- | --- |
| Merge | `merge.html` | **Verified** in headless Edge: 2 PDFs → 5-page PDF |
| Extract / split | `split.html` | **Verified**: pages 1,3 → 2-page PDF |
| Rotate | `rotate.html` | **Verified**: PDF downloaded |
| Protect | `protect.html` | **Verified**: password-protected PDF downloaded |
| Compress | `compress.html` | Untested. Light re-save; medium/heavy rasterize and lose text/links. |
| Reorder | `reorder.html` | Untested. HTML5 drag + left/right buttons. |
| Image to PDF | `image-to-pdf.html` | Untested. PNG/JPEG embed; WebP via canvas. |
| PDF to image | `pdf-to-image.html` | Untested. PDF.js + JSZip. |
| PDF to text | `pdf-to-text.html` | Untested. PDF.js text extraction. |
| Page numbers | `page-numbers.html` | Untested. |
| Watermark | `watermark.html` | Untested. |
| Sign | `sign.html` | Untested. Canvas/mouse/touch drawing; visual only. |
| Flatten | `flatten.html` | Untested. Removes annotations; not a tested appearance flatten. |
| Unlock | `unlock.html` | Untested. Rasterizes; lossy. |
| Image overlay | `overlay.html` | Untested. Mouse-oriented dragging; crop modal. |
| AI OCR/summarize/redact/translate | `ai-*.html` | Not evaluated. External model downloads. |

All four verified operations ran in the real browser with generated fixtures.
No untested operation is promoted to verified.

## 5. Encryption: do not reuse

`protect.html` implements MD5, RC4, and PDF encryption algorithms 1/2/3/5
manually. It sets `/V 2 /R 3 /Length 128`, permissions `-3392`, and encrypts
streams and strings. It successfully protected the test fixture in Edge.

Problems:

- RC4-128 is legacy and cryptographically weak.
- The implementation is custom and unaudited; it does not cover every PDF object
  shape.
- It is not a substitute for a vetted AES-256 implementation.
- The browser cannot use pdf-lib's missing encryption support, which is why the
  custom code exists.

**Recommendation:** never copy this encryption path. Use pdfcpu/qpdf AES-256 on
the server, with an explicit "server operation" disclosure.

## 6. File handling and memory

- File input is a full-file `arrayBuffer()`; there is **no application-level
  size or page limit**.
- All source and output bytes live in JavaScript memory. Medium/heavy compress
  and unlock create a canvas per page; unlock uses `scale: 2` JPEGs, which is
  memory-heavy on large documents.
- Thumbnails are capped at 50 pages, but processing is not capped.
- Split-all can trigger one download per page; browsers may block multiple
  downloads.
- No document is persisted to LocalStorage/IndexedDB. LocalStorage stores only
  usage counters (`parchment_uses`, `parchment_files_processed`).
- No server, no upload, no database.

## 7. CDN, analytics, CSP

Dependencies are loaded from:

- `https://unpkg.com/pdf-lib@1.17.1/...`
- `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/...`
- `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/...`

Every page also includes a GoatCounter beacon:

```html
<script data-goatcounter="https://parchpdf.goatcounter.com/count"
        async src="//gc.zgo.at/count.js"></script>
```

APOS's local static server sends a CSP that blocks `gc.zgo.at` while allowing the
CDN libraries. The browser test confirmed **4 blocked analytics attempts, 0
successful responses**. The source still ships the beacon.

### Replacing CDNs

A future APOS implementation can use the same permissive libraries locally:

- `pdf-lib` (MIT) via npm.
- `pdfjs-dist` (Apache-2.0) with a locally served worker.
- `jszip` (MIT) or a native ZIP library.

Use a bundler (`Vite`) with content hashes; do not copy the HTML pages. Set
`worker-src 'self' blob:` and `script-src 'self'` in the APOS CSP. This removes
the CDN network dependency and the analytics beacon. It also makes offline use
possible.

## 8. Mobile and touch findings

Tested at 390 × 844 with Playwright/Edge:

- All 16 core tool pages fit without horizontal overflow.
- The **Parchment home page overflows** the viewport: 63 px at 360 and 33 px at
  390, caused by the "How We Compare" section/table (`.section` reaches 423 px).
  The document hides the overflow with `overflow-x:hidden`, so content is clipped.
- A real mobile-viewport merge succeeded (2,261-byte PDF).
- Tool pages fit at 390; 360 tool-page coverage was not run.
- Sign drawing has `touchstart`/`touchmove`/`touchend`.
- Reorder uses HTML5 drag events (not touch); left/right buttons are the
  touch fallback.
- Sign/overlay placement uses `click` plus `mousedown`/`mousemove`; dragging a
  placed signature/image is not touch-enabled.
- No horizontal overflow was observed on tool pages, but fixed nav/layout
  artifacts should be checked on real iOS Safari.

## 9. Security findings

1. **Unescaped filenames in HTML**: merge, split, extract, flatten, image-to-pdf,
   and some AI pages interpolate `file.name` into `innerHTML` without escaping.
   A crafted local filename could inject markup/scripts into the page. Protect,
   unlock, watermark, page-numbers, sign and overlay use `escapeHtml` in their
   file-info paths.
2. **Custom cryptography** (above).
3. **No size/page limits**; memory exhaustion from large files.
4. **Third-party analytics** and CDN supply chain; APOS CSP blocks analytics but
   the upstream source remains unclean.
5. **Multiple downloads** can be blocked or confusing on mobile.
6. **No SRI on every external script**; verify each page's `<script>` tags.
7. **Rasterization loses text and accessibility** in unlock/compress; disclose
   this, never call it lossless.

## 10. Recommendation for APOS

Use Parchment as a **reference for browser-local interaction design and library
selection**, not as code to paste:

- Reuse the MIT/Apache libraries via local npm packages.
- Build APOS's own React/TypeScript UI and workers.
- Implement merge/extract/rotate/reorder/page-count/text extraction with PDF.js
  and pdf-lib first.
- Do not implement encryption in the browser; use a server AES engine.
- Do not copy custom RC4 or the analytics/CDN markup.
- Add size/page budgets, virtualized thumbnails, touch reordering, and explicit
  lossy-mode warnings.
