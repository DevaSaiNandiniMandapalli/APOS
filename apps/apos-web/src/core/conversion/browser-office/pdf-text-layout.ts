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
}

/** One styled stretch of a line, as rendered in the Word output. */
export interface RunSegment {
  text: string;
  color?: string;
  link?: string;
  /** Source font size in points, preserved in the Word run. */
  size?: number;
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
}

export interface LayoutPage {
  pageNumber: number;
  width: number;
  height: number;
  lines: LayoutLine[];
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
  const document = await getDocument({ data: buffer }).promise;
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
    const itemColors = await extractItemColors(page, strItems);
    const links = await extractLinks(page, viewport.height);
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
      raw.push({
        x,
        y,
        endX: x + (item.width ?? 0),
        size,
        text: item.str,
        seq: raw.length,
        ...(color ? { color } : {}),
        ...(link ? { link } : {}),
      });
      totalCharacters += item.str.trim().length;
      const rounded = Math.round(size * 2) / 2;
      sizeCounts.set(rounded, (sizeCounts.get(rounded) ?? 0) + item.str.length);
    }

    raw.sort((a, b) => a.y - b.y || a.x - b.x);
    pages.push({
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      lines: clusterLines(dedupeOverlayItems(raw), viewport.width),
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
async function extractItemColors(
  page: { getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }> },
  items: PdfTextItem[],
): Promise<Array<string | undefined>> {
  const none = new Array<string | undefined>(items.length).fill(undefined);
  let opList;
  try {
    opList = await page.getOperatorList();
  } catch {
    return none;
  }
  const opNames: Record<number, string> = {};
  for (const [name, code] of Object.entries(OPS)) opNames[code as number] = name;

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

/** Normalise a pdf.js colour argument ("#1f3a93" or 0..1 triple) to hex. */
function normalizeColorHex(arg: unknown): string | undefined {
  if (typeof arg === "string" && /^#[0-9a-fA-F]{6}$/.test(arg)) {
    return arg.slice(1).toUpperCase();
  }
  return undefined;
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
export function dedupeOverlayItems(items: RawItem[]): RawItem[] {
  const X_GRID = 0.6;
  const Y_COLLIDE = 3;
  const groups = new Map<string, RawItem[]>();
  const plain: RawItem[] = [];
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

  const kept: RawItem[] = [];
  for (const paints of groups.values()) {
    paints.sort((a, b) => a.seq - b.seq);
    const collected: RawItem[] = [];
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
