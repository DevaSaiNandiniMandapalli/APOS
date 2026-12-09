import type { ProcessingOperation, ProcessingResult } from "./engine-adapter";
import type { ProcessingProgress } from "./processing-progress";
import type { ProcessingErrorCode } from "./processing-errors";

export interface WorkerFileInput {
  name: string;
  bytes: ArrayBuffer;
  size: number;
}

export interface WorkerRequest {
  id: string;
  operation: ProcessingOperation;
  files: WorkerFileInput[];
  options: unknown;
}

export type WorkerResponse =
  | { type: "progress"; id: string; progress: ProcessingProgress }
  | { type: "result"; id: string; result: ProcessingResult }
  | {
      type: "error";
      id: string;
      error: { code: ProcessingErrorCode; message: string; detail?: string };
    };
