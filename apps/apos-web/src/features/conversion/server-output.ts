import type { LocalServiceResult } from "@/core/conversion/server-client";
import type { ConversionOutput } from "@/core/conversion/conversion-types";

export function localResultToOutput(
  result: LocalServiceResult,
): ConversionOutput {
  return {
    name: result.output.name,
    mimeType: result.output.mimeType,
    size: result.output.size,
    blob: result.output.blob,
    objectUrl: result.output.objectUrl,
  };
}
