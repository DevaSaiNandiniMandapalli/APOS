import { validatePdfFile } from "../files/file-validator";
import { inspectPdfBytes, type PdfInspection } from "./pdf-inspector";
import type { PdfBytesInput } from "./pdf-processor";

export interface SelectedPdf {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
  dimensions: string[];
  pdfVersion: string;
  inspection: PdfInspection;
}

export async function inspectSelectedPdf(file: File): Promise<SelectedPdf> {
  const input = await validatePdfFile(file);
  const inspection = await inspectPdfBytes(
    input.bytes,
    file.name,
    file.size,
  );
  return {
    id: crypto.randomUUID(),
    file,
    name: file.name,
    size: file.size,
    pageCount: inspection.pageCount,
    dimensions: inspection.dimensions,
    pdfVersion: inspection.pdfVersion,
    inspection,
  };
}

export async function toProcessingInput(
  selected: SelectedPdf,
): Promise<PdfBytesInput> {
  const input = await validatePdfFile(selected.file);
  return { name: selected.name, bytes: input.bytes, size: input.size };
}
