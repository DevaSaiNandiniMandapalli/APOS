import { OPS } from "pdfjs-dist";
import { getDocument as getAposDocument } from "@/core/pdf/pdfjs";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import {
  ConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import { validatePdfFile } from "@/core/files/file-validator";
import { ProcessingError } from "@/core/engine/processing-errors";
import {
  dedupeOverlayItems,
  extractFontBold,
} from "@/core/conversion/browser-office/pdf-text-layout";
import { applyPdfMatrix, normalizeViewportRect } from "./pdf-coordinates";
import type {
  PdfExtractionResult,
  PdfImageReference,
  PdfLinkAnnotation,
  PdfMarkdownOptions,
  PdfMarkdownProgress,
  PdfPageModel,
  PdfTextItem,
} from "./pdf-markdown-types";

interface RunOptions {
  onProgress?: (progress: PdfMarkdownProgress) => void;
  signal?: AbortSignal;
}

function toConversionError(cause: unknown): ConversionError {
  if (cause instanceof ConversionError) return cause;
  if (cause instanceof ProcessingError) {
    return new ConversionError(cause.code, cause.message, cause.detail);
  }
  if (cause instanceof Error) {
    return new ConversionError(
      "conversion-failed",
      "The PDF could not be converted.",
      cause.message,
    );
  }
  return new ConversionError(
    "conversion-failed",
    "The PDF could not be converted.",
    String(cause),
  );
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF to Markdown was cancelled.");
  }
}

async function yieldToBrowser(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

function safeAnnotationUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value);
    if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) return null;
    return value;
  } catch {
    return null;
  }
}

function imageDimensions(args: unknown[]): { width?: number; height?: number } {
  if (!args.length) return {};
  const inline = args[0] as { width?: unknown; height?: unknown } | undefined;
  if (inline && typeof inline === "object" && "width" in inline) {
    const width = Number(inline.width);
    const height = Number(inline.height);
    return {
      width: Number.isFinite(width) && width > 0 ? width : undefined,
      height: Number.isFinite(height) && height > 0 ? height : undefined,
    };
  }
  const width = Number(args[1]);
  const height = Number(args[2]);
  return {
    width: Number.isFinite(width) && width > 0 ? width : undefined,
    height: Number.isFinite(height) && height > 0 ? height : undefined,
  };
}

/** A text paint tagged with its stream position. */
type NumberedItem = PdfTextItem & { seq: number };

/** Clip state of one enclosing form XObject (top-down coordinates). */
interface ClipFrame {
  /** Vertical translation of the form matrix. */
  ty: number;
  /** Clip band, top-down. */
  low: number;
  high: number;
}

/** Visibility context recorded for one show-text operation. */
interface PaintClip {
  /**
   * Clip bands of enclosing forms, outermost first; `above` is the sum of
   * translations up to and including that form, so a paint's position in
   * that form's coordinate space is `item.y + above`.
   */
  bands: Array<{ low: number; high: number; above: number }>;
}

/**
 * Recover, for every text paint, the clip bands of the form XObjects that
 * enclose it. Designer exports (Canva slide animations baked in by MuPDF)
 * paint the full page once per horizontal band, each band translating the
 * content vertically, so text extraction reports every string once per band
 * while only the band containing the string's true position actually draws
 * it. The operator list reports each form's clip box (form space, before
 * its matrix) and translation; stream order maps show-text operations to
 * extracted items by cumulative whitespace-stripped length - the technique
 * the PDF-to-Word engine uses for colours. Returns null when the streams
 * disagree and the caller should fall back to stream-order dedupe.
 */
