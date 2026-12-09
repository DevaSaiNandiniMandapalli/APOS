# Repository inventory — Parchment

- **Repository:** https://github.com/dannycranmer/parchment.git
- **Local path:** `acquisitions/parchment`
- **Commit:** `ef3f023c3870f0c524131f89909466db15b6a991` (`main`, 2026-03-26)
- **Licence:** MIT (`LICENSE` preserved)
- **Purpose:** browser-local PDF tools with PDF.js and pdf-lib.
- **Observed tool count:** 16 navigable core tools + 4 AI pages
- **Local status:** static server on `127.0.0.1:5175`; 4 operations verified in a
  real browser; analytics blocked by APOS CSP; CDN libraries still required.

## Technology and structure

| Area | Details |
| --- | --- |
| Stack | HTML, CSS, vanilla JavaScript |
| Libraries | pdf-lib 1.17.1, PDF.js 3.11.174, JSZip 3.10.1 (all via CDN) |
| Build step | none |
| Package manager | none |
| Landing page | `index.html` |
| Shared logic | `js/common.js` |
| Tool pages | `merge.html`, `split.html`, `compress.html`, `rotate.html`, … |
| AI pages | `ai-summarize.html`, `ai-ocr.html`, `ai-redact.html`, `ai-translate.html` |
| Content pages | `compare.html`, `best-pdf-editor.html` (not counted as tools) |

There are 23 HTML files total. The navigation exposes 16 core tools plus 4 AI
pages. The AI pages are not treated as APOS tools in Phase 1.

## Tools and status

**Verified in headless Edge:** Merge (5-page output), Split/Extract (2-page
output), Rotate, Password Protect (RC4-128).

**Runs, unverified:** Compress, Reorder, Image to PDF, PDF to Image, Watermark,
Page Numbers, Extract Pages, Sign, Flatten, PDF to Text, Image Overlay, Unlock.

**Not evaluated:** AI Summarize, AI OCR, AI Redact, AI Translate. These download
third-party models and are outside Phase 1 scope.

Detailed limitations:

- Protect uses a hand-written Standard Security Handler Rev 3 / 128-bit RC4
  implementation. It is legacy and weak by current standards.
- Unlock re-renders pages to images and rebuilds a PDF; text, links, forms and
  bookmarks are lost.
- Medium/heavy Compress also rasterizes pages, losing selectable text.
- Split "into individual pages" triggers one download per page, not a ZIP.

## Network, storage, and privacy

- Documents are read in browser memory; the core tools do not upload them.
- **Every page loads pdf-lib/PDF.js/JSZip from CDNs.** The checkout does not
  vendor them. Offline use is not possible out of the box.
- **Every page includes a GoatCounter analytics beacon**
  (`https://parchpdf.goatcounter.com/count`). APOS's local static server sends a
  CSP that blocks it. This is a deployment control; upstream source is unchanged.
- AI pages download Tesseract/Xenova models (tens to hundreds of MB) from
  jsDelivr and may have their own model licences.
- No server, no database, no accounts.

## Build and run

```powershell
# No install or build step.
node scripts/development/static-server.mjs acquisitions/parchment 5175
# or: npm run dev:parchment
```

The local server adds CSP, no-referrer, nosniff, frame denial, and a minimal
permissions policy. It refuses path traversal and binds to loopback.

## Verification

- Libraries loaded: pass (pdf-lib available).
- Merge: pass, 5-page PDF.
- Extract: pass, 2-page PDF.
- Rotate: pass, PDF downloaded.
- Protect: pass, PDF downloaded.
- Analytics: 4 attempts blocked by CSP, 0 successful responses.
- Mobile: 390 px tool pages fit; a mobile merge passed. The home page overflows
  by 33 px at 390 and 63 px at 360.
- Security: several pages interpolate file names into `innerHTML` without
  escaping; treat as a local-XSS risk.
- Licence: MIT; libraries permissive. See `docs/licenses/parchment-vendored.md`.

## Verdict

Good reference for browser-side PDF operations, **not** a clean dependency yet.
Before copying code or shipping Parchment in APOS:

1. Mirror pdf-lib/PDF.js/JSZip locally with hashes.
2. Remove the GoatCounter beacon from the served copy or keep the CSP block.
3. Decide whether AI pages are in scope and audit their model licences.
4. Replace RC4 Protect with a modern encryption design if APOS ships protection.
