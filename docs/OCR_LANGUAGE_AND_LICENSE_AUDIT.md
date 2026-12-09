# OCR Language and License Audit

**Date:** 22 November 2026
**Scope:** Browser-local OCR assets bundled with APOS Phase 6.

---

## 1. Bundled runtime packages

| Package | Installed version | License | Redistribution |
| --- | --- | --- | --- |
| tesseract.js | 7.0.0 | Apache-2.0 | Permitted with notice |
| tesseract.js-core | 7.0.0 | Apache-2.0 | Permitted with notice |
| @tesseract.js-data/eng | 1.0.0 | MIT package metadata | Permitted with notice |
| pdf-lib | 1.17.1 | MIT | Permitted with notice |
| pdfjs-dist | 6.5.438 | Apache-2.0 | Permitted with notice |

All are permissive licenses compatible with APOS's no-GPL/AGPL engine policy.
No commercial OCR API or remote language service is used.

---

## 2. Language data

Bundled file:

```text
apps/apos-web/public/tesseract/eng.traineddata.gz
Size: 2,952,873 bytes
Source package: @tesseract.js-data/eng 1.0.0
Directory in package: 4.0.0_best_int
```

The package is published under the MIT license. Its traineddata is derived
from Tesseract's `tessdata_best` data, which is distributed under the
Apache-2.0 license. Attribution to the Tesseract project and the
`tesseract.js-data` package is retained in this audit and the engine
documentation.

The `_int` variant uses integer LSTM weights, reducing model size while
remaining compatible with the LSTM-only WASM core.

---

## 3. Bundled OCR executables/assets

| File | Size | Purpose |
| --- | ---: | --- |
| `public/tesseract/worker.min.js` | 111,307 bytes | Tesseract.js browser worker |
| `public/tesseract/core.js` | 3,899,472 bytes | SIMD LSTM WASM core (embedded WASM) |
| `public/tesseract/eng.traineddata.gz` | 2,952,873 bytes | English recognition model |

`core.js` is a byte-identical copy of
`node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js` (verified by
SHA-256 during Phase 6).

---

## 4. Runtime loading policy

- `workerPath`, `corePath` and `langPath` are explicit local paths.
- The default Tesseract.js CDN URLs are not used.
- `cacheMethod: "none"` prevents language data from being written to browser
  cache/IndexedDB by the OCR engine.
- No language detection or language download occurs at runtime.
- Only English (`eng`) is registered.

---

## 5. License obligations

APOS must preserve the upstream license texts and notices for the Apache-2.0
and MIT components when distributing a production build. The repository retains
the package license files under `node_modules` in development; a production
distribution should include an attribution/notice file. No source code from
the upstream projects was copied into APOS beyond the permitted bundled assets.

---

## 6. Languages not included

Additional Tesseract language packs are not bundled. Adding one requires:

1. Pinning the language package version.
2. Auditing its license and provenance.
3. Copying its traineddata to `public/tesseract/`.
4. Registering it in `language-registry.ts`.
5. Adding OCR recognition tests in that language.

Until then, OCR is English-only and explicitly reports that limitation.
