import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFEmbeddedPage,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { loadPdfDocument, savePdfDocument } from "./pdf-loader";
import { ProcessingError } from "../engine/processing-errors";
import {
  PROCESSING_LIMITS,
} from "../engine/processing-limits";
import type {
  ProcessingResult,
  ProgressListener,
} from "../engine/engine-adapter";
import { progressPercent } from "../engine/processing-progress";
import { safeOutputName } from "../files/file-naming";
import {
  cropBoxFromDisplayInsets,
  displayPointToPdf,
  displayRectToPdf,
  geometryForPage,
  normalizeRotation,
  pdfTextRotation,
  rotateDisplayPoint,
  type DisplayRect,
  type PageGeometry,
} from "./pdf-geometry";
import type {
  CropOptions,
  EditorAlignment,
  EditorFontId,
  NupOptions,
  PageNumberOptions,
  ReorderOptions,
  TextOverlay,
  WatermarkOptions,
  WatermarkPosition,
} from "./pdf-editor-types";

type FontCache = Map<string, PDFFont>;

const FONT_NAMES: Record<
  EditorFontId,
  Record<"regular" | "bold" | "italic" | "boldItalic", StandardFonts>
> = {
  helvetica: {
    regular: StandardFonts.Helvetica,
    bold: StandardFonts.HelveticaBold,
    italic: StandardFonts.HelveticaOblique,
    boldItalic: StandardFonts.HelveticaBoldOblique,
  },
  times: {
    regular: StandardFonts.TimesRoman,
    bold: StandardFonts.TimesRomanBold,
    italic: StandardFonts.TimesRomanItalic,
    boldItalic: StandardFonts.TimesRomanBoldItalic,
  },
  courier: {
    regular: StandardFonts.Courier,
    bold: StandardFonts.CourierBold,
    italic: StandardFonts.CourierOblique,
    boldItalic: StandardFonts.CourierBoldOblique,
  },
};

function parseColor(value: string) {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return rgb(0.1, 0.1, 0.1);
  const number = Number.parseInt(match[1], 16);
  return rgb(
    ((number >> 16) & 255) / 255,
    ((number >> 8) & 255) / 255,
    (number & 255) / 255,
  );
}

function clampOpacity(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1));
}

