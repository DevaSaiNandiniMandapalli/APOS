import {
  GlobalWorkerOptions,
  getDocument as pdfjsGetDocument,
  OPS,
  Util,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// One PDF.js worker configuration for all APOS PDF rendering surfaces.
GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * Runtime data URLs for PDF.js (standard fonts, CMaps, wasm decoders).
 *
 * The assets are copied from node_modules into `public/pdfjs/` by
 * `scripts/copy-pdfjs-assets.mjs` (run via predev/prebuild). Without these,
 * PDFs that rely on the 14 standard fonts (everything produced by pdf-lib,
 * including APOS's own converters) make the worker fall back to
 * main-thread font substitutes, which can stall rendering indefinitely.
 */
const RUNTIME_ASSET_PARAMS = {
  cMapUrl: "/pdfjs/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  wasmUrl: "/pdfjs/wasm/",
} as const;

/** getDocument with APOS's runtime asset configuration pre-applied. */
export function getDocument(src: Parameters<typeof pdfjsGetDocument>[0]) {
  return pdfjsGetDocument({ ...RUNTIME_ASSET_PARAMS, ...src });
}

export { OPS, Util };
export type { PDFDocumentProxy } from "pdfjs-dist";
