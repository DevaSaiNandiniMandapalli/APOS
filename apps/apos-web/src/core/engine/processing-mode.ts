import type { ProcessingMode } from "./engine-adapter";

export const DEFAULT_PROCESSING_MODE: ProcessingMode = "browser";

export function processingModeLabel(mode: ProcessingMode): string {
  return mode === "browser" ? "Runs in your browser" : "Local server";
}

export function assertBrowserOnly(mode: ProcessingMode): void {
  if (mode !== "browser") {
    throw new Error(
      "APOS Phase 3 only enables browser-local processing. No server fallback is configured.",
    );
  }
}
