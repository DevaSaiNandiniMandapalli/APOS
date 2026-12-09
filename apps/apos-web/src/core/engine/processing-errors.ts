export type ProcessingErrorCode =
  | "invalid-extension"
  | "invalid-signature"
  | "empty-file"
  | "file-too-large"
  | "total-too-large"
  | "too-many-files"
  | "invalid-pdf"
  | "encrypted-pdf"
  | "page-limit"
  | "invalid-page-range"
  | "no-pages"
  | "no-output"
  | "invalid-options"
  | "unsupported-character"
  | "no-overlays"
  | "no-images"
  | "worker-failed"
  | "cancelled"
  | "unknown";

export class ProcessingError extends Error {
  readonly code: ProcessingErrorCode;
  readonly detail?: string;

  constructor(code: ProcessingErrorCode, message: string, detail?: string) {
    super(message);
    this.name = "ProcessingError";
    this.code = code;
    this.detail = detail;
  }
}

export function toProcessingError(
  error: unknown,
  fallback: ProcessingErrorCode = "unknown",
): ProcessingError {
  if (error instanceof ProcessingError) return error;
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes("encrypt") || message.includes("password")) {
      return new ProcessingError(
        "encrypted-pdf",
        "This PDF is password-protected. APOS cannot open it without the password.",
        error.message,
      );
    }
    return new ProcessingError(
      fallback,
      "The PDF could not be processed safely.",
      error.message,
    );
  }
  return new ProcessingError(
    fallback,
    "The PDF could not be processed safely.",
    String(error),
  );
}
