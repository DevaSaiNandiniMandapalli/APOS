# Parchment — vendored/CDN dependency and privacy review

- Repository: https://github.com/dannycranmer/parchment.git
- Commit inspected: `ef3f023c3870f0c524131f89909466db15b6a991` (main)
- Project licence: MIT (`LICENSE` preserved)
- Package manager: none. There is no `package.json`, lockfile, or build step.

## Runtime dependencies

Parchment does **not** vendor its libraries in this checkout. Each tool page loads
them from public CDNs at request time.

| Library | Version | Licence | Source |
| --- | --- | --- | --- |
| pdf-lib | 1.17.1 | MIT | `https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js` |
| PDF.js | 3.11.174 | Apache-2.0 | `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js` |
| PDF.js worker | 3.11.174 | Apache-2.0 | `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js` |
| JSZip | 3.10.1 | MIT | `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js` |
| Tesseract.js (AI OCR page only) | 5.0.5 | Apache-2.0 (verify before distribution) | `https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/` |
| Transformers.js / Xenova models (AI pages only) | 2.17.2 | Apache-2.0 library; model licences vary | `https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2` |

The MIT/Apache-2.0 libraries are compatible with APOS. The lack of local copies,
lockfile, and audited model licences is the problem.

## Analytics and network behaviour

Every page includes:

```html
<script data-goatcounter="https://parchpdf.goatcounter.com/count"
        async src="//gc.zgo.at/count.js"></script>
```

This is a third-party analytics beacon. The upstream project describes its
document processing as client-side, and the documents are not uploaded by the
core tools, but the beacon still contacts GoatCounter. The AI pages additionally
download large models from jsDelivr and may contact model hosts.

APOS's local static server (`scripts/development/static-server.mjs`) sends a
Content-Security-Policy that blocks `gc.zgo.at` while allowing the CDN libraries
needed by the core tools. This is a **deployment control**, not a change to the
upstream source.

## Security observations

1. The Protect tool implements PDF Standard Security Handler revision 3 with
   128-bit RC4. RC4 is legacy and cryptographically weak; do not present it as
   modern encryption.
2. The Unlock tool re-renders pages through PDF.js and rebuilds them as images.
   Text, links, form fields, and bookmarks are lost. This is documented in the
   page itself.
3. Medium/heavy Compress modes also rasterize pages, losing text and links.
4. No Subresource Integrity is present on every external script (some pages have
   it for PDF.js; others do not).
5. The lack of a build step means no reproducible dependency resolution.

## Verdict

**Review required.** The project licence is MIT and the core libraries are
permissive, but Parchment is not a self-contained or privacy-clean dependency:
it needs public CDNs at runtime and ships an analytics beacon. Do not copy its
HTML/tool code into APOS until the libraries are mirrored locally, the beacon is
removed, and the AI model licences are reviewed.

## Evidence

- Browser test of four operations: `docs/verification/parchment-browser-results.json`
- Analytics block verification: run `npm run verify:browser` after restarting Parchment.
- Source inspection: `acquisitions/parchment/*.html`, `acquisitions/parchment/js/common.js`.