function extractPaintClips(
  opList: { fnArray: number[]; argsArray: unknown[][] },
  items: NumberedItem[],
  viewportHeight: number,
): Array<PaintClip | null> | null {
  const frames: ClipFrame[] = [];
  const snapshots: PaintClip[] = [];
  const opLengths: number[] = [];
  const glyphText = (glyphs: unknown): string => {
    let text = "";
    if (Array.isArray(glyphs)) {
      for (const glyph of glyphs) {
        if (glyph && typeof glyph === "object" && typeof glyph.unicode === "string") {
          text += glyph.unicode;
        } else if (typeof glyph === "number") {
          text += " ";
        }
      }
    }
    return text;
  };
  for (let index = 0; index < opList.fnArray.length; index += 1) {
    const fn = opList.fnArray[index];
    const args = opList.argsArray[index];
    if (fn === OPS.paintFormXObjectBegin) {
      // pdf.js passes Float32Array-like operands; index them directly.
      const matrix = args?.[0] as ArrayLike<number> | undefined;
      const bbox = args?.[1] as ArrayLike<number> | undefined;
      const ty = Number(matrix?.[5]);
      const low = viewportHeight - Number(bbox?.[3]);
      const high = viewportHeight - Number(bbox?.[1]);
      frames.push({
        ty: Number.isFinite(ty) ? ty : 0,
        low: Number.isFinite(low) ? low : -1e9,
        high: Number.isFinite(high) ? high : 1e9,
      });
    } else if (fn === OPS.paintFormXObjectEnd) {
      frames.pop();
    } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
      const text = glyphText(args?.[0]);
      let above = 0;
      const bands = frames.map((frame) => {
        above += frame.ty;
        return { low: frame.low, high: frame.high, above };
      });
      snapshots.push({ bands });
      opLengths.push(text.replace(/\s+/g, "").length);
    }
  }

  const prefix = [0];
  for (let index = 0; index < items.length; index += 1) {
    prefix.push(prefix[index] + items[index].text.replace(/\s+/g, "").length);
  }
  const total = opLengths.reduce((sum, length) => sum + length, 0);
  if (total !== prefix[prefix.length - 1]) return null;

  const clips = new Array<PaintClip | null>(items.length).fill(null);
  let cumulative = 0;
  let cursor = 0;
  for (let index = 0; index < snapshots.length; index += 1) {
    const start = cumulative;
    cumulative += opLengths[index];
    while (cursor < items.length && prefix[cursor + 1] <= start) cursor += 1;
    for (let item = cursor; item < items.length && prefix[item] < cumulative; item += 1) {
      clips[item] = snapshots[index];
    }
  }
  return clips;
}

/**
 * Collapse effect-layer repaints onto the paint the reader actually sees.
 *
 * Designer exports (Canva entrance animations) paint every string up to
 * dozens of times along a vertical sweep, and pdf.js text extraction
 * reports all of those paints even though only one is visibly rendered -
 * the copies outside their band's clip never reach the page. Each repeated
 * string therefore keeps the single paint whose position, measured in the
 * coordinate space of its enclosing clip band, falls inside that band;
 * ties prefer the paint least displaced from its design position, and
 * strings with no visible paint keep the stream-final paint so nothing
 * disappears. Ordinary documents (no multi-position repaints) keep the
 * shared overlay dedupe used by the PDF-to-Word engine.
 */
