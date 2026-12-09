import { useEffect, useState } from "react";
import {
  renderPdfThumbnails,
  type PdfThumbnailData,
} from "@/core/pdf/pdf-thumbnails";
import { PROCESSING_LIMITS } from "@/core/engine/processing-limits";

export function usePdfThumbnails(file: File | null, maxPages = PROCESSING_LIMITS.maxThumbnails) {
  const [thumbnails, setThumbnails] = useState<PdfThumbnailData[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setThumbnails([]);
      setPageCount(0);
      setStatus("idle");
      setError(null);
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    setError(null);
    setThumbnails([]);
    void renderPdfThumbnails(file, maxPages, {
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        setPageCount(result.pageCount);
        setThumbnails(result.thumbnails);
        setStatus("ready");
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setStatus("error");
      });
    return () => controller.abort();
  }, [file, maxPages]);

  return { thumbnails, pageCount, status, error };
}
