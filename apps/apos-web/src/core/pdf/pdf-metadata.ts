export interface PdfInspectFileInput {
  name: string;
  bytes: Uint8Array;
  size: number;
}

export type { MetadataField, MetadataState, PdfInspection, PdfPageDimension } from "./pdf-inspector";
