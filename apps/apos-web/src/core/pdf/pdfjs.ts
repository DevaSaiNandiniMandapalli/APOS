import { GlobalWorkerOptions, getDocument, OPS } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// One PDF.js worker configuration for all APOS PDF rendering surfaces.
GlobalWorkerOptions.workerSrc = workerUrl;

export { getDocument, OPS };
export type { PDFDocumentProxy } from "pdfjs-dist";