async function selectVisiblePaints(
  numbered: NumberedItem[],
  page: PDFPageProxy,
): Promise<NumberedItem[]> {
  const X_BUCKET = 0.6;
  const groups = new Map<string, NumberedItem[]>();
  for (const item of numbered) {
    const key = `${item.text}|${Math.round(item.x / X_BUCKET)}|${item.height.toFixed(1)}`;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }

  const fallback = () =>
    dedupeOverlayItems(numbered.map((item) => ({ ...item, size: item.height })));

  // Only documents whose strings are repainted at several vertical offsets
  // need the clip analysis; ordinary PDFs keep the plain overlay dedupe.
  let swept = false;
  for (const group of groups.values()) {
    const positions = new Set(group.map((item) => Math.round(item.y * 4) / 4));
    if (group.length > 1 && positions.size > 1) {
      swept = true;
      break;
    }
  }
  if (!swept) return fallback();

  // Band arithmetic assumes the standard top-down flip viewport.
  const viewport = page.getViewport({ scale: 1 });
  const [a, b, c, d] = viewport.transform;
  if (
    Math.abs(a - 1) > 1e-6 ||
    Math.abs(b) > 1e-6 ||
    Math.abs(c) > 1e-6 ||
    Math.abs(d + 1) > 1e-6
  ) {
    return fallback();
  }

  let clips: Array<PaintClip | null> | null = null;
  try {
    clips = extractPaintClips(await page.getOperatorList(), numbered, viewport.height);
  } catch {
    clips = null;
  }
  if (!clips) return fallback();

  const BAND_TOLERANCE = 1.5;
  const selected: NumberedItem[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      selected.push(group[0]);
      continue;
    }
    const positions = new Set(group.map((item) => Math.round(item.y * 4) / 4));
    if (positions.size <= 1) {
      selected.push(group.reduce((left, right) => (left.seq > right.seq ? left : right)));
      continue;
    }
    const visible = group.filter((item) => {
      const clip = clips[item.seq];
      if (!clip) return false;
      for (const band of clip.bands) {
        const y = item.y + band.above;
        if (y < band.low - BAND_TOLERANCE || y > band.high + BAND_TOLERANCE) {
          return false;
        }
      }
      return true;
    });
    if (visible.length === 0) {
      // Nothing survives the clip test (misaligned streams, exotic
      // constructs): keep the stream-final paint so text never disappears.
      selected.push(group.reduce((left, right) => (left.seq > right.seq ? left : right)));
      continue;
    }
    // A repaint group normally keeps a single visible copy, but the group
    // key deliberately ignores y, so distinct paints of the same glyph -
    // every "•" bullet of a page shares text, x and height - land in one
    // group and each has its own visible copy. Cluster the visible copies
    // by reported position: repaint copies of one paint sit within a band
    // increment (~1 pt) of each other, while distinct paints sit rows
    // apart. One survivor per cluster, tie-broken as before.
    const clusters: Array<NumberedItem[]> = [];
    for (const item of visible) {
      const cluster = clusters.find((candidates) =>
        candidates.some((candidate) => Math.abs(candidate.y - item.y) <= 2.5),
      );
      if (cluster) cluster.push(item);
      else clusters.push([item]);
    }
    for (const cluster of clusters) {
      let best = cluster[0];
      for (const item of cluster) {
        const bestShift = Math.abs(clips[best.seq]?.bands[0]?.above ?? 0);
        const itemShift = Math.abs(clips[item.seq]?.bands[0]?.above ?? 0);
        if (itemShift < bestShift || (itemShift === bestShift && item.seq > best.seq)) {
          best = item;
        }
      }
      selected.push(best);
    }
  }
  selected.sort((first, second) => first.y - second.y || first.x - second.x);
  return selected;
}

/**
 * Decode an image XObject into a PNG data URL. pdf.js exposes decoded
 * images either as an ImageBitmap (newer path) or as raw pixel data with a
 * colour-kind discriminator (1 = grayscale 1bpp, 2 = RGB, 3 = RGBA).
 */
async function imageObjectToDataUrl(
  obj: unknown,
  canvas: HTMLCanvasElement,
): Promise<string | null> {
  const record = obj as
    | { width?: unknown; height?: unknown; kind?: unknown; data?: unknown; bitmap?: unknown }
    | null;
  if (!record) return null;
  const width = Number(record.width);
  const height = Number(record.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  if (width * height > 25_000_000) return null; // decompression-bomb guard
  const context = canvas.getContext("2d");
  if (!context) return null;
  canvas.width = width;
  canvas.height = height;
  if (record.bitmap instanceof ImageBitmap) {
    context.drawImage(record.bitmap, 0, 0);
    return canvas.toDataURL("image/png");
  }
  // pdf.js 6 decodes images to VideoFrame objects (WebCodecs path); they
  // draw to a canvas like any other image source.
  const frame = record.bitmap as VideoFrame | null;
  if (frame && typeof VideoFrame !== "undefined" && frame instanceof VideoFrame) {
    context.drawImage(frame, 0, 0);
    const dataUrl = canvas.toDataURL("image/png");
    frame.close();
    return dataUrl;
  }
  if (!(record.data instanceof Uint8ClampedArray) && !(record.data instanceof Uint8Array)) {
    return null;
  }
  const data = record.data;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const kind = Number(record.kind);
  if (kind === 1) {
    // Grayscale, one bit per pixel, rows padded to byte boundaries.
    const rowBytes = (width + 7) >> 3;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const bit = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
        const value = bit ? 255 : 0;
        const offset = (y * width + x) * 4;
        rgba[offset] = value;
        rgba[offset + 1] = value;
        rgba[offset + 2] = value;
        rgba[offset + 3] = 255;
      }
    }
  } else if (kind === 2) {
    for (let offset = 0, source = 0; offset < rgba.length; offset += 4, source += 3) {
      rgba[offset] = data[source];
      rgba[offset + 1] = data[source + 1];
      rgba[offset + 2] = data[source + 2];
      rgba[offset + 3] = 255;
    }
  } else if (kind === 3) {
    rgba.set(data.subarray(0, rgba.length));
  } else {
    return null;
  }
  context.putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas.toDataURL("image/png");
}

