import type { LocalServiceResult } from "@/core/conversion/server-client";
import type { OfficeConversionResult } from "@/core/conversion/useConversion";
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

/** Output descriptor for either the service result or the browser result. */
export function officeResultToOutput(
  result: OfficeConversionResult,
): ConversionOutput {
  // Service results carry a narrow output type; batch results add the
  // per-file list and the combined archive.
  const output = result.output as ConversionOutput;
  return {
    name: output.name,
    mimeType: output.mimeType,
    size: output.size,
    blob: output.blob,
    objectUrl: output.objectUrl,
    bytes: output.bytes,
    // Batch results expose per-file downloads and the combined archive.
    files: output.files,
    archive: output.archive,
    previews: output.previews,
  };
}
