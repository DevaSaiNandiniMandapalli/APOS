export type OfficeTarget = "word-to-pdf" | "excel-to-pdf" | "powerpoint-to-pdf";

export interface OfficeOutput {
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  objectUrl: string;
}

export interface OfficeWarning {
  code: string;
  message: string;
}

export interface OfficeResult {
  target: OfficeTarget;
  mode: "local-service";
  output: OfficeOutput;
  warnings: OfficeWarning[];
  summary: Record<string, unknown>;
  durationMs: number;
  serverDurationMs: number;
}

export interface OfficeProgress {
  phase: "preparing" | "uploading" | "processing" | "finalizing";
  percent: number;
  message: string;
}

export interface WordRenderOptions {
  include_images: boolean;
  include_tables: boolean;
}

export interface WorkbookRenderOptions {
  [key: string]: never;
}

export interface DeckRenderOptions {
  [key: string]: never;
}
