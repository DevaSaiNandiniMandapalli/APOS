import {
  hasPdfSignature,
  isPdfExtension,
  isPdfMime,
} from "./file-types";
import { ProcessingError } from "../engine/processing-errors";
import { PROCESSING_LIMITS, formatBytes } from "../engine/processing-limits";

export interface PdfFileInput {
  file: File;
  name: string;
  size: number;
  bytes: Uint8Array;
}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function validatePdfFile(
  file: File,
  maxBytes = PROCESSING_LIMITS.maxFileBytes,
): Promise<PdfFileInput> {
  if (!isPdfExtension(file.name) || !isPdfMime(file.type)) {
    throw new ProcessingError(
      "invalid-extension",
      `“${file.name}” is not a PDF file.`,
      "Choose a file ending in .pdf with the PDF content type.",
    );
  }
  if (file.size === 0) {
    throw new ProcessingError("empty-file", `“${file.name}” is empty.`);
  }
  if (file.size > maxBytes) {
    throw new ProcessingError(
      "file-too-large",
      `“${file.name}” is ${formatBytes(file.size)}. The limit is ${formatBytes(maxBytes)} per file.`,
    );
  }

  const bytes = await readFileBytes(file);
  if (!hasPdfSignature(bytes)) {
    throw new ProcessingError(
      "invalid-signature",
      `“${file.name}” does not contain a PDF signature.`,
      "The file may be renamed, corrupted, or not a PDF.",
    );
  }

  return { file, name: file.name, size: file.size, bytes };
}

export function validateTotalSize(files: Array<{ size: number }>): void {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > PROCESSING_LIMITS.maxTotalBytes) {
    throw new ProcessingError(
      "total-too-large",
      `The selected files total ${formatBytes(total)}. The limit is ${formatBytes(PROCESSING_LIMITS.maxTotalBytes)}.`,
    );
  }
}

export function validateCount(count: number, max: number, label: string): void {
  if (count > max) {
    throw new ProcessingError(
      "too-many-files",
      `Select at most ${max} ${label}.`,
      `You selected ${count}.`,
    );
  }
}
