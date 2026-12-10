/**
 * Click-to-edit text layer for the PDF text editor.
 *
 * Extracts the visible text of a page as positioned lines (in the same
 * display-space coordinates the editor overlays use), so the UI can place an
 * editable text box exactly over any existing text. Export replaces the text
 * visually: an opaque background-matched rectangle hides the original glyphs
 * and the edited text is drawn on top (see addTextOverlays).
 */
import { getDocument, Util } from "@/core/pdf/pdfjs";
import type {
  EditorFontId,
  TextOverlay,
} from "@/core/pdf/pdf-editor-types";

export interface PdfTextLine {
  /** Stable id within one extraction pass (page-scoped). */
  id: string;
  /** Concatenated visible text of the line. */
  text: string;
  /** Display-space (rotated page, scale 1) box, top-left origin, in points. */
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  font: EditorFontId;
  bold: boolean;
  italic: boolean;
}

export interface TextLayerResult {
  lines: PdfTextLine[];
  /** Number of rotated/vertical text pieces that cannot be edited in place. */
  skippedRotated: number;
}

/** Minimal shape of a pdfjs text content item (text items only). */
export interface RawTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
  hasEOL?: boolean;
}

/** Minimal shape of pdfjs text content styles. */
export type RawTextStyles = Record<string, { fontFamily?: string }>;

interface Segment {
  text: string;
  left: number;
  right: number;
  baseline: number;
  fontSize: number;
  font: EditorFontId;
  bold: boolean;
  italic: boolean;
}

function mapFontFamily(family: string | undefined): EditorFontId {
  const value = (family ?? "").toLowerCase();
  if (value.includes("mono") || value.includes("courier")) return "courier";
  if (value.includes("sans")) return "helvetica";
  if (value.includes("times") || value.includes("serif")) return "times";
  return "helvetica";
}

function detectVariant(family: string | undefined): { bold: boolean; italic: boolean } {
  const value = (family ?? "").toLowerCase();
  return {
    bold: value.includes("bold") || value.includes("black"),
    italic: value.includes("italic") || value.includes("oblique"),
  };
}

/**
 * Group raw pdfjs text items into editable lines. Pure function so it can be
 * unit-tested without pdfjs. Coordinates are produced through
 * `Util.transform(viewport.transform, item.transform)` with a scale-1
 * viewport, i.e. rotated display points with a top-left origin.
 */
