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
  mode: "browser";
  output: OfficeOutput;
  warnings: OfficeWarning[];
  summary: Record<string, unknown>;
  durationMs: number;
}

export interface OfficeProgress {
  phase: "preparing" | "processing" | "finalizing";
  percent: number;
  message: string;
}

export interface WordRenderOptions {
  includeImages: boolean;
  includeTables: boolean;
}

export interface WorkbookRenderOptions {
  repeatHeaderRow: boolean;
}

export interface DeckRenderOptions {
  [key: string]: never;
}
