import { useCallback, useRef, useState } from "react";
import type {
  ProcessingOperation,
  ProcessingResult,
} from "@/core/engine/engine-adapter";
import type { ProcessingProgress } from "@/core/engine/processing-progress";
import {
  ProcessingError,
  toProcessingError,
} from "@/core/engine/processing-errors";
import type { PdfBytesInput } from "@/core/pdf/pdf-processor";
import { PdfWorkerClient } from "@/core/workers/pdf-worker-client";

export function usePdfJob() {
  const clientRef = useRef<PdfWorkerClient | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  const [error, setError] = useState<ProcessingError | null>(null);
  const [result, setResult] = useState<ProcessingResult | null>(null);

  const run = useCallback(
    async (
      operation: ProcessingOperation,
      files: PdfBytesInput[],
      options: unknown,
    ) => {
      setRunning(true);
      setError(null);
      setResult(null);
      setProgress({
        phase: "validating",
        percent: 0,
        current: 0,
        total: files.length,
        message: "Preparing the PDF…",
      });

      const client = new PdfWorkerClient();
      clientRef.current = client;
      try {
        const next = await client.run({
          operation,
          files,
          options,
          onProgress: setProgress,
        });
        setResult(next);
        setProgress({
          phase: "finishing",
          percent: 100,
          current: next.files.length,
          total: next.files.length,
          message: "Done",
        });
      } catch (cause) {
        setError(toProcessingError(cause));
      } finally {
        setRunning(false);
        clientRef.current = null;
      }
    },
    [],
  );

  const cancel = useCallback(() => {
    clientRef.current?.cancel();
  }, []);

  const reset = useCallback(() => {
    setProgress(null);
    setError(null);
    setResult(null);
  }, []);

  return { run, cancel, reset, running, progress, error, result };
}
