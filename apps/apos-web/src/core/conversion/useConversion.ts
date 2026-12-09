import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConversionError,
  toConversionError,
} from "./conversion-errors";
import {
  convertOnLocalService,
  fetchConversionCapabilities,
  type LocalServiceResult,
} from "./server-client";
import type {
  ConversionCapabilities,
  ConversionProgress,
} from "./conversion-types";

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
        message: "Preparing the local service request…",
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
