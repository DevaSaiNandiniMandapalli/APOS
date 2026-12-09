import { useCallback, useState } from "react";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import {
  inspectSelectedPdf,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";

export function useServerPdfFile() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ConversionError | null>(null);

  const addFiles = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
        throw new ConversionError(
          "file-too-large",
          "This PDF is larger than the 50 MB local-service limit.",
        );
      }
      const inspected = await inspectSelectedPdf(file);
      if (inspected.pageCount > CONVERSION_LIMITS.localServiceMaxPages) {
        throw new ConversionError(
          "page-limit",
          `This PDF has ${inspected.pageCount} pages. The local-service conversion limit is ${CONVERSION_LIMITS.localServiceMaxPages} pages.`,
        );
      }
      setSelected(inspected);
    } catch (cause) {
      setError(toConversionError(cause));
      setSelected(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    setSelected(null);
    setError(null);
  }, []);

  return { selected, addFiles, clear, loading, error, setError };
}