async function extractImages(
  page: PDFPageProxy,
  pageNumber: number,
  warnings: ConversionWarning[],
): Promise<PdfImageReference[]> {
  const images: PdfImageReference[] = [];
  const canvas = document.createElement("canvas");
  let embeddedBytes = 0;
  const MAX_EMBEDDED_BYTES = 12 * 1024 * 1024;
  try {
    const operatorList = await page.getOperatorList();
    const viewport = page.getViewport({ scale: 1 });
    const pageHeight = viewport.height;
    let index = 0;
    // Designer exports (glow/animation layers) repaint the same image XObject
    // many times; one reference per unique image id reflects what a reader
    // actually sees. The first paint carries the unshifted design position.
    const seenIds = new Set<string>();
    // The transform preceding a paint op places the unit image square on
    // the page: [a, b, c, d, e, f] with e/f the PDF-space origin.
    let currentTransform: ArrayLike<number> | null = null;
    const decode = async (objId: string | null): Promise<string | undefined> => {
      if (!objId) return undefined;
      if (embeddedBytes > MAX_EMBEDDED_BYTES) return undefined;
      try {
        const obj = await new Promise<unknown>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("image-decode-timeout")), 10_000);
          try {
            const immediate = (page as unknown as {
              objs: { get: (id: string, callback?: (value: unknown) => void) => unknown };
            }).objs.get(objId, (value: unknown) => {
              clearTimeout(timer);
              resolve(value);
            });
            if (immediate && typeof immediate === "object") {
              clearTimeout(timer);
              resolve(immediate);
            }
          } catch (cause) {
            clearTimeout(timer);
            reject(cause);
          }
        });
        const dataUrl = await imageObjectToDataUrl(obj, canvas);
        if (dataUrl) embeddedBytes += dataUrl.length;
        return dataUrl ?? undefined;
      } catch {
        return undefined;
      }
    };
    for (let operationIndex = 0; operationIndex < operatorList.fnArray.length; operationIndex += 1) {
      const operation = operatorList.fnArray[operationIndex];
      if (operation === OPS.transform) {
        const args = operatorList.argsArray[operationIndex];
        if (args && typeof args.length === "number" && args.length === 6) {
          currentTransform = args as unknown as ArrayLike<number>;
        }
        continue;
      }
      if (
        operation !== OPS.paintImageXObject &&
        operation !== OPS.paintInlineImageXObject &&
        operation !== OPS.paintImageMaskXObject
      ) {
        continue;
      }
      if (operation === OPS.paintImageXObject) {
        const id = operatorList.argsArray[operationIndex]?.[0];
        if (typeof id === "string") {
          if (seenIds.has(id)) continue;
          seenIds.add(id);
        }
      }
      index += 1;
      const dimensions = imageDimensions(operatorList.argsArray[operationIndex] ?? []);
      const image: PdfImageReference = { page: pageNumber, index, ...dimensions };
      // Placement from the preceding transform (PDF y-up → top-down).
      if (currentTransform) {
        const a = Number(currentTransform[0]);
        const d = Number(currentTransform[3]);
        const e = Number(currentTransform[4]);
        const f = Number(currentTransform[5]);
        if ([a, d, e, f].every((value) => Number.isFinite(value)) && a !== 0 && d !== 0) {
          const x0 = Math.min(e, e + a);
          const x1 = Math.max(e, e + a);
          const y0 = pageHeight - Math.max(f, f + d);
          const y1 = pageHeight - Math.min(f, f + d);
          image.x0 = Math.round(x0 * 100) / 100;
          image.y0 = Math.round(y0 * 100) / 100;
          image.x1 = Math.round(x1 * 100) / 100;
          image.y1 = Math.round(y1 * 100) / 100;
          image.width = image.width ?? Math.round(Math.abs(a));
          image.height = image.height ?? Math.round(Math.abs(d));
        }
      }
      if (operation === OPS.paintImageXObject) {
        const id = operatorList.argsArray[operationIndex]?.[0];
        if (typeof id === "string") {
          image.dataUrl = await decode(id);
        }
      } else if (operation === OPS.paintInlineImageXObject) {
        image.dataUrl = await imageObjectToDataUrl(
          operatorList.argsArray[operationIndex]?.[0],
          canvas,
        ) ?? undefined;
      }
      images.push(image);
      if (images.length >= CONVERSION_LIMITS.pdfToMarkdownMaxImages) {
        warnings.push({
          code: "image-limit",
          message: `Page ${pageNumber}: image references were capped at ${CONVERSION_LIMITS.pdfToMarkdownMaxImages}.`,
        });
        break;
      }
    }
  } catch {
    warnings.push({
      code: "image-inspection",
      message: `Page ${pageNumber}: image information could not be inspected; the page text was still extracted.`,
    });
  }
  return images;
}

