import type { ConversionWarning } from "@/core/conversion/conversion-types";

export type PageMarkerMode = "comments" | "visible" | "none";
export type HeaderFooterMode = "preserve" | "flag";
export type MarkdownConfidence = "high" | "medium" | "low";

export interface PdfMarkdownOptions {
  /** 1-based page numbers in source order. Empty means all pages. */
  pages: number[];
  detectHeadings: boolean;
  pageMarkerMode: PageMarkerMode;
  detectTables: boolean;
  preserveLinks: boolean;
  includeImageReferences: boolean;
  headerFooterMode: HeaderFooterMode;
}

export interface PdfMarkdownProgress {
  phase: "preparing" | "processing" | "finalizing";
  percent: number;
  message: string;
}

export interface PdfTextItem {
  page: number;
  text: string;
  /** Viewport-normalized x of the text origin. */
  x: number;
  /** Viewport-normalized baseline y. */
  y: number;
  width: number;
  height: number;
  fontName: string;
  direction: string;
  /** True when the item's embedded font resolves to a bold weight. */
  bold?: boolean;
}

/** A styled fragment of a text block, in reading order. */
export interface PdfTextRun {
  text: string;
  /** Target URL when a link annotation covers this fragment. */
  url?: string;
  /** True when the fragment's font resolves to a bold weight. */
  bold?: boolean;
}

export interface PdfLinkAnnotation {
  page: number;
  url: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PdfImageReference {
  page: number;
  index: number;
  width?: number;
  height?: number;
  /** Placed rect on the page (top-down coordinates), when recoverable. */
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  /** Extracted pixels as a PNG data URL, when image export succeeded. */
  dataUrl?: string;
}

export interface PdfLine {
  page: number;
  y: number;
  x0: number;
  x1: number;
  text: string;
  items: PdfTextItem[];
  fontSize: number;
  column: number;
}

export interface PdfTable {
  page: number;
  rows: string[][];
  header: boolean;
  top: number;
  bottom: number;
  x0: number;
  x1: number;
  confidence: "high" | "medium";
}

export interface PdfPageModel {
  pageNumber: number;
  width: number;
  height: number;
  rotation: number;
  items: PdfTextItem[];
  lines: PdfLine[];
  links: PdfLinkAnnotation[];
  images: PdfImageReference[];
}

export interface PdfTableBlock {
  kind: "table";
  page: number;
  order: number;
  table: PdfTable;
  confidence: MarkdownConfidence;
}

export interface PdfTextBlock {
  kind: "heading" | "paragraph" | "list";
  page: number;
  order: number;
  text: string;
  level?: 1 | 2 | 3;
  ordered?: boolean;
  depth?: number;
  marker?: string;
  confidence: MarkdownConfidence;
  isHeaderFooter?: boolean;
  linkUrl?: string;
  /**
   * Styled fragments in reading order (links and bold runs). Optional and
   * purely additive: block.text stays the canonical plain-text rendering.
   */
  runs?: PdfTextRun[];
}

export interface PdfImageBlock {
  kind: "image";
  page: number;
  order: number;
  image: PdfImageReference;
  confidence: MarkdownConfidence;
}

export type PdfMarkdownBlock = PdfTextBlock | PdfTableBlock | PdfImageBlock;

export interface PdfPageMapEntry {
  page: number;
  blocks: number;
  characters: number;
  empty: boolean;
  tables: number;
  images: number;
  columns: number;
}

export interface PdfMarkdownResult {
  markdown: string;
  bytes: Uint8Array;
  name: string;
  mimeType: "text/markdown";
  pageCount: number;
  selectedPages: number[];
  emptyPages: number[];
  warnings: ConversionWarning[];
  summary: Record<string, unknown>;
  pageMap: PdfPageMapEntry[];
}

export interface PdfExtractionResult {
  pageCount: number;
  pages: PdfPageModel[];
  warnings: ConversionWarning[];
}
