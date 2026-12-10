import { getDocument, OPS } from "@/core/pdf/pdfjs";
import { ConversionError } from "../conversion-errors";
import { CONVERSION_LIMITS } from "../conversion-limits";

/** Structural type for pdf.js text items (pdfjs-dist's type is unstable). */
interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  dir: string;
  fontName: string;
  hasEOL: boolean;
}

/**
 * Layout model extracted from a PDF with pdf.js. The OOXML builders consume
 * this model, which keeps them pure and unit-testable without a PDF.
 */
export interface LayoutItem {
  text: string;
  /** Left edge in PDF points (top-down coordinates). */
  x: number;
  /** Right edge in PDF points. */
  endX: number;
  /** Approximate font size in points. */
  size: number;
  /** Fill colour as 6-digit hex ("1F3A93") when not plain black. */
  color?: string;
  /** Target URL when a link annotation covers this item. */
  link?: string;
  /** True when the item's font is bold (weight >= 600 or bold flag). */
  bold?: boolean;
}

/** One styled stretch of a line, as rendered in the Word output. */
export interface RunSegment {
  text: string;
  color?: string;
  link?: string;
  /** Source font size in points, preserved in the Word run. */
  size?: number;
  /** Bold weight from the source font. */
  bold?: boolean;
}

export interface LayoutLine {
  /** Top edge of the line in PDF points. */
  y: number;
  /** Left edge of the line's main text in PDF points. */
  x: number;
  items: LayoutItem[];
  /** Items joined with natural single spaces. */
  text: string;
  /** Styled runs (colour + hyperlinks preserved) for the Word builder. */
  runs: RunSegment[];
  /** Largest item size in the line (drives heading detection). */
  size: number;
  /**
   * Right-aligned trailing cluster (resume dates, durations) split off the
   * line. Rendered with a right tab stop so it aligns like the source.
   */
  rightText?: string;
  /** Right edge of the line's main text in PDF points. */
  endX: number;
  /** A horizontal rule (section underline) was drawn just below this line. */
  ruleAfter?: boolean;
  /** Line is horizontally centred on the page (title/contact blocks). */
  centered?: boolean;
}

/** An embedded raster image placed on a page (top-down point coordinates). */
export interface PageImage {
  /** PNG-encoded bytes. */
  bytes: Uint8Array;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A horizontal rule (thin line) detected on a page. */
export interface PageRule {
  y: number;
  x0: number;
  x1: number;
}

export interface LayoutPage {
  pageNumber: number;
  width: number;
  height: number;
  lines: LayoutLine[];
  /** Raster images placed on the page, in top-down page coordinates. */
  images: PageImage[];
  /** Horizontal rules detected on the page (rendered canvas scan). */
  rules: PageRule[];
}

export interface LayoutDocument {
  pages: LayoutPage[];
  /** Most common font size across the document (body text). */
  bodySize: number;
  totalCharacters: number;
}

interface RawItem {
  x: number;
  y: number;
  endX: number;
  size: number;
  text: string;
  /** Stream position of the paint; later paints override earlier ones. */
  seq: number;
  /** Fill colour as 6-digit hex when not plain black. */
  color?: string;
  /** Target URL when a link annotation covers this item. */
  link?: string;
  /** True when the item's font is bold. */
  bold?: boolean;
}

const ESCAPES: Record<string, string> = {
  "\u0026": "\u0026amp;",
  "\u003C": "\u0026lt;",
  "\u003E": "\u0026gt;",
  '"': "\u0026quot;",
  "'": "\u0026apos;",
};

export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/**
 * Extract a layout model from PDF bytes. Runs entirely in the browser with
 * pdf.js - no upload involved.
 */
export async function extractLayoutDocument(
  file: File,
  onProgress?: (percent: number, message: string) => void,
): Promise<LayoutDocument> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  const document = await getDocument({
    data: buffer,
    // Keep translated font data available so bold weights can be recovered.
    fontExtraProperties: true,
  }).promise;
  const pageCount = Math.min(
    document.numPages,
    CONVERSION_LIMITS.localServiceMaxPages,
  );
  const pages: LayoutPage[] = [];
  const sizeCounts = new Map<number, number>();
  let totalCharacters = 0;

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    onProgress?.(
      Math.round((pageNumber / pageCount) * 60),
      `Reading text from page ${pageNumber} of ${pageCount}…`,
    );
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const strItems = content.items.filter(
      (item): item is PdfTextItem => "str" in item,
    );
    const opList = await page.getOperatorList();
    const fontBold = extractFontBold(opList, page);
    const itemColors = extractItemColors(opList, strItems);
    const links = await extractLinks(page, viewport.height);
    const images = await extractImages(page, opList, viewport.height);
    const rules = await extractRules(page, viewport);
    const raw: RawItem[] = [];

