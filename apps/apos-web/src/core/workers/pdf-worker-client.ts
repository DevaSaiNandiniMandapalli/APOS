import type {
  ProcessingOperation,
  ProcessingResult,
  ProgressListener,
} from "../engine/engine-adapter";
import type { PdfBytesInput } from "../pdf/pdf-processor";
import { ProcessingError } from "../engine/processing-errors";
import { PROCESSING_LIMITS } from "../engine/processing-limits";
import type { WorkerRequest, WorkerResponse } from "../engine/worker-types";

interface RunOptions {
  operation: ProcessingOperation;
  files: PdfBytesInput[];
  options: unknown;
  onProgress?: ProgressListener;
}

/**
 * One worker per job. Terminating it is the cancellation mechanism; the next
 * job starts cleanly and no cancelled state leaks into the UI.
 */
export class PdfWorkerClient {
  private worker: Worker | null = null;
  private rejectCurrent: ((error: Error) => void) | null = null;

  async run({
    operation,
    files,
    options,
    onProgress,
  }: RunOptions): Promise<ProcessingResult> {
    if (this.worker) {
      throw new ProcessingError(
        "worker-failed",
        "A PDF operation is already running.",
      );
    }

    const id = crypto.randomUUID();
    const worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker = worker;

    return new Promise<ProcessingResult>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error, result?: ProcessingResult) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        worker.terminate();
        this.worker = null;
        this.rejectCurrent = null;
        if (error) reject(error);
        else if (result) resolve(result);
      };

      this.rejectCurrent = (error) => finish(error);

      const timeout = window.setTimeout(() => {
        finish(
          new ProcessingError(
            "worker-failed",
            "The PDF operation took too long and was stopped.",
            `Timeout after ${PROCESSING_LIMITS.workerTimeoutMs / 1000}s.`,
          ),
        );
      }, PROCESSING_LIMITS.workerTimeoutMs);

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        if (message.id !== id) return;
        if (message.type === "progress") {
          onProgress?.(message.progress);
          return;
        }
        if (message.type === "result") {
          finish(undefined, message.result);
          return;
        }
        finish(
          new ProcessingError(
            message.error.code,
            message.error.message,
            message.error.detail,
          ),
        );
      };

      worker.onerror = (event) => {
        finish(
          new ProcessingError(
            "worker-failed",
            "The browser PDF worker stopped unexpectedly.",
            event.message,
          ),
        );
      };

      const transfer: ArrayBuffer[] = [];
      const workerFiles = files.map((file) => {
        const copy = file.bytes.slice();
        transfer.push(copy.buffer);
        return {
          name: file.name,
          bytes: copy.buffer,
          size: file.size ?? file.bytes.byteLength,
        };
      });

      const request: WorkerRequest = { id, operation, files: workerFiles, options };
      worker.postMessage(request, transfer);
    });
  }

  cancel(): void {
    if (!this.worker) return;
    this.rejectCurrent?.(
      new ProcessingError(
        "cancelled",
        "Processing was cancelled. The original file is unchanged.",
      ),
    );
  }
}