async function getFont(
  document: PDFDocument,
  cache: FontCache,
  family: EditorFontId,
  bold: boolean,
  italic: boolean,
): Promise<PDFFont> {
  const variant = bold && italic ? "boldItalic" : bold ? "bold" : italic ? "italic" : "regular";
  const key = `${family}:${variant}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const names = FONT_NAMES[family] ?? FONT_NAMES.helvetica;
  const font = await document.embedFont(names[variant]);
  cache.set(key, font);
  return font;
}

function assertEncodable(font: PDFFont, text: string): void {
  try {
    font.encodeText(text);
  } catch (error) {
    throw new ProcessingError(
      "unsupported-character",
      "The selected PDF font cannot encode some characters in this text.",
      "Use Latin/WinAnsi characters or choose another font. Original PDF text replacement is not part of this overlay tool.",
    );
  }
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\t/g, "    ").split(/\r?\n/);
  const lines: string[] = [];
  const safeWidth = Math.max(8, maxWidth);
  for (const paragraph of paragraphs) {
    if (!paragraph) {
      lines.push("");
      continue;
    }
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= safeWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = "";
      }
      if (font.widthOfTextAtSize(word, fontSize) <= safeWidth) {
        current = word;
        continue;
      }
      let fragment = "";
      for (const character of word) {
        const next = fragment + character;
        if (
          fragment &&
          font.widthOfTextAtSize(next, fontSize) > safeWidth
        ) {
          lines.push(fragment);
          fragment = character;
        } else {
          fragment = next;
        }
      }
      current = fragment;
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}

interface TextBlockOptions {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  font: PDFFont;
  fontSize: number;
  color: ReturnType<typeof parseColor>;
  opacity: number;
  rotation: number;
  align: EditorAlignment;
  lineHeight: number;
}

function drawTextBlock(
  page: PDFPage,
  geometry: PageGeometry,
  options: TextBlockOptions,
): void {
  let lines: string[];
  try {
    lines = wrapText(
      options.text,
      options.font,
      options.fontSize,
      options.width,
    );
  } catch {
    throw new ProcessingError(
      "unsupported-character",
      "The selected PDF font cannot encode some characters in this text.",
      "Use Latin/WinAnsi characters or choose another standard font.",
    );
  }
  const lineHeight = options.fontSize * Math.max(0.8, options.lineHeight);
  const centre = {
    x: options.x + options.width / 2,
    y: options.y + options.height / 2,
  };
  const pdfRotation = pdfTextRotation(options.rotation, geometry.rotation);
  lines.forEach((line, index) => {
    if (!line) return;
    assertEncodable(options.font, line);
    const width = options.font.widthOfTextAtSize(line, options.fontSize);
    const x =
      options.align === "center"
        ? options.x + (options.width - width) / 2
        : options.align === "right"
          ? options.x + options.width - width
          : options.x;
    const displayPoint = rotateDisplayPoint(
      {
        x,
        y: options.y + options.fontSize + index * lineHeight,
      },
      centre,
      options.rotation,
    );
    const point = displayPointToPdf(displayPoint, geometry);
    page.drawText(line, {
      x: point.x,
      y: point.y,
      size: options.fontSize,
      font: options.font,
      color: options.color,
      opacity: clampOpacity(options.opacity),
      rotate: degrees(pdfRotation),
    });
  });
}

function validatePageIndices(
  pages: number[],
  pageCount: number,
  label = "page",
): number[] {
  if (pages.length === 0) {
    throw new ProcessingError(
      "no-pages",
      `Select at least one ${label}.`,
    );
  }
  const unique = [...new Set(pages)].sort((a, b) => a - b);
  if (unique.length > PROCESSING_LIMITS.maxEditorPages) {
    throw new ProcessingError(
      "page-limit",
      `Editor operations support at most ${PROCESSING_LIMITS.maxEditorPages} pages.`,
    );
  }
  for (const pageIndex of unique) {
    if (
      !Number.isInteger(pageIndex) ||
      pageIndex < 0 ||
      pageIndex >= pageCount
    ) {
      throw new ProcessingError(
        "invalid-page-range",
        `Page ${pageIndex + 1} is outside this PDF.`,
      );
    }
  }
  return unique;
}

function anchorBox(
  position: WatermarkPosition,
  width: number,
  height: number,
  margin: number,
  pageWidth: number,
  pageHeight: number,
): DisplayRect {
  const horizontal = position.includes("left")
    ? "left"
    : position.includes("right")
      ? "right"
      : "center";
  const vertical = position.startsWith("top")
    ? "top"
    : position.startsWith("bottom")
      ? "bottom"
      : "middle";
  const x =
    horizontal === "left"
      ? margin
      : horizontal === "right"
        ? pageWidth - margin - width
        : (pageWidth - width) / 2;
  const y =
    vertical === "top"
      ? margin
      : vertical === "bottom"
        ? pageHeight - margin - height
        : (pageHeight - height) / 2;
  return { x, y, width, height };
}

function textBlockFromWatermark(
  options: Extract<WatermarkOptions, { kind: "text" }>,
  font: PDFFont,
  text: string,
): { width: number; height: number } {
  let maxLineWidth: number;
  try {
    maxLineWidth = Math.max(
      ...text.split(/\r?\n/).map((line) => {
        assertEncodable(font, line);
        return font.widthOfTextAtSize(line, options.fontSize);
      }),
      20,
    );
  } catch {
    throw new ProcessingError(
      "unsupported-character",
      "The selected PDF font cannot encode some characters in the watermark.",
      "Use Latin/WinAnsi characters or choose another standard font.",
    );
  }
  const lines = text.split(/\r?\n/);
  return {
    width: maxLineWidth + 12,
    height: lines.length * options.fontSize * 1.3 + 8,
  };
}

export async function addTextOverlays(
  input: { name: string; bytes: Uint8Array },
  overlays: TextOverlay[],
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  if (overlays.length === 0) {
    throw new ProcessingError(
      "no-overlays",
      "Add at least one text overlay before exporting.",
    );
  }
  if (overlays.length > PROCESSING_LIMITS.maxOverlays) {
    throw new ProcessingError(
      "page-limit",
      `This editor supports at most ${PROCESSING_LIMITS.maxOverlays} overlays.`,
    );
  }
  const document = await loadPdfDocument(input.bytes);
  const pages = document.getPages();
  const cache: FontCache = new Map();
  const grouped = new Map<number, TextOverlay[]>();
  for (const overlay of overlays) {
    if (overlay.pageIndex < 0 || overlay.pageIndex >= pages.length) {
      throw new ProcessingError(
        "invalid-page-range",
        `Overlay references page ${overlay.pageIndex + 1}, which does not exist.`,
      );
    }
    const list = grouped.get(overlay.pageIndex) ?? [];
    list.push(overlay);
    grouped.set(overlay.pageIndex, list);
  }

  let index = 0;
  for (const [pageIndex, pageOverlays] of grouped) {
    const page = pages[pageIndex];
    const geometry = geometryForPage(page);
    for (const overlay of pageOverlays) {
      if (!overlay.text.trim() && !overlay.cover) {
        throw new ProcessingError(
          "invalid-options",
          "An overlay has no text. Delete it or enter text before exporting.",
        );
      }
      if (overlay.cover) {
        // Hide the original text under an opaque, background-matched
        // rectangle before the replacement text is drawn on top.
        const rect = displayRectToPdf(
          {
            x: overlay.x,
            y: overlay.y,
            width: overlay.width,
            height: overlay.height,
          },
          geometry,
        );
        page.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color: parseColor(overlay.cover),
          opacity: clampOpacity(overlay.opacity),
        });
      }
      if (!overlay.text.trim()) {
        index += 1;
        continue;
      }
      const font = await getFont(
        document,
        cache,
        overlay.font,
        overlay.bold,
        overlay.italic,
      );
      drawTextBlock(page, geometry, {
        text: overlay.text,
        x: overlay.x,
        y: overlay.y,
        width: overlay.width,
        height: overlay.height,
        font,
        fontSize: overlay.fontSize,
        color: parseColor(overlay.color),
        opacity: overlay.opacity,
        rotation: overlay.rotation,
        align: overlay.align,
        lineHeight: overlay.lineHeight,
      });
      index += 1;
      onProgress?.({
        phase: "processing",
        percent: progressPercent(index, overlays.length),
        current: index,
        total: overlays.length,
        message: `Drawing overlay ${index} of ${overlays.length}…`,
      });
    }
  }

  const bytes = await savePdfDocument(document);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-edited"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export async function addWatermark(
  input: { name: string; bytes: Uint8Array },
  options: WatermarkOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const document = await loadPdfDocument(input.bytes);
  const pages = document.getPages();
  const selected = validatePageIndices(options.pages, pages.length);
  if (selected.length > PROCESSING_LIMITS.maxEditorPages) {
    throw new ProcessingError("page-limit", "Too many pages selected.");
  }

  let textFont: PDFFont | null = null;
  let image: PDFImage | null = null;
  let imageNaturalWidth = 0;
  let imageNaturalHeight = 0;
  if (options.kind === "text") {
    if (!options.text.trim()) {
      throw new ProcessingError(
        "invalid-options",
        "Enter watermark text or choose an image watermark.",
      );
    }
    textFont = await getFont(
      document,
      new Map(),
      options.font,
      false,
      false,
    );
  } else {
    if (options.imageBytes.byteLength === 0) {
      throw new ProcessingError("no-images", "The watermark image is empty.");
    }
    try {
      image =
        options.mimeType === "image/jpeg"
          ? await document.embedJpg(options.imageBytes)
          : await document.embedPng(options.imageBytes);
      imageNaturalWidth = image.width;
      imageNaturalHeight = image.height;
    } catch (error) {
      throw new ProcessingError(
        "invalid-options",
        "The watermark image could not be embedded.",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  const total = selected.length;  for (let index = 0; index < total; index += 1) {
    const pageIndex = selected[index];
    const page = pages[pageIndex];
    const geometry = geometryForPage(page);

    if (options.kind === "text" && textFont) {
      const block = textBlockFromWatermark(
        options,
        textFont,
        options.text,
      );
      if (options.tiled) {
        const spacing = Math.max(
          options.tileSpacing,
          block.width + 16,
          block.height + 16,
        );
        const columns = Math.max(1, Math.ceil(geometry.displayWidth / spacing));
        const rows = Math.max(1, Math.ceil(geometry.displayHeight / spacing));
        if (columns * rows > PROCESSING_LIMITS.maxWatermarkTiles) {
          throw new ProcessingError(
            "page-limit",
            "The repeated watermark would create too many tiles. Increase tile spacing.",
          );
        }
        for (let row = 0; row < rows; row += 1) {
          for (let column = 0; column < columns; column += 1) {
            const x =
              (column + 0.5) * (geometry.displayWidth / columns) - block.width / 2;
            const y =
              (row + 0.5) * (geometry.displayHeight / rows) - block.height / 2;
            drawTextBlock(page, geometry, {
              text: options.text,
              x,
              y,
              width: block.width,
              height: block.height,
              font: textFont,
              fontSize: options.fontSize,
              color: parseColor(options.color),
              opacity: options.opacity,
              rotation: options.rotation,
              align: options.align,
              lineHeight: 1.2,
            });
          }
        }
      } else {
        const box = anchorBox(
          options.position,
          block.width,
          block.height,
          options.margin,
          geometry.displayWidth,
          geometry.displayHeight,
        );
        drawTextBlock(page, geometry, {
          text: options.text,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          font: textFont,
          fontSize: options.fontSize,
          color: parseColor(options.color),
          opacity: options.opacity,
          rotation: options.rotation,
          align: options.align,
          lineHeight: 1.2,
        });
      }
    } else if (options.kind === "image" && image) {
      let width = options.imageWidth;
      let height = options.imageHeight;
      if (options.maintainAspect) {
        if (width > 0) {
          height = (width * imageNaturalHeight) / imageNaturalWidth;
        } else if (height > 0) {
          width = (height * imageNaturalWidth) / imageNaturalHeight;
        } else {
          width = 200;
          height = (width * imageNaturalHeight) / imageNaturalWidth;
        }
      } else {
        width = width > 0 ? width : 200;
        height = height > 0 ? height : 200;
      }
      const box = anchorBox(
        options.position,
        width,
        height,
        options.margin,
        geometry.displayWidth,
        geometry.displayHeight,
      );
      const centre = displayPointToPdf(
        { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        geometry,
      );
      const pdfRotation = pdfTextRotation(options.rotation, geometry.rotation);
      const radians = (pdfRotation * Math.PI) / 180;
      const halfWidth = box.width / 2;
      const halfHeight = box.height / 2;
      const x =
        centre.x - (halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians));
      const y =
        centre.y - (halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians));
      page.drawImage(image, {
        x,
        y,
        width: box.width,
        height: box.height,
        rotate: degrees(pdfRotation),
        opacity: clampOpacity(options.opacity),
      });
    }

    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, total),
      current: index + 1,
      total,
      message: `Watermarking page ${pageIndex + 1}…`,
    });
  }

  const bytes = await savePdfDocument(document);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-watermarked"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

function pageNumberText(
  number: number,
  totalPages: number,
  options: PageNumberOptions,
): string {
  let value: string;
  if (options.format === "current") {
    value = String(number);
  } else if (options.format === "current-total") {
    value = `${number} / ${totalPages}`;
  } else {
    const template = options.customFormat.trim() || "{n}";
    value = template
      .replace(/\{n\}/g, String(number))
      .replace(/\{total\}/g, String(totalPages))
      .replace(/\{page\}/g, String(number));
  }
  return `${options.prefix}${value}${options.suffix}`;
}

export async function addPageNumbers(
  input: { name: string; bytes: Uint8Array },
  options: PageNumberOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const document = await loadPdfDocument(input.bytes);
  const pages = document.getPages();
  const selected = validatePageIndices(options.pages, pages.length);
  const font = await getFont(
    document,
    new Map(),
    options.font,
    false,
    false,
  );
  const totalPages = options.totalPages > 0 ? options.totalPages : pages.length;

  for (let ordinal = 0; ordinal < selected.length; ordinal += 1) {
    const pageIndex = selected[ordinal];
    const page = pages[pageIndex];
    const geometry = geometryForPage(page);
    const number = options.startNumber + ordinal + options.offset;
    const text = pageNumberText(number, totalPages, options);
    assertEncodable(font, text);
    const width = font.widthOfTextAtSize(text, options.fontSize);
    const margin = Math.max(0, options.margin);
    const x =
      options.align === "left"
        ? margin
        : options.align === "right"
          ? geometry.displayWidth - margin - width
          : (geometry.displayWidth - width) / 2;
    const y = options.position.startsWith("top")
      ? margin + options.fontSize
      : geometry.displayHeight - margin;
    const point = displayPointToPdf({ x, y }, geometry);
    page.drawText(text, {
      x: point.x,
      y: point.y,
      size: options.fontSize,
      font,
      color: parseColor(options.color),
      opacity: clampOpacity(options.opacity),
      rotate: degrees(pdfTextRotation(0, geometry.rotation)),
    });

    onProgress?.({
      phase: "processing",
      percent: progressPercent(ordinal + 1, selected.length),
      current: ordinal + 1,
      total: selected.length,
      message: `Numbering page ${pageIndex + 1}…`,
    });
  }

  const bytes = await savePdfDocument(document);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-numbered"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export async function reorderPdfPages(
  input: { name: string; bytes: Uint8Array },
  options: ReorderOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  if (options.order.length === 0) {
    throw new ProcessingError(
      "no-pages",
      "Keep at least one page before exporting.",
    );
  }
  if (options.order.length > PROCESSING_LIMITS.maxEditorPages) {
    throw new ProcessingError(
      "page-limit",
      `Reorder supports at most ${PROCESSING_LIMITS.maxEditorPages} output pages.`,
    );
  }
  const source = await loadPdfDocument(input.bytes);
  const sourcePages = source.getPages();
  const output = await PDFDocument.create();
  for (let index = 0; index < options.order.length; index += 1) {
    const entry = options.order[index];
    if (
      !Number.isInteger(entry.sourceIndex) ||
      entry.sourceIndex < 0 ||
      entry.sourceIndex >= sourcePages.length
    ) {
      throw new ProcessingError(
        "invalid-page-range",
        `Reorder references source page ${entry.sourceIndex + 1}, which does not exist.`,
      );
    }
    const [copied] = await output.copyPages(source, [entry.sourceIndex]);
    const baseRotation = sourcePages[entry.sourceIndex].getRotation().angle;
    const nextRotation =
      ((baseRotation + entry.rotation) % 360 + 360) % 360;
    copied.setRotation(degrees(nextRotation));
    output.addPage(copied);
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, options.order.length),
      current: index + 1,
      total: options.order.length,
      message: `Placing output page ${index + 1}…`,
    });
  }
  const bytes = await savePdfDocument(output);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-reordered"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

const PAPER_SIZES: Record<Exclude<NupOptions["paper"], "CUSTOM">, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  LETTER: [612, 792],
  LEGAL: [612, 1008],
};

function nupPaperSize(options: NupOptions): [number, number] {
  let width: number;
  let height: number;
  if (options.paper === "CUSTOM") {
    width = options.customWidth;
    height = options.customHeight;
  } else {
    [width, height] = PAPER_SIZES[options.paper];
  }
  if (options.orientation === "landscape") {
    [width, height] = [height, width];
  }
  if (width < 72 || height < 72 || width > 14400 || height > 14400) {
    throw new ProcessingError(
      "invalid-options",
      "Output paper dimensions must be between 1 and 200 inches.",
    );
  }
  return [width, height];
}

function drawEmbeddedPage(
  target: PDFPage,
  embedded: PDFEmbeddedPage,
  sourcePage: PDFPage,
  cell: DisplayRect,
  stretch: boolean,
): void {
  const sourceSize = sourcePage.getSize();
  const rotation = normalizeRotation(sourcePage.getRotation().angle);
  const displayWidth = rotation % 180 === 0 ? sourceSize.width : sourceSize.height;
  const displayHeight = rotation % 180 === 0 ? sourceSize.height : sourceSize.width;
  let drawWidth: number;
  let drawHeight: number;
  if (stretch) {
    drawWidth = rotation % 180 === 0 ? cell.width : cell.height;
    drawHeight = rotation % 180 === 0 ? cell.height : cell.width;
  } else {
    const scale = Math.min(
      cell.width / displayWidth,
      cell.height / displayHeight,
    );
    drawWidth = sourceSize.width * scale;
    drawHeight = sourceSize.height * scale;
  }
  const pdfRotation = (360 - rotation) % 360;
  const bboxWidth = rotation % 180 === 0 ? drawWidth : drawHeight;
  const bboxHeight = rotation % 180 === 0 ? drawHeight : drawWidth;
  const left = cell.x + (cell.width - bboxWidth) / 2;
  const bottom = cell.y + (cell.height - bboxHeight) / 2;
  let x = left;
  let y = bottom;
  if (pdfRotation === 90) {
    x = left + drawHeight;
  } else if (pdfRotation === 180) {
    x = left + drawWidth;
    y = bottom + drawHeight;
  } else if (pdfRotation === 270) {
    y = bottom + drawWidth;
  }
  target.drawPage(embedded, {
    x,
    y,
    width: drawWidth,
    height: drawHeight,
    rotate: degrees(pdfRotation),
  });
}

export async function nupPdf(
  input: { name: string; bytes: Uint8Array },
  options: NupOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  if (options.columns < 1 || options.rows < 1) {
    throw new ProcessingError(
      "invalid-options",
      "N-up grid rows and columns must be at least 1.",
    );
  }
  if (options.columns * options.rows !== options.pagesPerSheet) {
    throw new ProcessingError(
      "invalid-options",
      "The grid must contain exactly the selected number of pages per sheet.",
    );
  }
  const source = await loadPdfDocument(input.bytes);
  const sourcePages = source.getPages();
  if (sourcePages.length === 0) {
    throw new ProcessingError("no-pages", "This PDF has no pages.");
  }
  if (sourcePages.length > PROCESSING_LIMITS.maxNupPages) {
    throw new ProcessingError(
      "page-limit",
      `N-up supports at most ${PROCESSING_LIMITS.maxNupPages} source pages.`,
    );
  }
  const [paperWidth, paperHeight] = nupPaperSize(options);
  const margin = Math.max(0, options.margin);
  const gutter = Math.max(0, options.gutter);
  const availableWidth = paperWidth - margin * 2 - gutter * (options.columns - 1);
  const availableHeight = paperHeight - margin * 2 - gutter * (options.rows - 1);
  if (availableWidth <= 0 || availableHeight <= 0) {
    throw new ProcessingError(
      "invalid-options",
      "Margins and gutters leave no room for pages.",
    );
  }
  const cellWidth = availableWidth / options.columns;
  const cellHeight = availableHeight / options.rows;
  const output = await PDFDocument.create();
  const embedded: Array<PDFEmbeddedPage | null> = [];
  for (const sourcePage of sourcePages) {
    let hasContents = false;
    try {
      hasContents = Boolean(sourcePage.node.Contents());
    } catch {
      hasContents = false;
    }
    if (!hasContents) {
      embedded.push(null);
      continue;
    }
    try {
      embedded.push(await output.embedPage(sourcePage));
    } catch {
      // A malformed/empty page must not fail the whole imposition.
      embedded.push(null);
    }
  }
  const slots = options.pagesPerSheet;
  const sheetCount = Math.ceil(sourcePages.length / slots);
  const backgroundColor = parseColor(options.background || "#ffffff");

  for (let sheet = 0; sheet < sheetCount; sheet += 1) {
    const page = output.addPage([paperWidth, paperHeight]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: paperWidth,
      height: paperHeight,
      color: backgroundColor,
    });
    for (let slot = 0; slot < slots; slot += 1) {
      const pageIndex = sheet * slots + slot;
      if (pageIndex >= sourcePages.length) break;
      let row: number;
      let column: number;
      if (options.order === "column") {
        row = slot % options.rows;
        column = Math.floor(slot / options.rows);
      } else {
        row = Math.floor(slot / options.columns);
        column = slot % options.columns;
      }
      const cellX = margin + column * (cellWidth + gutter);
      const cellY =
        paperHeight -
        margin -
        (row + 1) * cellHeight -
        row * gutter;
      const embeddedPage = embedded[pageIndex];
      if (!embeddedPage) continue;
      drawEmbeddedPage(
        page,
        embeddedPage,
        sourcePages[pageIndex],
        { x: cellX, y: cellY, width: cellWidth, height: cellHeight },
        options.scaling === "stretch",
      );
    }
    onProgress?.({
      phase: "processing",
      percent: progressPercent(sheet + 1, sheetCount),
      current: sheet + 1,
      total: sheetCount,
      message: `Building sheet ${sheet + 1} of ${sheetCount}…`,
    });
  }

  const bytes = await savePdfDocument(output);
  return {
    files: [
      {
        name: safeOutputName(input.name, `-${options.pagesPerSheet}up`),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export async function cropPdf(
  input: { name: string; bytes: Uint8Array },
  options: CropOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const document = await loadPdfDocument(input.bytes);
  const pages = document.getPages();
  const selected =
    options.pages.length === 0
      ? pages.map((_, index) => index)
      : validatePageIndices(options.pages, pages.length);
  const insets = {
    top: Math.max(0, options.top),
    bottom: Math.max(0, options.bottom),
    left: Math.max(0, options.left),
    right: Math.max(0, options.right),
  };
  if (insets.top + insets.bottom + insets.left + insets.right === 0) {
    throw new ProcessingError(
      "invalid-options",
      "Set at least one crop margin.",
    );
  }
  const cropped: Array<{ pageIndex: number; width: number; height: number }> = [];
  for (let index = 0; index < selected.length; index += 1) {
    const pageIndex = selected[index];
    const page = pages[pageIndex];
    const geometry = geometryForPage(page);
    const box = cropBoxFromDisplayInsets(geometry, insets);
    if (box.width <= 1 || box.height <= 1) {
      throw new ProcessingError(
        "invalid-options",
        `Crop margins remove the whole page at page ${pageIndex + 1}.`,
      );
    }
    page.setCropBox(box.x, box.y, box.width, box.height);
    cropped.push({ pageIndex, width: box.width, height: box.height });
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, selected.length),
      current: index + 1,
      total: selected.length,
      message: `Cropping page ${pageIndex + 1}…`,
    });
  }
  const bytes = await savePdfDocument(document);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-cropped"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export function selectedPageIndices(
  pages: number[] | undefined,
  pageCount: number,
): number[] {
  return pages && pages.length > 0
    ? validatePageIndices(pages, pageCount)
    : Array.from({ length: pageCount }, (_, index) => index);
}
