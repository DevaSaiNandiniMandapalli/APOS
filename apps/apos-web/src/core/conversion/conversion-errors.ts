import type { ConversionWarning } from "./conversion-types";

export class ConversionError extends Error {
  readonly code: string;
  readonly detail?: string;
  readonly warnings: ConversionWarning[];

  constructor(
    code: string,
    message: string,
    detail?: string,
    warnings: ConversionWarning[] = [],
  ) {
    super(message);
    this.name = "ConversionError";
    this.code = code;
    this.detail = detail;
    this.warnings = warnings;
  }
}

export function toConversionError(error: unknown): ConversionError {
  if (error instanceof ConversionError) return error;
  if (error instanceof DOMException && error.name === "AbortError") {
    return new ConversionError("cancelled", "Conversion was cancelled.");
  }
  if (error instanceof Error) {
    return new ConversionError(
      "conversion-failed",
      "The conversion could not be completed.",
      error.message,
    );
  }
  return new ConversionError(
    "conversion-failed",
    "The conversion could not be completed.",
    String(error),
  );
}
