import { GlobalWorkerOptions, getDocument, OPS, Util } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// One PDF.js worker configuration for all APOS PDF rendering surfaces.
GlobalWorkerOptions.workerSrc = workerUrl;

export { getDocument, OPS, Util };
export type { PDFDocumentProxy } from "pdfjs-dist";
