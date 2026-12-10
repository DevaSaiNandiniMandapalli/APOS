import { useCallback, useState } from "react";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import {
  inspectSelectedPdf,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";

const MAX_FILES = 20;

/**
 * Multi-file selection for the Office conversion tools: every file is
 * inspected locally (page count, version) before it joins the batch.
 */
export function useOfficeFiles() {
  const [files, setFiles] = useState<SelectedPdf[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ConversionError | null>(null);

  const addFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return;
      setError(null);
      setLoading(true);
      try {
        const inspected: SelectedPdf[] = [];
        for (const file of incoming) {
          if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
            throw new ConversionError(
              "file-too-large",
              `${file.name} is larger than the 50 MB limit.`,
            );
          }
          const item = await inspectSelectedPdf(file);
          if (item.pageCount > CONVERSION_LIMITS.localServiceMaxPages) {
            throw new ConversionError(
              "page-limit",
              `${file.name} has ${item.pageCount} pages. The limit is ${CONVERSION_LIMITS.localServiceMaxPages} pages per file.`,
            );
          }
          inspected.push(item);
        }
        setFiles((current) => {
          const merged = [...current];
          for (const item of inspected) {
            const duplicate = merged.some(
              (existing) =>
                existing.name === item.name && existing.size === item.size,
            );
            if (!duplicate && merged.length < MAX_FILES) merged.push(item);
          }
          return merged;
        });
      } catch (cause) {
        setError(toConversionError(cause));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const remove = useCallback((id: string) => {
    setFiles((current) => current.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => {
    setFiles([]);
    setError(null);
  }, []);

  return { files, addFiles, remove, clear, loading, error, setError };
}
