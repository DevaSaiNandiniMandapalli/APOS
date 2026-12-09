import type { ProcessingProgress } from "./processing-progress";

export type ProcessingMode = "browser" | "server";

export type ProcessingOperation =
  | "merge"
  | "split"
  | "rotate"
  | "extract"
  | "text-overlay"
  | "watermark"
  | "add-page-numbers"
  | "reorder"
  | "nup"
  | "crop"
  | "delete-pages"
  | "duplicate-pages"
  | "add-blank-pages"
  | "compress-pdf"
  | "fill-form"
  | "create-form"
  | "edit-form";

export interface ProcessedFile {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

export interface ProcessedArchive {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

export interface ProcessingResult {
  files: ProcessedFile[];
  archive?: ProcessedArchive;
  /** Optional operation-specific metrics for the result UI. */
  summary?: Record<string, unknown>;
}

export interface EngineManifest {
  id: string;
  name: string;
  version: string;
  license: string;
  mode: ProcessingMode;
  operations: ProcessingOperation[];
  supportedInputFormats: string[];
  maxFileBytes: number;
  maxTotalBytes: number;
  maxPagesPerFile: number;
  knownLimitations: string[];
}

export interface EngineAdapter {
  manifest: EngineManifest;
  supports(operation: ProcessingOperation): boolean;
}

export type ProgressListener = (progress: ProcessingProgress) => void;