    for (let itemIndex = 0; itemIndex < strItems.length; itemIndex += 1) {
      const item = strItems[itemIndex];
      const transform = item.transform as number[];
      const size = Math.hypot(transform[2], transform[3]) || item.height || 10;
      const x = transform[4];
      // pdf.js y grows upwards from the bottom; convert to top-down.
      const y = viewport.height - transform[5];
      if (item.str.trim().length === 0) continue;
      const color = itemColors[itemIndex];
      const link = itemLink(links, x, x + (item.width ?? 0), y, size);
      const bold = fontBold.get(item.fontName) === true;
      raw.push({
        x,
        y,
        endX: x + (item.width ?? 0),
        size,
        text: item.str,
        seq: raw.length,
        ...(color ? { color } : {}),
        ...(link ? { link } : {}),
        ...(bold ? { bold } : {}),
      });
      totalCharacters += item.str.trim().length;
      const rounded = Math.round(size * 2) / 2;
      sizeCounts.set(rounded, (sizeCounts.get(rounded) ?? 0) + item.str.length);
    }

    raw.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = clusterLines(dedupeOverlayItems(raw), viewport.width);
    // Attach each detected rule to the closest line whose text sits just
    // above it (section underlines hug their heading; glow-effect layers
    // jitter baselines by a few points, hence the wide window).
    for (const rule of rules) {
      let best: LayoutLine | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const line of lines) {
        const anchor = line.y + line.size * 0.5;
        const distance = rule.y - anchor;
        if (distance >= -9 && distance <= 13 && Math.abs(distance) < Math.abs(bestDistance)) {
          bestDistance = distance;
          best = line;
        }
      }
      if (best) best.ruleAfter = true;
    }
    pages.push({
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      lines,
      images,
      rules,
    });
    page.cleanup();
  }

  let bodySize = 10;
  let best = -1;
  for (const [size, count] of sizeCounts) {
    if (count > best) {
      best = count;
      bodySize = size;
    }
  }

  return { pages, bodySize, totalCharacters };
}

interface LinkRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  url: string;
}

/**
 * Extract URI link annotations in top-down point coordinates. Only real
 * external links are kept; internal GoTo destinations have no meaning in a
 * standalone Word file.
 */
async function extractLinks(
  page: { getAnnotations: () => Promise<Array<Record<string, unknown>>> },
  pageHeight: number,
): Promise<LinkRect[]> {
  const annotations = await page.getAnnotations();
  return annotations
    .filter((a) => a.subtype === "Link" && typeof (a.url ?? a.unsafeUrl) === "string")
    .map((a) => {
      const rect = a.rect as number[];
      return {
        x0: rect[0],
        y0: pageHeight - rect[3],
        x1: rect[2],
        y1: pageHeight - rect[1],
        url: String(a.url ?? a.unsafeUrl),
      };
    });
}

/**
 * Best URL for a text item: the link annotation whose horizontal range the
 * item overlaps almost completely (annotation rects hug their own label, so
 * a whole-width line only weakly overlaps) and whose rect sits within about
 * a line height of the item's visual middle. Baselines are jittered by
 * designer-export animation layers, hence the tolerance.
 */
function itemLink(
  links: LinkRect[],
  x: number,
  endX: number,
  y: number,
  size: number,
): string | undefined {
  let bestUrl: string | undefined;
  let bestRatio = 0;
  for (const link of links) {
    const overlap = Math.min(endX, link.x1) - Math.max(x, link.x0);
    if (overlap <= 0) continue;
    const ratio = overlap / Math.max(endX - x, link.x1 - link.x0);
    if (ratio < 0.8) continue;
    const middleY = y - size * 0.35;
    const rectMiddle = (link.y0 + link.y1) / 2;
    if (Math.abs(middleY - rectMiddle) > size * 1.1) continue;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestUrl = link.url;
    }
  }
  return bestUrl;
}

