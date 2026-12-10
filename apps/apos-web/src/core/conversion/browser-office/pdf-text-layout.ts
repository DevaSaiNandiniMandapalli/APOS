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
  items: LayoutItem[];
  /** Items joined with natural single spaces. */
  text: string;
  /** Largest item size in the line (drives heading detection). */
  size: number;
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
      raw.push({ x, y, endX: x + item.width, size, text: item.str });
      totalCharacters += item.str.trim().length;
      const rounded = Math.round(size * 2) / 2;
      sizeCounts.set(rounded, (sizeCounts.get(rounded) ?? 0) + item.str.length);
    }

    raw.sort((a, b) => a.y - b.y || a.x - b.x);
    pages.push({
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      lines: clusterLines(dedupeOverlayItems(raw)),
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
 * Designer exports (Canva, Word glow/shadow effects) paint every glyph
 * several to dozens of times at (nearly) the same x with sub-point vertical
 * offsets, which would otherwise shred the extracted text into tripled
 * letters and interleaved lines. The first paint in stream order is the real
 * text; later paints of the same glyph within a small vertical window are
 * effect copies and are dropped. The window chains through the stack so an
 * entire glow column collapses.
 */
function dedupeOverlayItems(items: RawItem[]): RawItem[] {
  const Y_WINDOW = 8;
  const X_GRID = 0.6;
  const lastSeenY = new Map<string, number>();
  const kept: RawItem[] = [];
  for (const item of items) {
    if (item.text.trim().length === 0) {
      kept.push(item);
      continue;
    }
    const sizeKey = item.size.toFixed(1);
    const bucket = Math.round(item.x / X_GRID);
    let duplicate = false;
    for (let offset = -1; offset <= 1; offset += 1) {
      const key = `${item.text}|${bucket + offset}|${sizeKey}`;
      const previousY = lastSeenY.get(key);
      if (previousY !== undefined && Math.abs(item.y - previousY) < Y_WINDOW) {
        // Update the anchor so a whole glow stack chains into one drop.
        lastSeenY.set(key, item.y);
        duplicate = true;
        break;
      }
    }
    if (duplicate) continue;
    lastSeenY.set(`${item.text}|${bucket}|${sizeKey}`, item.y);
    kept.push(item);
  }
  return kept;
}

/** Group raw items into visual lines by vertical proximity. */
function clusterLines(items: RawItem[]): LayoutLine[] {  const lines: LayoutLine[] = [];
  let current: RawItem[] = [];
  let currentY = Number.NaN;
  let tolerance = 3;

  const flush = () => {
    if (current.length === 0) return;
    current.sort((a, b) => a.x - b.x);
    const merged: LayoutItem[] = [];
    let text = "";
    let previous: RawItem | null = null;
    for (const item of current) {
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
    lines.push({
      y: current[0].y,
      items: merged.filter((item) => item.text.length > 0),
      text: text.replace(/\s+/g, " ").trim(),
      size: Math.max(...current.map((item) => item.size)),
    });
    current = [];
  };

  for (const item of items) {
    if (Number.isFinite(currentY)) tolerance = Math.max(2, item.size * 0.45);
    if (!Number.isFinite(currentY) || Math.abs(item.y - currentY) <= tolerance) {
      current.push(item);
      currentY = Number.isFinite(currentY)
        ? currentY + (item.y - currentY) * 0.3
        : item.y;
    } else {
      flush();
      current = [item];
      currentY = item.y;
    }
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
