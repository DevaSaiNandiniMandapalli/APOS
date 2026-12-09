import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import { serviceApiUrl } from "@/lib/service-base";

export interface PdfInspectionResult {
  mode: "local-service";
  inspection: Record<string, unknown>;
  warnings: ConversionWarning[];
  durationMs: number;
}

export async function inspectPdfOnLocalService(
  file: File,
  signal?: AbortSignal,
): Promise<PdfInspectionResult> {
  const form = new FormData();
  form.append("file", file, file.name);
  let response: Response;
  try {
    response = await fetch(serviceApiUrl("/api/inspect/pdf"), {
      method: "POST",
      body: form,
      signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch (cause) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Inspection was cancelled.");
    }
    throw new ConversionError(
      "service-unavailable",
      "The local APOS inspection service is not running.",
      "Start it with `npm run dev:api`, then retry.",
    );
  }
  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    const detail = (payload as { detail?: unknown } | null)?.detail;
    if (detail && typeof detail === "object") {
      const record = detail as {
        code?: string;
        message?: string;
        warnings?: ConversionWarning[];
      };
      throw new ConversionError(
        record.code ?? "inspection-failed",
        record.message ?? "The local inspection service rejected the PDF.",
        undefined,
        Array.isArray(record.warnings) ? record.warnings : [],
      );
    }
    throw toConversionError(
      new Error(`Inspection failed with HTTP ${response.status}.`),
    );
  }
  return (await response.json()) as PdfInspectionResult;
}