/**
 * Recover per-item text fill colours. pdf.js does not expose colours through
 * getTextContent, so the page's operator list is walked: every showText op
 * contributes one styled run in stream order. The op stream and the text
 * items describe the same characters in the same order, so a cumulative
 * length match (whitespace-insensitive) assigns each item its colour. If the
 * streams disagree the document keeps default colouring - never wrong
 * colours.
 */
function extractItemColors(
  opList: { fnArray: number[]; argsArray: unknown[][] },
  items: PdfTextItem[],
): Array<string | undefined> {
  const none = new Array<string | undefined>(items.length).fill(undefined);
  const opNames = operatorNames();
  const ops: { text: string; color: string }[] = [];
  let fill = "000000";
  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const name = opNames[opList.fnArray[i]];
    if (name === "setFillRGBColor" || name === "setFillCMYKColor") {
      const arg = opList.argsArray[i]?.[0];
      const hex = normalizeColorHex(arg);
      if (hex) fill = hex;
    } else if (name === "showText") {
      const glyphs = opList.argsArray[i]?.[0];
      let text = "";
      if (Array.isArray(glyphs)) {
        for (const glyph of glyphs) {
          if (glyph && typeof glyph === "object" && typeof glyph.unicode === "string") {
            text += glyph.unicode;
          }
        }
      }
      ops.push({ text, color: fill });
    }
  }
  if (ops.length === 0) return none;

  // Cumulative-length alignment between op runs and text items.
  const itemTexts = items.map((item) => item.str.replace(/\s+/g, ""));
  const prefix = [0];
  for (let i = 0; i < itemTexts.length; i += 1) {
    prefix.push(prefix[i] + itemTexts[i].length);
  }
  const opsText = ops.map((op) => op.text.replace(/\s+/g, "")).join("");
  if (opsText.length !== prefix[prefix.length - 1]) return none;

  const colors = new Array<string | undefined>(items.length).fill(undefined);
  let cumulative = 0;
  let cursor = 0;
  for (const op of ops) {
    const start = cumulative;
    cumulative += op.text.replace(/\s+/g, "").length;
    while (cursor < items.length && prefix[cursor + 1] <= start) cursor += 1;
    for (let i = cursor; i < items.length && prefix[i] < cumulative; i += 1) {
      if (op.color !== "000000") colors[i] = op.color;
    }
  }
  return colors;
}

/** Inverted pdf.js OPS map (numeric op code -> name), computed once. */
let operatorNameMap: Record<number, string> | null = null;
function operatorNames(): Record<number, string> {
  if (!operatorNameMap) {
    operatorNameMap = {};
    for (const [name, code] of Object.entries(OPS)) {
      operatorNameMap[code as number] = name;
    }
  }
  return operatorNameMap;
}

/**
 * Map loaded font name -> bold weight. pdf.js keeps the translated font data
 * in the page's common objects; the embedded font binary's OS/2 fsSelection
 * flag, usWeightClass and the head table's macStyle bit give the definitive
 * answer. Fonts that cannot be parsed stay regular - never fake-bold.
 */
export function extractFontBold(
  opList: { fnArray: number[]; argsArray: unknown[][] },
  page: { commonObjs?: { get: (id: string) => unknown } },
): Map<string, boolean> {
  const map = new Map<string, boolean>();
  if (!page.commonObjs) return map;
  const opNames = operatorNames();
  for (let i = 0; i < opList.fnArray.length; i += 1) {
    if (opNames[opList.fnArray[i]] !== "setFont") continue;
    const id = opList.argsArray[i]?.[0];
    if (typeof id !== "string" || map.has(id)) continue;
    let bold = false;
    try {
      const font = page.commonObjs.get(id) as { data?: Uint8Array } | undefined;
      const data = font?.data;
      if (data && data.length > 12) {
        bold = fontIsBold(data);
      }
    } catch {
      // Font data unavailable - keep regular.
    }
    map.set(id, bold);
  }
  return map;
}

