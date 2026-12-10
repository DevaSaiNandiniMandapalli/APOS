import type { PageRotation } from "./pdf-geometry";

export type EditorFontId = "helvetica" | "times" | "courier";
export type EditorAlignment = "left" | "center" | "right";
export type WatermarkPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "middle-left"
  | "center"
  | "middle-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface TextOverlay {
  id: string;
  pageIndex: number;
  /** Display-space top-left coordinates in PDF points. */
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  font: EditorFontId;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  align: EditorAlignment;
  bold: boolean;
  italic: boolean;
  lineHeight: number;
  /**
   * Opaque background colour painted over the overlay rectangle before the
   * text is drawn. Used by click-to-edit to visually hide the original text
   * it replaces. When set, empty text is allowed (pure text removal).
   */
  cover?: string;
  /** Stable id of the source text line when the overlay edits existing text. */
  lineId?: string;
}

export interface WatermarkTextOptions {
  kind: "text";
  pages: number[];
  text: string;
  font: EditorFontId;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  position: WatermarkPosition;
  margin: number;
  tiled: boolean;
  tileSpacing: number;
  align: EditorAlignment;
}

export interface WatermarkImageOptions {
  kind: "image";
  pages: number[];
  imageBytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg";
  imageWidth: number;
  imageHeight: number;
  maintainAspect: boolean;
  opacity: number;
  rotation: number;
  position: WatermarkPosition;
  margin: number;
}

export type WatermarkOptions = WatermarkTextOptions | WatermarkImageOptions;

export type PageNumberFormat = "current" | "current-total" | "custom";

export interface PageNumberOptions {
  /** 0-based page indices in ascending order. */
  pages: number[];
  startNumber: number;
  offset: number;
  prefix: string;
  suffix: string;
  format: PageNumberFormat;
  customFormat: string;
  font: EditorFontId;
  fontSize: number;
  color: string;
  opacity: number;
  align: EditorAlignment;
  position:
    | "top-left"
    | "top-center"
    | "top-right"
    | "bottom-left"
    | "bottom-center"
    | "bottom-right";
  margin: number;
  totalPages: number;
}

export interface ReorderEntry {
  sourceIndex: number;
  /** Additional rotation on top of the source page rotation. */
  rotation: number;
}

export interface ReorderOptions {
  order: ReorderEntry[];
}

export type NupPaper = "A4" | "A3" | "LETTER" | "LEGAL" | "CUSTOM";

export interface NupOptions {
  pagesPerSheet: 2 | 4 | 6 | 8 | 9 | 16;
  paper: NupPaper;
  orientation: "portrait" | "landscape";
  customWidth: number;
  customHeight: number;
  columns: number;
  rows: number;
  order: "row" | "column";
  margin: number;
  gutter: number;
  scaling: "contain" | "stretch";
  background: string;
}

export interface CropOptions {
  /** 0-based selected page indices; empty means all pages. */
  pages: number[];
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PageSizeSnapshot {
  pageIndex: number;
  width: number;
  height: number;
  rotation: PageRotation;
  displayWidth: number;
  displayHeight: number;
}