export async function extractPdfPages(
  file: File,
  options: PdfMarkdownOptions,
  { onProgress, signal }: RunOptions = {},
): Promise<PdfExtractionResult> {
  checkAbort(signal);
  if (file.size > CONVERSION_LIMITS.pdfToMarkdownMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `PDF to Markdown supports files up to ${CONVERSION_LIMITS.pdfToMarkdownMaxBytes / (1024 * 1024)} MB.`,
    );
  }

  onProgress?.({
    phase: "preparing",
    percent: 2,
    message: "Validating the PDF and preparing PDF.js.",
  });

  let bytes: Uint8Array;
  try {
    bytes = (await validatePdfFile(file, CONVERSION_LIMITS.pdfToMarkdownMaxBytes)).bytes;
  } catch (cause) {
    throw toConversionError(cause);
  }

  const loadingTask = getAposDocument({ data: bytes, fontExtraProperties: true });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await loadingTask.promise;
  } catch (cause) {
    await loadingTask.destroy();
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/password|encrypt|decrypt/i.test(message)) {
      throw new ConversionError(
        "encrypted-pdf",
        "This PDF is password-protected. Unlock it before converting to Markdown.",
      );
    }
    throw new ConversionError(
      "invalid-pdf",
      "This file could not be opened as a PDF. It may be malformed.",
      message,
    );
  }

  try {
    if (pdf.numPages > CONVERSION_LIMITS.pdfToMarkdownMaxPages) {
      throw new ConversionError(
        "page-limit",
        `This PDF has ${pdf.numPages} pages. PDF to Markdown supports up to ${CONVERSION_LIMITS.pdfToMarkdownMaxPages} pages.`,
      );
    }

    const selectedPages =
      options.pages.length > 0
        ? [...new Set(options.pages)].sort((a, b) => a - b)
        : Array.from({ length: pdf.numPages }, (_, index) => index + 1);
    if (selectedPages.length === 0) {
      throw new ConversionError("no-pages", "Select at least one page.");
    }
    for (const pageNumber of selectedPages) {
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
        throw new ConversionError(
          "invalid-page-range",
          `Page ${pageNumber} is outside this PDF (1-${pdf.numPages}).`,
        );
      }
    }

    const pages: PdfPageModel[] = [];
    const warnings: ConversionWarning[] = [];
    let itemCount = 0;
    let characterCount = 0;

    for (let index = 0; index < selectedPages.length; index += 1) {
      checkAbort(signal);
      const pageNumber = selectedPages[index];
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const matrix = viewport.transform;
      const items: PdfTextItem[] = [];

      try {
        const content = await page.getTextContent();
        for (const raw of content.items) {
          if (!("str" in raw)) continue;
          const text = String(raw.str ?? "");
          if (!text.trim()) continue;
          const transform = raw.transform ?? [];
          const point = applyPdfMatrix(
            matrix,
            Number(transform[4] ?? 0),
            Number(transform[5] ?? 0),
          );
          const width = Math.abs(Number(raw.width) || 0);
          const height = Math.max(
            1,
            Math.abs(Number(raw.height) || 0) ||
              Math.hypot(Number(transform[2] ?? 0), Number(transform[3] ?? 0)) ||
              10,
          );
          if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
          items.push({
            page: pageNumber,
            text,
            x: point.x,
            y: point.y,
            width,
            height,
            fontName: String(raw.fontName ?? ""),
            direction: String(raw.dir ?? "ltr"),
          });
          if (items.length > CONVERSION_LIMITS.pdfToMarkdownMaxTextItems) {
            throw new ConversionError(
              "text-limit",
              `This PDF exceeds the ${CONVERSION_LIMITS.pdfToMarkdownMaxTextItems.toLocaleString()} text-item limit. Split it before converting.`,
            );
          }
          characterCount += text.length;
          if (characterCount > CONVERSION_LIMITS.pdfToMarkdownMaxCharacters) {
            throw new ConversionError(
              "text-limit",
              `This PDF exceeds the ${CONVERSION_LIMITS.pdfToMarkdownMaxCharacters.toLocaleString()} character limit. Split it before converting.`,
            );
          }
        }
      } catch (cause) {
        if (cause instanceof ConversionError) throw cause;
        throw new ConversionError(
          "text-extraction-failed",
          `Page ${pageNumber} text could not be extracted.`,
          cause instanceof Error ? cause.message : String(cause),
        );
      }

      // Designer exports repaint text through glow/animation effect layers;
      // keep only the paints that render visible ink, falling back to the
      // stream-final dedupe shared with the PDF-to-Word engine.
      const numbered: NumberedItem[] = items.map((item, seq) => ({
        ...item,
        seq,
      }));
      let deduped: NumberedItem[];
      try {
        deduped = await selectVisiblePaints(numbered, page);
      } catch {
        deduped = dedupeOverlayItems(
          numbered.map((item) => ({ ...item, size: item.height })),
        );
      }
      items.length = 0;
      itemCount += deduped.length;
      for (const entry of deduped) items.push(entry);

      // Per-item bold from the embedded font binaries (same source as the
      // Word engine): pdf.js hides font metadata unless the translated font
      // data is requested; when unavailable, text simply stays regular.
      try {
        const opList = await page.getOperatorList();
        const fontBold = extractFontBold(opList, page);
        for (const item of items) {
          if (fontBold.get(item.fontName) === true) {
            (item as PdfTextItem & { bold?: boolean }).bold = true;
          }
        }
      } catch {
        // Font data unavailable - regular weight everywhere.
      }

      const links: PdfLinkAnnotation[] = [];
      if (options.preserveLinks) {
        try {
          const annotations = await page.getAnnotations({ intent: "display" });
          for (const annotation of annotations) {
            const record = annotation as {
              subtype?: string;
              url?: unknown;
              unsafeUrl?: unknown;
              rect?: number[];
            };
            if (record.subtype !== "Link") continue;
            const url = safeAnnotationUrl(record.url ?? record.unsafeUrl);
            if (!url) continue;
            const rect = record.rect ? normalizeViewportRect(matrix, record.rect) : null;
            if (!rect) continue;
            links.push({ page: pageNumber, url, ...rect });
            if (links.length >= CONVERSION_LIMITS.pdfToMarkdownMaxLinks) {
              warnings.push({
                code: "link-limit",
                message: `Page ${pageNumber}: link annotations were capped at ${CONVERSION_LIMITS.pdfToMarkdownMaxLinks}.`,
              });
              break;
            }
          }
        } catch {
          warnings.push({
            code: "link-inspection",
            message: `Page ${pageNumber}: link annotations could not be inspected; links were not preserved on this page.`,
          });
        }
      }

      const images = options.includeImageReferences
        ? await extractImages(page, pageNumber, warnings)
        : [];

      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        rotation: Number(page.rotate) || 0,
        items,
        lines: [],
        links,
        images,
      });
      page.cleanup();

      onProgress?.({
        phase: "processing",
        percent: Math.min(
          88,
          8 + Math.round(((index + 1) / selectedPages.length) * 80),
        ),
        message: `Extracting text from page ${pageNumber} (${index + 1} of ${selectedPages.length}).`,
      });
      await yieldToBrowser();
    }

    return { pageCount: pdf.numPages, pages, warnings };
  } finally {
    await loadingTask.destroy();
  }
}