/** Parse an embedded SFNT font binary for a bold weight indication. */
function fontIsBold(data: Uint8Array): boolean {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0) !== 0x00010000 && view.getUint32(0) !== 0x74727565) {
    return false; // not a plain sfnt (ttcf collections are skipped)
  }
  const numTables = view.getUint16(4);
  let os2Offset = -1;
  let headOffset = -1;
  for (let t = 0; t < numTables && t < 64; t += 1) {
    const off = 12 + t * 16;
    if (off + 16 > data.length) break;
    const tag = String.fromCharCode(data[off], data[off + 1], data[off + 2], data[off + 3]);
    const tableOffset = view.getUint32(off + 8);
    if (tag === "OS/2") os2Offset = tableOffset;
    else if (tag === "head") headOffset = tableOffset;
  }
  if (os2Offset >= 0 && os2Offset + 64 <= data.length) {
    const fsSelection = view.getUint16(os2Offset + 62);
    const weight = view.getUint16(os2Offset + 4);
    if (fsSelection & 0x20) return true;
    if (weight >= 600) return true;
  }
  if (headOffset >= 0 && headOffset + 46 <= data.length) {
    // macStyle bit 0 = bold
    return (view.getUint16(headOffset + 44) & 1) === 1;
  }
  return false;
}

/** Normalise a pdf.js colour argument ("#1f3a93" or 0..1 triple) to hex. */
function normalizeColorHex(arg: unknown): string | undefined {
  if (typeof arg === "string" && /^#[0-9a-fA-F]{6}$/.test(arg)) {
    return arg.slice(1).toUpperCase();
  }
  return undefined;
}

interface OpList {
  fnArray: number[];
  argsArray: unknown[][];
}

/** Multiply two 3x2 affine matrices ([a b c d e f]). */
function mulMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function isMatrix(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 6 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

/**
 * Extract raster images with their placed rectangles. The operator list is
 * walked with a full save/restore/transform stack (designer exports repaint
 * the same image many times in sweeping effect passes - the last paint in
 * stream order is the rendered state). Bitmaps are pulled from the resolved
 * image objects and re-encoded as PNG.
 */
async function extractImages(
  page: {
    objs?: { get: (id: string) => unknown };
    commonObjs?: { get: (id: string) => unknown };
  },
  opList: OpList,
  pageHeight: number,
): Promise<PageImage[]> {
  const opNames = operatorNames();
  const identity = [1, 0, 0, 1, 0, 0];
  let ctm = identity;
  const stack: number[][] = [];
  const lastPaint = new Map<string, number[]>();
  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const name = opNames[opList.fnArray[i]];
    const args = opList.argsArray[i] ?? [];
    if (name === "save") {
      stack.push(ctm);
    } else if (name === "restore") {
      ctm = stack.pop() ?? ctm;
    } else if (name === "transform") {
      const matrix = args.length === 6 && typeof args[0] === "number" ? args : args[0];
      if (isMatrix(matrix)) ctm = mulMatrix(ctm, matrix);
    } else if (name === "paintFormXObjectBegin") {
      stack.push(ctm);
      if (isMatrix(args[1])) ctm = mulMatrix(ctm, args[1]);
    } else if (name === "paintFormXObjectEnd") {
      ctm = stack.pop() ?? ctm;
    } else if (name === "paintImageXObject" || name === "paintJpegXObject") {
      if (typeof args[0] === "string") lastPaint.set(args[0], ctm);
    }
  }

  const images: PageImage[] = [];
  for (const [id, matrix] of lastPaint) {
    try {
      const obj = page.objs?.get(id) ?? page.commonObjs?.get(id);
      if (!obj || typeof obj !== "object") continue;
      const source = obj as {
        width?: number;
        height?: number;
        bitmap?: ImageBitmap;
        data?: Uint8Array;
      };
      const width = source.width ?? 0;
      const height = source.height ?? 0;
      if (width < 8 || height < 8) continue;
      const bytes = imageToPng(source);
      if (!bytes) continue;
      const xs = [
        matrix[0] * 0 + matrix[2] * 0 + matrix[4],
        matrix[0] * 1 + matrix[2] * 0 + matrix[4],
        matrix[0] * 1 + matrix[2] * 1 + matrix[4],
        matrix[0] * 0 + matrix[2] * 1 + matrix[4],
      ];
      const ys = [
        matrix[1] * 0 + matrix[3] * 0 + matrix[5],
        matrix[1] * 1 + matrix[3] * 0 + matrix[5],
        matrix[1] * 1 + matrix[3] * 1 + matrix[5],
        matrix[1] * 0 + matrix[3] * 1 + matrix[5],
      ];
      const x = Math.min(...xs);
      const placedWidth = Math.max(...xs) - x;
      const yTop = pageHeight - Math.max(...ys);
      const placedHeight = Math.max(...ys) - Math.min(...ys);
      if (placedWidth < 6 || placedHeight < 6) continue;
      images.push({
        bytes,
        x: Math.round(x * 10) / 10,
        y: Math.round(yTop * 10) / 10,
        width: Math.round(placedWidth * 10) / 10,
        height: Math.round(placedHeight * 10) / 10,
      });
    } catch {
      // Skip images that cannot be resolved or re-encoded.
    }
  }
  return images;
}

