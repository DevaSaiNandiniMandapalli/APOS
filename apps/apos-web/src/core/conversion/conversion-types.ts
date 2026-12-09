/** Shared APOS conversion contracts. */

export type ConversionTarget =
  | "pdf-to-word"
  | "pdf-to-excel"
  | "pdf-to-powerpoint"
  | "pdf-to-images"
  | "images-to-pdf"
  | "office-to-pdf"
  | "markdown-to-pdf";

export type ConversionMode = "browser" | "local-service";

export type ConversionStatus =
  | "idle"
  | "preparing"
  | "uploading"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export type ConversionPhase =
  | "preparing"
  | "uploading"
  | "processing"
  | "finalizing"
  | "completed"
  | "cancelled";

export interface ConversionProgress {
  phase: ConversionPhase;
  /** 0–100, driven by actual upload/render progress or explicit stages. */
  percent: number;
  message: string;
}

export interface ConversionWarning {
  code: string;
  message: string;
}

export type ConversionSummaryValue =
  | string
  | number
  | boolean
  | string[]
  | number[];

export type ConversionSummary = Record<string, ConversionSummaryValue>;

export interface ConversionOutput {
  name: string;
  mimeType: string;
  size: number;
  bytes?: Uint8Array;
  blob?: Blob;
  /** Browser object URL; must be revoked when the job is reset. */
  objectUrl?: string;
  /** Preview object URLs for rendered images. */
  previews?: Array<{ name: string; url: string; pageNumber: number }>;
  /** Multiple output files (for example rendered images). */
  files?: Array<{ name: string; mimeType: string; bytes: Uint8Array; size: number }>;
  archive?: {
    name: string;
    mimeType: string;
    bytes: Uint8Array;
    size: number;
  };
}

export interface ConversionJobResult {
  target: ConversionTarget;
  mode: ConversionMode;
  output: ConversionOutput;
  warnings: ConversionWarning[];
  summary: ConversionSummary;
  durationMs: number;
}

export interface ConversionEngineManifest {
  id: string;
  target: ConversionTarget;
  name: string;
  version: string;
  license: string;
  mode: ConversionMode;
  status: "available" | "conditional";
  engine: string;
  inputFormats: string[];
  outputFormats: string[];
  limitations: string[];
  testStatus: "verified" | "conditional" | "pending";
}

export interface ServerConversionResponse {
  jobId: string;
  status: "completed";
  mode: "local-service";
  output: {
    name: string;
    mimeType: string;
    size: number;
  };
  downloadUrl: string;
  expiresInSeconds: number;
  durationMs: number;
  warnings: ConversionWarning[];
  summary: ConversionSummary;
  engine: {
    id: string;
    mode: "local-service";
  };
}

export interface ConversionCapability {
  id: ConversionTarget;
  name: string;
  available: boolean;
  mode: ConversionMode;
  engine: string;
  license: string;
  status?: "conditional";
  reason?: string | null;
  limitations: string[];
}

export interface ConversionCapabilities {
  service: string;
  version: string;
  mode: "local-service";
  limits: {
    maxFileBytes: number;
    maxPages: number;
    maxOfficeBytes: number;
    timeoutSeconds: number;
    jobTtlSeconds: number;
  };
  engines: ConversionCapability[];
  office: {
    id: string;
    name: string;
    available: boolean;
    detected: boolean;
    enabled: boolean;
    reason: string | null;
    license: string;
    formats: string[];
    limitations: string[];
  };
}
