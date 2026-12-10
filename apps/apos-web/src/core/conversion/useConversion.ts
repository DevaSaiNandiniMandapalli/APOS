import { useCallback, useEffect, useRef, useState } from "react";
import { zipSync, type Zippable } from "fflate";
import {
  ConversionError,
  toConversionError,
} from "./conversion-errors";
import {
  convertOnLocalService,
  fetchConversionCapabilities,
  type LocalServiceResult,
} from "./server-client";
import {
  runBrowserOfficeConversion,
  type BrowserOfficeResult,
  type OfficeBrowserTarget,
} from "./browser-office";
import type {
  ConversionCapabilities,
  ConversionOutput,
  ConversionProgress,
  ConversionTarget,
  ConversionWarning,
} from "./conversion-types";

export interface BatchOfficeResult {
  target: ConversionTarget;
  mode: "browser";
  output: ConversionOutput;
  warnings: ConversionWarning[];
  summary: Record<string, string | number | boolean>;
  durationMs: number;
}

export type OfficeConversionResult =
  | LocalServiceResult
  | BrowserOfficeResult
  | BatchOfficeResult;

interface BatchFileOutput {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  size: number;
}

function batchOutput(
  target: OfficeBrowserTarget,
  outputs: BatchFileOutput[],
  archive: { name: string; bytes: Uint8Array },
  durationMs: number,
  perFile: number,
): BatchOfficeResult {
  const zipBlob = new Blob([archive.bytes as BlobPart], {
    type: "application/zip",
  });
  const output: ConversionOutput = {
    name: archive.name,
    mimeType: "application/zip",
    size: zipBlob.size,
    blob: zipBlob,
    objectUrl: URL.createObjectURL(zipBlob),
    files: outputs.map((file) => ({
      name: file.name,
      mimeType: file.mimeType,
      bytes: file.bytes,
      size: file.size,
    })),
    archive: {
      name: archive.name,
      mimeType: "application/zip",
      bytes: archive.bytes,
      size: archive.bytes.byteLength,
    },
  };
  return {
    target,
    mode: "browser",
    output,
    warnings: [],
    summary: {
      filesProcessed: perFile,
      engine: "APOS conversion",
    },
    durationMs,
  };
}

export function useConversionCapabilities() {
  const [capabilities, setCapabilities] =
    useState<ConversionCapabilities | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [loading, setLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchConversionCapabilities(controller.signal);
      setCapabilities(next);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(toConversionError(cause));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => abortRef.current?.abort();
  }, [refresh]);

  return { capabilities, error, loading, refresh };
}

export function useServerConversion() {
  const [result, setResult] = useState<LocalServiceResult | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const run = useCallback(
    async (
      target: Parameters<typeof convertOnLocalService>[0],
      file: File,
      options: Record<string, unknown>,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setRunning(true);
      setError(null);
      setResult(null);
      setProgress({
        phase: "preparing",
        percent: 0,
        message: "Preparing the conversion request…",
      });
      try {
        const next = await convertOnLocalService(target, file, options, {
          signal: controller.signal,
          onProgress: setProgress,
        });
        objectUrlRef.current = next.output.objectUrl;
        setResult(next);
      } catch (cause) {
        setError(toConversionError(cause));
      } finally {
        if (!controller.signal.aborted) setRunning(false);
      }
    },
    [],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress((current) =>
      current
        ? { ...current, phase: "cancelled", message: "Conversion cancelled." }
        : null,
    );
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setResult(null);
    setError(null);
    setProgress(null);
    setRunning(false);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    },
    [],
  );

  return { run, cancel, reset, running, progress, result, error };
}

/**
 * Conversion for the Office targets: uses the online service when it is
 * reachable (richer table/layout handling) and automatically falls back to
 * the in-browser engine when it is not - the button always works.
 */
export function useOfficeConversion() {
  const [result, setResult] = useState<OfficeConversionResult | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const track = useCallback((next: OfficeConversionResult) => {
    if ("objectUrl" in next.output && next.output.objectUrl) {
      objectUrlRef.current = next.output.objectUrl;
    }
    setResult(next);
  }, []);

  const run = useCallback(
    async (
      target: OfficeBrowserTarget,
      inputFiles: File[],
      options: Record<string, unknown>,
      serviceReady: boolean,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setRunning(true);
      setError(null);
      setResult(null);
      setProgress({
        phase: "preparing",
        percent: 2,
        message: "Starting the conversion…",
      });

      const convertOne = async (
        file: File,
        index: number,
        total: number,
      ): Promise<OfficeConversionResult> => {
        const label = total > 1 ? ` (${index + 1} of ${total})` : "";
        if (serviceReady) {
          try {
            setProgress({
              phase: "uploading",
              percent: 4 + Math.round((index / total) * 8),
              message: `Uploading${label} to the APOS conversion service…`,
            });
            const next = await convertOnLocalService(target, file, options, {
              signal: controller.signal,
              onProgress: (up) =>
                setProgress({
                  ...up,
                  message: up.message.replace("…", `${label}…`),
                }),
            });
            return next;
          } catch (cause) {
            if (controller.signal.aborted) {
              throw new ConversionError("cancelled", "Conversion cancelled.");
            }
            // Service unreachable or failed: fall back to the browser engine
            // instead of leaving the user with a dead end.
          }
        }
        const next = await runBrowserOfficeConversion(target, file, options, (
          browserProgress,
        ) => {
          if (!controller.signal.aborted) {
            setProgress({
              ...browserProgress,
              message: browserProgress.message.replace("…", `${label}…`),
            });
          }
        });
        return next;
      };

      try {
        if (inputFiles.length === 1) {
          const next = await convertOne(inputFiles[0], 0, 1);
          if (controller.signal.aborted) return;
          track(next);
          return;
        }

        const outputs: BatchFileOutput[] = [];
        const started = performance.now();
        for (let index = 0; index < inputFiles.length; index += 1) {
          if (controller.signal.aborted) return;
          const next = await convertOne(inputFiles[index], index, inputFiles.length);
          const bytes = new Uint8Array(
            await (next.output.blob as Blob).arrayBuffer(),
          );
          outputs.push({
            name: next.output.name,
            mimeType: next.output.mimeType,
            bytes,
            size: bytes.byteLength,
          });
        }
        if (controller.signal.aborted) return;
        const encoded: Zippable = {};
        for (const file of outputs) encoded[file.name] = file.bytes;
        const archiveBytes = zipSync(encoded, { level: 6 });
        track(
          batchOutput(
            target,
            outputs,
            {
              name: "apos-converted-files.zip",
              bytes: archiveBytes,
            },
            Math.round(performance.now() - started),
            outputs.length,
          ),
        );
      } catch (cause) {
        if (!controller.signal.aborted) setError(toConversionError(cause));
      } finally {
        if (!controller.signal.aborted) setRunning(false);
      }
    },
    [track],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress((current) =>
      current
        ? { ...current, phase: "cancelled", message: "Conversion cancelled." }
        : null,
    );
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setResult(null);
    setError(null);
    setProgress(null);
    setRunning(false);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    },
    [],
  );

  return { run, cancel, reset, running, progress, result, error };
}