/** Re-encode a resolved pdf.js image object (bitmap or raw data) as PNG. */
function imageToPng(source: {
  width?: number;
  height?: number;
  bitmap?: ImageBitmap;
  data?: Uint8Array;
}): Uint8Array | null {
  const width = source.width ?? 0;
  const height = source.height ?? 0;
  if (width <= 0 || height <= 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (source.bitmap) {
    context.drawImage(source.bitmap, 0, 0);
  } else if (source.data && source.data.length >= width * height * 3) {
    const imageData = context.createImageData(width, height);
    const rgba = imageData.data;
    const raw = source.data;
    if (raw.length >= width * height * 4) {
      rgba.set(raw.subarray(0, width * height * 4));
    } else {
      for (let p = 0; p < width * height; p += 1) {
        rgba[p * 4] = raw[p * 3];
        rgba[p * 4 + 1] = raw[p * 3 + 1];
        rgba[p * 4 + 2] = raw[p * 3 + 2];
        rgba[p * 4 + 3] = 255;
      }
    }
    context.putImageData(imageData, 0, 0);
  } else {
    return null;
  }
  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Detect horizontal rules (section underlines, divider lines) by scanning a
 * low-resolution render of the page for thin rows of continuous dark pixels
 * spanning a large part of the content width. This catches rules drawn as
 * strokes or fills, including ones hidden inside form XObjects that the
 * operator list does not expose.
 */
async function extractRules(
  page: object,
  viewport: { width: number; height: number },
): Promise<PageRule[]> {
  const renderable = page as {
    render: (params: {
      canvasContext: CanvasRenderingContext2D;
      canvas: HTMLCanvasElement;
      viewport: unknown;
    }) => { promise: Promise<unknown> };
    getViewport: (params: { scale: number }) => { width: number; height: number };
  };
  try {
    const scale = 1.5;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width * scale);
    canvas.height = Math.ceil(viewport.height * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await renderable.render({
      canvasContext: context,
      canvas,
      viewport: renderable.getViewport({ scale }),
    }).promise;
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const width = canvas.width;
    const height = canvas.height;
    const isDark = (x: number, y: number): boolean => {
      const offset = (y * width + x) * 4;
      return (
        data[offset] < 130 && data[offset + 1] < 130 && data[offset + 2] < 130
      );
    };

    const minWidth = Math.max(width * 0.35, 120);
    const rules: PageRule[] = [];
    let y = 0;
    while (y < height) {
      // Longest dark run in this pixel row.
      let runStart = -1;
      let runLength = 0;
      let bestStart = -1;
      let bestLength = 0;
      for (let x = 0; x < width; x += 1) {
        if (isDark(x, y)) {
          if (runStart < 0) runStart = x;
          runLength += 1;
          if (runLength > bestLength) {
            bestLength = runLength;
            bestStart = runStart;
          }
        } else {
          runLength = 0;
        }
      }
      if (bestLength >= minWidth) {
        const middleX = bestStart + Math.floor(bestLength / 2);
        let thickness = 1;
        while (
          y + thickness < height &&
          isDark(middleX, y + thickness) &&
          thickness <= 4
        ) {
          thickness += 1;
        }
        // Isolation: the rows just outside the band must be light at the
        // middle (rules are thin lines, not text or filled areas).
        const aboveLight = y === 0 || !isDark(middleX, y - 1);
        const belowLight = y + thickness >= height || !isDark(middleX, y + thickness);
        if (thickness <= 4 && aboveLight && belowLight) {
          rules.push({
            y: Math.round((y / scale) * 10) / 10,
            x0: Math.round((bestStart / scale) * 10) / 10,
            x1: Math.round(((bestStart + bestLength) / scale) * 10) / 10,
          });
        }
        y += thickness;
      } else {
        y += 1;
      }
    }
    return rules;
  } catch {
    return [];
  }
}

/**
 * Collapse glyphs re-painted on top of each other by text-effect layers.
 * Designer exports (Canva, Word glow/animation effects) paint every element
 * several to dozens of times, often as a sweep: pass after pass the same
 * string is drawn at a slightly different position, and the final pass is
 * the state the reader sees. Per glyph key (text + x bucket + size), paints
 * are walked backwards in stream order collecting the "final-state suffix":
 * the run of trailing paints whose positions are all distinct. Each true
 * position appears exactly once in that suffix (its final-pass paint), while
 * every earlier-pass paint collides in y with a collected one and stops the
 * walk. That keeps genuine repetitions (list bullets, repeated words),
 * collapses effect copies onto the rendered positions, and preserves
 * single-paint text such as annotation layers.
 */
export interface DedupeOverlayItem {
  text: string;
  x: number;
  y: number;
  size: number;
  seq: number;
}

export function dedupeOverlayItems<T extends DedupeOverlayItem>(
  items: T[],
): T[] {
  const X_GRID = 0.6;
  const Y_COLLIDE = 3;
  const groups = new Map<string, T[]>();
  const plain: T[] = [];
  for (const item of items) {
    if (item.text.trim().length === 0) {
      plain.push(item);
      continue;
    }
    const key = `${item.text}|${Math.round(item.x / X_GRID)}|${item.size.toFixed(1)}`;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }

  const kept: T[] = [];
  for (const paints of groups.values()) {
    paints.sort((a, b) => a.seq - b.seq);
    const collected: T[] = [];
    for (let i = paints.length - 1; i >= 0; i -= 1) {
      const paint = paints[i];
      if (collected.some((c) => Math.abs(c.y - paint.y) < Y_COLLIDE)) break;
      collected.push(paint);
    }
    kept.push(...collected);
  }
  kept.push(...plain);
  kept.sort((a, b) => a.y - b.y || a.x - b.x);
  return kept;
}

/** Resume date/duration fragments recognized in a right-aligned cluster. */
const DATE_HINT =
  /(?:19|20)\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?|\d+\s*months?|present|ongoing/i;

/**
 * Split a visual line into main text and a right-aligned trailing cluster
 * (port of the service `_split_right_cluster`). Resumes right-align dates on
 * the same line as the entry text. The cluster must start beyond 62% of the
 * page width, be separated from the main text by a clear gap and look like a
 * date/duration. Returns the main items plus the right text.
 */
function splitRightCluster(
  tokens: RawItem[],
  pageWidth: number,
): { main: RawItem[]; rightText: string } {
  const visible = tokens.filter((token) => token.text.trim().length > 0);
  if (
    visible.length < 2 ||
    visible[visible.length - 1].x < pageWidth * 0.62
  ) {
    return { main: tokens, rightText: "" };
  }
  let split = -1;
  for (let index = 1; index < visible.length; index += 1) {
    if (
      visible[index].x > pageWidth * 0.62 &&
      visible[index].x - visible[index - 1].endX > 24
    ) {
      split = index;
      break;
    }
  }
  if (split < 0) {
    return { main: tokens, rightText: "" };
  }
  const right = visible.slice(split);
  const rightText = right.map((token) => token.text).join(" ").trim();
  if (!rightText || rightText.length > 60 || !DATE_HINT.test(rightText)) {
    return { main: tokens, rightText: "" };
  }
  const main = visible.slice(0, split);
  if (main.length === 0 || main[main.length - 1].endX > pageWidth * 0.78) {
    return { main: tokens, rightText: "" };
  }
  return { main, rightText };
}

/**
 * Group raw items into visual lines by vertical proximity (modeled on the
 * service `_group_lines`): an item joins the current line when its baseline y
 * sits within `max(1.5, min(3, size * 0.2))` of the line's median baseline.
 * pdf.js items on one visual line share an exact baseline, so this tight,
 * size-aware threshold reliably separates neighbouring lines even when
 * text-effect layers leave strays between them.
 */
function clusterLines(items: RawItem[], pageWidth: number): LayoutLine[] {
  const lines: LayoutLine[] = [];
  let current: RawItem[] = [];

  const flush = () => {
    if (current.length === 0) return;
    current.sort((a, b) => a.x - b.x);
    const { main, rightText } = splitRightCluster(current, pageWidth);
    const merged: LayoutItem[] = [];
    const runs: RunSegment[] = [];
    let text = "";
    let previous: RawItem | null = null;
    for (const item of main) {
      if (previous) {
        const gap = item.x - previous.endX;
        if (gap > item.size * 0.2) {
          text += " ";
          runs.push({ text: " " });
          // Preserve large gaps so the spreadsheet builder can find columns.
          merged.push({ text: "", x: previous.endX, endX: item.x, size: item.size });
        }
      }
      merged.push({
        text: item.text,
        x: item.x,
        endX: item.endX,
        size: item.size,
      });
      text += item.text;
      runs.push({
        text: item.text,
        size: item.size,
        ...(item.color ? { color: item.color } : {}),
        ...(item.link ? { link: item.link } : {}),
        ...(item.bold ? { bold: true } : {}),
      });
      previous = item;
    }
    const line: LayoutLine = {
      y: current[0].y,
      x: main.length > 0 ? main[0].x : 0,
      items: merged.filter((item) => item.text.length > 0),
      runs,
      text: text.replace(/\s+/g, " ").trim(),
      size: Math.max(...main.map((item) => item.size)),
      endX: main.length > 0 ? Math.max(...main.map((item) => item.endX)) : 0,
    };
    if (rightText) line.rightText = rightText;
    // Title/contact blocks are centred on the page in the source: their
    // midpoint sits on the page centre and they span a moderate width
    // (full-width body lines that happen to straddle the centre are not
    // centred, and short wrapped fragments are not either).
    const midX = (line.x + line.endX) / 2;
    const lineWidth = line.endX - line.x;
    if (
      !rightText &&
      Math.abs(midX - pageWidth / 2) <= 6 &&
      lineWidth >= pageWidth * 0.3 &&
      lineWidth <= pageWidth * 0.65
    ) {
      line.centered = true;
    }
    lines.push(line);
    current = [];
  };

  for (const item of items) {
    if (current.length > 0) {
      const sorted = [...current].sort((a, b) => a.y - b.y);
      const medianY = sorted[Math.floor(sorted.length / 2)].y;
      const threshold = Math.max(1.5, Math.min(3, item.size * 0.2));
      // Two items that overlap horizontally but sit on clearly different
      // baselines are different lines glued by a sub-threshold offset
      // (designer exports). Never join them into one line.
      const overlapsPrevious = current.some(
        (other) =>
          item.x < other.endX - 1 &&
          other.x < item.endX - 1 &&
          Math.abs(item.y - other.y) > 1.2,
      );
      if (Math.abs(item.y - medianY) <= threshold && !overlapsPrevious) {
        current.push(item);
        continue;
      }
      flush();
    }
    current = [item];
  }
  flush();
  return lines;
}

/**
 * Honest guard: a PDF whose pages contain (almost) no selectable text cannot
 * be converted to Office formats without OCR.
 */
export function assertSelectableText(document: LayoutDocument): void {
  const perPage =
    document.pages.length === 0
      ? 0
      : document.totalCharacters / document.pages.length;
  if (perPage < 20) {
    throw new ConversionError(
      "scanned-pdf",
      "This PDF has no selectable text - it looks like scanned images. Run it through APOS OCR first, then convert the result.",
    );
  }
}
