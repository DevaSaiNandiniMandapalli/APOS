import { getDocument } from "@/core/pdf/pdfjs";
import { ConversionError } from "../conversion-errors";
import { CONVERSION_LIMITS } from "../conversion-limits";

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
}

export interface LayoutLine {
  /** Top edge of the line in PDF points. */
  y: number;
  /** Left edge of the line's main text in PDF points. */
  x: number;
  items: LayoutItem[];
  /** Items joined with natural single spaces. */
  text: string;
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
    const raw: RawItem[] = [];

    for (const item of content.items) {
      if (!("str" in item) || item.str.length === 0) continue;
      const transform = item.transform as number[];
      const size = Math.hypot(transform[2], transform[3]) || item.height || 10;
      const x = transform[4];
      // pdf.js y grows upwards from the bottom; convert to top-down.
      const y = viewport.height - transform[5];
      if (item.str.trim().length === 0) continue;
      raw.push({ x, y, endX: x + item.width, size, text: item.str, seq: raw.length });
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
    let text = "";
    let previous: RawItem | null = null;
    for (const item of main) {
      if (previous) {
        const gap = item.x - previous.endX;
        if (gap > item.size * 0.2) {
          text += " ";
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
      previous = item;
    }
    const line: LayoutLine = {
      y: current[0].y,
      x: main.length > 0 ? main[0].x : 0,
      items: merged.filter((item) => item.text.length > 0),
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
