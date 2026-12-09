import { PROCESSING_LIMITS } from "./processing-limits";
import type { EngineAdapter, EngineManifest, ProcessingOperation } from "./engine-adapter";

export const BROWSER_PDF_ENGINE: EngineManifest = {
  id: "apos-browser-pdf",
  name: "APOS Browser PDF Engine",
  version: "1.0.0",
  license: "MIT (pdf-lib) + Apache-2.0 (PDF.js)",
  mode: "browser",
  operations: [
    "merge",
    "split",
    "rotate",
    "extract",
    "text-overlay",
    "watermark",
    "add-page-numbers",
    "reorder",
    "nup",
    "crop",
  ],
  supportedInputFormats: ["application/pdf"],
  maxFileBytes: PROCESSING_LIMITS.maxFileBytes,
  maxTotalBytes: PROCESSING_LIMITS.maxTotalBytes,
  maxPagesPerFile: PROCESSING_LIMITS.maxPagesPerFile,
  knownLimitations: [
    "PDFs are processed in this tab; the source stays on this device.",
    "Password-protected PDFs are not opened in this phase.",
    "Preview thumbnails are capped; processing can still use all pages.",
    "Very large files may exceed browser memory; limits are enforced before processing.",
    "Text editing is overlay-based; original embedded text is not replaced.",
    "Standard fonts support WinAnsi/Latin characters only.",
  ],
};

const adapters: EngineAdapter[] = [
  {
    manifest: BROWSER_PDF_ENGINE,
    supports(operation: ProcessingOperation) {
      return BROWSER_PDF_ENGINE.operations.includes(operation);
    },
  },
];

export function getEngineForOperation(
  operation: ProcessingOperation,
): EngineAdapter {
  const adapter = adapters.find((item) => item.supports(operation));
  if (!adapter) {
    throw new Error(`No APOS engine is registered for operation: ${operation}`);
  }
  return adapter;
}

export function listEngines(): EngineManifest[] {
  return adapters.map((adapter) => adapter.manifest);
}