export function linesFromTextContent(
  items: RawTextItem[],
  styles: RawTextStyles,
  viewportTransform: number[],
  viewportHeight: number,
): TextLayerResult {
  const segments: Segment[] = [];
  let skippedRotated = 0;

  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const tx = Util.transform(viewportTransform, item.transform);
    // Font size in display points: scale of the text matrix's y-axis.
    const fontSize = Math.hypot(tx[2], tx[3]);
    if (!Number.isFinite(fontSize) || fontSize < 1) continue;
    const angle = Math.atan2(tx[1], tx[0]);
    if (Math.abs(angle) > 0.02) {
      skippedRotated += 1;
      continue;
    }
    const style = styles[item.fontName] ?? {};
    const width = Math.abs(item.width);
    segments.push({
      text: item.str,
      left: tx[4],
      right: tx[4] + width,
      baseline: tx[5],
      fontSize,
      font: mapFontFamily(style.fontFamily),
      ...detectVariant(style.fontFamily),
    });
  }

  segments.sort((a, b) =>
    a.baseline - b.baseline || a.left - b.left,
  );

  const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
  // Some PDF generators draw the same text 2-3 times at slightly different
  // offsets (fake bold). A segment is a duplicate when it carries the same
  // text and its cover box overlaps an accepted segment's box by half the
  // shorter box — this also catches offsets larger than the baseline
  // tolerance (real line neighbours never overlap their boxes that much).
  const coverTop = (segment: Segment) => segment.baseline - segment.fontSize * 0.95;
  const coverBottom = (segment: Segment) => segment.baseline + segment.fontSize * 0.3;
  const isDuplicate = (candidate: Segment, accepted: Segment[]): boolean =>
    accepted.some((seg) => {
      if (normalize(candidate.text) !== normalize(seg.text)) {
        return false;
      }
      const overlapX =
        Math.min(candidate.right, seg.right) - Math.max(candidate.left, seg.left);
      const shorterX = Math.min(
        candidate.right - candidate.left,
        seg.right - seg.left,
      );
      if (shorterX <= 0 || overlapX < shorterX * 0.5) return false;
      const overlapY =
        Math.min(coverBottom(candidate), coverBottom(seg)) -
        Math.max(coverTop(candidate), coverTop(seg));
      const shorterY = Math.min(
        coverBottom(candidate) - coverTop(candidate),
        coverBottom(seg) - coverTop(seg),
      );
      return shorterY > 0 && overlapY >= shorterY * 0.5;
    });

  // Drop duplicate-drawn segments before grouping so repeated sentences never
  // reach a line (the resume-style fake-bold case: same text, overlapping
  // box, baseline a fraction of a point apart).
  const visible: Segment[] = [];
  for (const segment of segments) {
    if (isDuplicate(segment, visible)) continue;
    visible.push(segment);
  }

  const lines: PdfTextLine[] = [];
  let current: Segment[] = [];
  const flush = () => {
    if (current.length === 0) return;
    const text = current
      .map((segment, index) => {
        if (index === 0) return segment.text;
        const previous = current[index - 1];
        const gap = segment.left - previous.right;
        const joiner =
          gap > segment.fontSize * 0.15 && !/\s$/.test(previous.text) && !/^\s/.test(segment.text)
            ? " "
            : "";
        return joiner + segment.text;
      })
      .join("");
    const first = current[0];
    const fontSize = Math.max(...current.map((segment) => segment.fontSize));
    // Cover box: ascent (0.9em) above the baseline, descent (0.25em) below,
    // padded slightly so descenders and ascenders are fully hidden.
    const top = first.baseline - fontSize * 0.95;
    const height = fontSize * 1.25;
    lines.push({
      id: `line-${lines.length}`,
      text: text.replace(/\s+/g, " ").trim(),
      x: Math.min(...current.map((segment) => segment.left)),
      y: top,
      width: Math.max(...current.map((segment) => segment.right)) - Math.min(...current.map((segment) => segment.left)),
      height,
      fontSize,
      font: first.font,
      bold: first.bold,
      italic: first.italic,
    });
    current = [];
  };

  for (const segment of visible) {
    if (current.length === 0) {
      current.push(segment);
      continue;
    }
    const previous = current[current.length - 1];
    const sameBaseline =
      Math.abs(segment.baseline - previous.baseline) <=
      Math.max(1.5, segment.fontSize * 0.3);
    const similarSize =
      Math.abs(segment.fontSize - previous.fontSize) <=
      Math.max(previous.fontSize, segment.fontSize) * 0.35;
    const gap = segment.left - previous.right;
    const sameLine = sameBaseline && similarSize && gap < segment.fontSize * 1.6;
    if (sameLine) {
      current.push(segment);
    } else {
      flush();
      current.push(segment);
    }
  }
  flush();

  // viewportHeight is kept in the signature to make the coordinate contract
  // explicit (baseline + descent must stay inside the displayed page).
  void viewportHeight;
  return { lines, skippedRotated };
}

/** Extract the editable text lines of one page (0-based index). */
export async function extractPageTextLines(
  data: Uint8Array,
  pageIndex: number,
): Promise<TextLayerResult> {
  const loadingTask = getDocument({ data });
  const document = await loadingTask.promise;
  try {
    const page = await document.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: RawTextItem[] = [];
    for (const item of content.items) {
      if ("str" in item) {
        items.push(item as unknown as RawTextItem);
      }
    }
    const styles = (content.styles ?? {}) as RawTextStyles;
    return linesFromTextContent(
      items,
      styles,
      viewport.transform,
      viewport.height,
    );
  } finally {
    void loadingTask.destroy();
  }
}

/** Convert an extracted line into a new text overlay that edits it. */
export function overlayFromLine(
  line: PdfTextLine,
  pageIndex: number,
  colors: { text: string; cover: string },
): TextOverlay {
  return {
    id: crypto.randomUUID(),
    pageIndex,
    lineId: line.id,
    x: line.x,
    y: line.y,
    width: Math.max(32, line.width + line.fontSize * 0.4),
    height: line.height,
    text: line.text,
    font: line.font,
    fontSize: Math.round(line.fontSize * 10) / 10,
    color: colors.text,
    opacity: 1,
    rotation: 0,
    align: "left",
    bold: line.bold,
    italic: line.italic,
    lineHeight: 1.2,
    cover: colors.cover,
  };
}
