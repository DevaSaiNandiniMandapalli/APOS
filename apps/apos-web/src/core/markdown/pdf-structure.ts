import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import type {
  PdfLine,
  PdfMarkdownBlock,
  PdfMarkdownOptions,
  PdfPageMapEntry,
  PdfPageModel,
  PdfTable,
  PdfTextBlock,
  PdfTextItem,
} from "./pdf-markdown-types";

interface RowModel {
  y: number;
  cells: string[];
  x0: number;
  x1: number;
  fontSize: number;
  maxGap: number;
}

interface ColumnInfo {
  count: 1 | 2;
  boundary?: number;
  ambiguous?: boolean;
}

export interface StructureResult {
  blocks: PdfMarkdownBlock[];
  warnings: ConversionWarning[];
  pageMap: PdfPageMapEntry[];
  emptyPages: number[];
  tableCount: number;
  imageCount: number;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function weightedMedian(values: Array<{ value: number; weight: number }>): number {
  if (values.length === 0) return 10;
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, item) => sum + Math.max(1, item.weight), 0);
  let running = 0;
  for (const item of sorted) {
    running += Math.max(1, item.weight);
    if (running >= total / 2) return item.value;
  }
  return sorted[sorted.length - 1].value;
}

function joinLineItems(items: PdfTextItem[]): string {
  let text = "";
  let previousEnd: number | null = null;
  for (const item of items) {
    if (
      text &&
      previousEnd !== null &&
      (item.x - previousEnd > 1.2 ||
        /[.!?]$/.test(text) ||
        (/\d$/.test(text) && /^[A-Z]/.test(item.text)))
    ) {
      text += " ";
    }
    text += item.text;
    previousEnd = item.x + item.width;
  }
  return normalizeText(text);
}

/**
 * Group text items into line fragments. Items with the same baseline are
 * grouped, then split at large horizontal gaps so two columns do not merge.
 */
export function buildLines(items: PdfTextItem[], rotation = 0): PdfLine[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Array<{ y: number; items: PdfTextItem[]; fontSize: number }> = [];
  for (const item of sorted) {
    const last = rows[rows.length - 1];
    const tolerance = Math.max(2, Math.min(5, item.height * 0.3));
    if (last && Math.abs(last.y - item.y) <= Math.max(tolerance, last.fontSize * 0.3)) {
      last.items.push(item);
      last.fontSize = Math.max(last.fontSize, item.height);
    } else {
      rows.push({ y: item.y, items: [item], fontSize: item.height });
    }
  }

  const lines: PdfLine[] = [];
  for (const row of rows) {
    const ordered = [...row.items].sort((a, b) =>
      rotation === 90 ? b.x - a.x : a.x - b.x,
    );
    let current: PdfTextItem[] = [];
    const flush = () => {
      if (current.length === 0) return;
      const text = joinLineItems(current);
      if (!text) {
        current = [];
        return;
      }
      const x0 = Math.min(...current.map((item) => item.x));
      const x1 = Math.max(...current.map((item) => item.x + item.width));
      const fontSize = weightedMedian(
        current.map((item) => ({ value: item.height, weight: item.text.length })),
      );
      lines.push({
        page: current[0].page,
        y: weightedMedian(current.map((item) => ({ value: item.y, weight: 1 }))),
        x0,
        x1,
        text,
        items: current,
        fontSize,
        column: -1,
      });
      current = [];
    };

    for (const item of ordered) {
      if (current.length === 0) {
        current.push(item);
        continue;
      }
      const previous = current[current.length - 1];
      const gap = item.x - (previous.x + previous.width);
      const threshold = Math.max(28, Math.max(previous.height, item.height) * 2.2);
      if (gap > threshold) {
        flush();
        current.push(item);
      } else {
        current.push(item);
      }
    }
    flush();
  }
  return lines;
}

function buildRows(items: PdfTextItem[]): RowModel[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Array<{ y: number; items: PdfTextItem[]; fontSize: number }> = [];
  for (const item of sorted) {
    const last = rows[rows.length - 1];
    const tolerance = Math.max(2, Math.min(5, item.height * 0.3));
    if (last && Math.abs(last.y - item.y) <= Math.max(tolerance, last.fontSize * 0.3)) {
      last.items.push(item);
      last.fontSize = Math.max(last.fontSize, item.height);
    } else {
      rows.push({ y: item.y, items: [item], fontSize: item.height });
    }
  }

  const result: RowModel[] = [];
  for (const row of rows) {
    const ordered = [...row.items].sort((a, b) => a.x - b.x);
    const cells: string[] = [];
    let current: PdfTextItem[] = [];
    let cellX0 = 0;
    let cellX1 = 0;
    let maxGap = 0;
    let firstX0 = 0;
    let lastX1 = 0;

    const flushCell = () => {
      const text = normalizeText(current.map((item) => item.text).join(" "));
      if (text) cells.push(text);
      current = [];
    };

    for (const item of ordered) {
      if (current.length === 0) {
        current.push(item);
        cellX0 = item.x;
        cellX1 = item.x + item.width;
        if (!firstX0) firstX0 = item.x;
        lastX1 = item.x + item.width;
        continue;
      }
      const previous = current[current.length - 1];
      const gap = item.x - (previous.x + previous.width);
      const threshold = Math.max(12, Math.max(previous.height, item.height) * 1.05);
      if (gap > threshold) {
        maxGap = Math.max(maxGap, gap);
        flushCell();
        current.push(item);
        cellX0 = item.x;
        cellX1 = item.x + item.width;
      } else {
        current.push(item);
        cellX1 = item.x + item.width;
      }
      lastX1 = Math.max(lastX1, item.x + item.width);
    }
    flushCell();
    if (cells.length >= 2) {
      result.push({
        y: row.y,
        cells,
        x0: firstX0 || cellX0,
        x1: lastX1 || cellX1,
        fontSize: row.fontSize,
        maxGap,
      });
    }
  }
  return result;
}

/**
 * Detect only conservative tables: at least three rows with a stable column
 * count and a plausible non-empty header. Ambiguous geometry is left as text.
 */
export function detectTables(
  page: PdfPageModel,
  enabled: boolean,
  warnings: ConversionWarning[],
): PdfTable[] {
  if (!enabled) return [];
  const rows = buildRows(page.items);
  const tables: PdfTable[] = [];
  let tableWarningAdded = false;

  for (let index = 0; index < rows.length; index += 1) {
    const columnCount = rows[index].cells.length;
    if (columnCount < 2) continue;
    let end = index + 1;
    while (end < rows.length) {
      const previous = rows[end - 1];
      const current = rows[end];
      const verticalGap = current.y - previous.y;
      if (
        current.cells.length !== columnCount ||
        verticalGap > Math.max(42, previous.fontSize * 3.2)
      ) {
        break;
      }
      end += 1;
    }
    const run = rows.slice(index, end);
    if (run.length < 3) continue;
    if (columnCount === 2 && Math.max(...run.map((row) => row.maxGap)) > page.width * 0.15) {
      continue;
    }
    if (!run[0].cells.every((cell) => cell.trim().length > 0)) continue;
    const allCells = run.flatMap((row) => row.cells);
    const lengths = allCells.map((cell) => cell.length).sort((a, b) => a - b);
    const medianCellLength = lengths[Math.floor(lengths.length / 2)] ?? 0;
    const hasNumericCell = allCells.some((cell) =>
      /^[\s$€£¥(+-]?[\d.,%()]+$/.test(cell.trim()),
    );
    if (!hasNumericCell && medianCellLength > 22) continue;
    const rowLimit = Math.min(run.length, CONVERSION_LIMITS.pdfToMarkdownMaxTableRows);
    const cellLimit = CONVERSION_LIMITS.pdfToMarkdownMaxTableCells;
    let cellsUsed = 0;
    const normalizedRows: string[][] = [];
    for (const row of run.slice(0, rowLimit)) {
      const next: string[] = [];
      for (let column = 0; column < columnCount; column += 1) {
        if (cellsUsed >= cellLimit) break;
        next.push(normalizeText(row.cells[column] ?? ""));
        cellsUsed += 1;
      }
      normalizedRows.push(next);
    }
    if (rowLimit < run.length || cellsUsed >= cellLimit) {
      warnings.push({
        code: "table-limit",
        message: `Page ${page.pageNumber}: a detected table was capped to keep the output bounded.`,
      });
    }
    tables.push({
      page: page.pageNumber,
      rows: normalizedRows,
      header: true,
      top: run[0].y - run[0].fontSize,
      bottom: run[run.length - 1].y + run[run.length - 1].fontSize,
      x0: Math.min(...run.map((row) => row.x0)),
      x1: Math.max(...run.map((row) => row.x1)),
      confidence: columnCount >= 3 ? "high" : "medium",
    });
    if (!tableWarningAdded) {
      warnings.push({
        code: "table-heuristic",
        message: `Page ${page.pageNumber}: a simple table was detected. The first row is used as the Markdown header; merged or irregular tables may fall back to text.`,
      });
      tableWarningAdded = true;
    }
    index = end - 1;
  }
  return tables;
}

function lineInsideTable(line: PdfLine, tables: PdfTable[]): boolean {
  return tables.some(
    (table) =>
      line.y >= table.top - 2 &&
      line.y <= table.bottom + 2 &&
      line.x1 > table.x0 - 2 &&
      line.x0 < table.x1 + 2,
  );
}

export function detectColumns(
  lines: PdfLine[],
  pageWidth: number,
): ColumnInfo {
  const candidates = lines.filter(
    (line) =>
      line.text.length >= 20 &&
      line.x1 - line.x0 < pageWidth * 0.72 &&
      line.x1 - line.x0 > 0,
  );
  if (candidates.length < 6) return { count: 1 };

  const clusters: Array<{ x0: number; count: number }> = [];
  for (const line of [...candidates].sort((a, b) => a.x0 - b.x0)) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(line.x0 - last.x0) <= 14) {
      last.count += 1;
    } else {
      clusters.push({ x0: line.x0, count: 1 });
    }
  }
  const significant = clusters.filter((cluster) => cluster.count >= 3);
  if (significant.length > 2) {
    return { count: 1, ambiguous: true };
  }
  if (significant.length !== 2) return { count: 1 };
  const gap = significant[1].x0 - significant[0].x0;
  if (gap < pageWidth * 0.22) return { count: 1 };
  return {
    count: 2,
    boundary: (significant[0].x0 + significant[1].x0) / 2,
  };
}

export function orderPageLines(
  lines: PdfLine[],
  columns: ColumnInfo,
  pageWidth: number,
  warnings: ConversionWarning[],
  pageNumber: number,
): PdfLine[] {
  const fallback = [...lines].sort((a, b) => a.y - b.y || a.x0 - b.x0);
  if (columns.count === 1 || columns.boundary === undefined) return fallback;

  for (const line of lines) {
    line.column =
      line.x1 - line.x0 > pageWidth * 0.55
        ? -1
        : line.x0 < columns.boundary
          ? 0
          : 1;
  }
  const leftAll = lines.filter((line) => line.column === 0);
  const rightAll = lines.filter((line) => line.column === 1);
  if (leftAll.length < 2 || rightAll.length < 2) return fallback;

  // Only the overlapping vertical range is a true side-by-side region.
  // Headings above it and notes below it must remain full-width flow content.
  const columnTop = Math.max(
    Math.min(...leftAll.map((line) => line.y)),
    Math.min(...rightAll.map((line) => line.y)),
  );
  const columnBottom = Math.min(
    Math.max(...leftAll.map((line) => line.y)),
    Math.max(...rightAll.map((line) => line.y)),
  );
  if (columnTop >= columnBottom) return fallback;

  const above = lines
    .filter((line) => line.y < columnTop - 2)
    .sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const below = lines
    .filter((line) => line.y > columnBottom + 2)
    .sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const inside = lines.filter(
    (line) => line.y >= columnTop - 2 && line.y <= columnBottom + 2,
  );
  const insideFull = inside.filter((line) => line.column === -1);
  if (insideFull.length > 0) {
    warnings.push({
      code: "column-ambiguous",
      message: `Page ${pageNumber}: a full-width line crosses the detected column region. Top-to-bottom order was used with a warning.`,
    });
    return fallback;
  }

  const left = inside
    .filter((line) => line.column === 0)
    .sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const right = inside
    .filter((line) => line.column === 1)
    .sort((a, b) => a.y - b.y || a.x0 - b.x0);
  if (left.length < 2 || right.length < 2) return fallback;

  const ordered = [...above, ...left, ...right, ...below];
  warnings.push({
    code: "column-detected",
    message: `Page ${pageNumber}: a clear two-column layout was detected and read column by column. Complex layouts may still differ from the visual order.`,
  });
  return ordered;
}

export function detectHeadingLevel(
  text: string,
  fontSize: number,
  bodySize: number,
): 1 | 2 | 3 | null {
  const clean = normalizeText(text);
  if (!clean || clean.length > 120 || bodySize <= 0) return null;
  if (/^\d{1,4}$/.test(clean)) return null;
  const ratio = fontSize / bodySize;
  if (ratio >= 1.5) return 1;
  if (ratio >= 1.3) return 2;
  if (ratio >= 1.16 && clean.length <= 90 && !clean.endsWith(".")) return 3;
  return null;
}

/** Cluster heading sizes into at most three relative levels. */
export function buildHeadingClusters(sizes: number[]): number[][] {
  const unique = [...new Set(sizes.map((size) => Math.round(size * 10) / 10))]
    .filter((size) => size > 0)
    .sort((a, b) => b - a);
  const clusters: number[][] = [];
  for (const size of unique) {
    const last = clusters[clusters.length - 1];
    if (last && last[0] - size <= last[0] * 0.15) {
      last.push(size);
    } else {
      clusters.push([size]);
    }
  }
  return clusters;
}

export function headingLevelForSize(
  size: number,
  clusters: number[][],
): 1 | 2 | 3 | null {
  const rounded = Math.round(size * 10) / 10;
  const index = clusters.findIndex((cluster) =>
    cluster.some((candidate) => Math.abs(candidate - rounded) <= 0.6),
  );
  if (index < 0) return null;
  return Math.min(3, index + 1) as 1 | 2 | 3;
}

export interface ParsedListLine {
  ordered: boolean;
  depth: number;
  text: string;
  marker?: string;
}

export function parseListLine(line: PdfLine, baseX: number): ParsedListLine | null {
  const text = line.text.trim();
  const bullet = text.match(/^([-*+•●◦▪▫‣·])\s+(.+)$/);
  if (bullet) {
    return {
      ordered: false,
      depth: Math.max(0, Math.min(4, Math.round((line.x0 - baseX) / 24))),
      text: bullet[2],
    };
  }
  const ordered = text.match(/^(\d{1,3})[.)]\s+(.+)$/);
  if (ordered) {
    return {
      ordered: true,
      depth: Math.max(0, Math.min(4, Math.round((line.x0 - baseX) / 24))),
      text: ordered[2],
      marker: ordered[1],
    };
  }
  const lettered = text.match(/^([a-zA-Z])[.)]\s+(.+)$/);
  if (lettered) {
    return {
      ordered: true,
      depth: Math.max(0, Math.min(4, Math.round((line.x0 - baseX) / 24))),
      text: lettered[2],
    };
  }
  return null;
}

function repeatKey(text: string): string {
  return normalizeText(text.toLowerCase())
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectRepeatedHeaderFooter(pages: PdfPageModel[]): Set<string> {
  const occurrences = new Map<string, Set<number>>();
  for (const page of pages) {
    const ordered = [...page.lines].sort((a, b) => a.y - b.y);
    const candidates = [...ordered.slice(0, 2), ...ordered.slice(-2)];
    for (const line of candidates) {
      if (normalizeText(line.text).length < 3) continue;
      const key = repeatKey(line.text);
      if (!occurrences.has(key)) occurrences.set(key, new Set());
      occurrences.get(key)?.add(page.pageNumber);
    }
  }
  return new Set(
    [...occurrences.entries()]
      .filter(([, pageSet]) => pageSet.size >= 2)
      .map(([key]) => key),
  );
}

function isHeaderFooter(
  line: PdfLine,
  page: PdfPageModel,
  repeated: Set<string>,
): boolean {
  if (normalizeText(line.text).length < 3) return false;
  const bodySize = weightedMedian(
    page.lines.map((item) => ({
      value: item.fontSize,
      weight: item.text.length,
    })),
  );
  if (line.fontSize > bodySize * 1.14) return false;
  const nearEdge = line.y > page.height * 0.88 || line.y < page.height * 0.12;
  return nearEdge && repeated.has(repeatKey(line.text));
}

function linkForLine(line: PdfLine, page: PdfPageModel): string | undefined {
  let best: { url: string; overlap: number } | null = null;
  for (const link of page.links) {
    const vertical =
      line.y >= link.y0 - line.fontSize &&
      line.y <= link.y1 + line.fontSize;
    if (!vertical) continue;
    const overlap = Math.max(
      0,
      Math.min(line.x1, link.x1) - Math.max(line.x0, link.x0),
    );
    const ratio = overlap / Math.max(1, line.x1 - line.x0);
    if (ratio >= 0.5 && (!best || ratio > best.overlap)) {
      best = { url: link.url, overlap: ratio };
    }
  }
  return best?.url;
}

function joinParagraphText(left: string, right: string): string {
  if (!left) return right;
  if (!right) return left;
  if (/[-–—]$/.test(left) && /^[a-z]/.test(right)) return `${left}${right}`;
  return `${left} ${right}`;
}

export function buildMarkdownBlocks(
  pages: PdfPageModel[],
  options: PdfMarkdownOptions,
): StructureResult {
  const warnings: ConversionWarning[] = [];
  const blocks: PdfMarkdownBlock[] = [];
  const pageMap: PdfPageMapEntry[] = [];
  const emptyPages: number[] = [];
  for (const page of pages) {
    page.lines = buildLines(page.items, page.rotation);
    if (page.rotation !== 0) {
      warnings.push({
        code: "rotated-page",
        message: `Page ${page.pageNumber}: rotated content was normalized through the PDF viewport; text order may differ from the unrotated source.`,
      });
    }
  }
  const repeated = detectRepeatedHeaderFooter(pages);
  const bodySize = weightedMedian(
    pages.flatMap((page) =>
      page.lines.map((line) => ({
        value: line.fontSize,
        weight: line.text.length,
      })),
    ),
  );
  const headingClusters = buildHeadingClusters(
    pages.flatMap((page) =>
      page.lines
        .filter(
          (line) =>
            line.fontSize > bodySize * 1.14 &&
            line.text.length <= 120 &&
            !/^\d{1,4}$/.test(line.text.trim()),
        )
        .map((line) => line.fontSize),
    ),
  );
  let order = 0;
  let tableCount = 0;
  let imageCount = 0;
  let headerFooterWarning = false;

  for (const page of pages) {
    const tables = detectTables(page, options.detectTables, warnings);
    tableCount += tables.length;
    const textLines = page.lines.filter((line) => !lineInsideTable(line, tables));
    const columns = detectColumns(textLines, page.width);
    if (columns.ambiguous) {
      warnings.push({
        code: "column-ambiguous",
        message: `Page ${page.pageNumber}: multiple column-like x positions were detected. Top-to-bottom order was used with a warning.`,
      });
    }
    const ordered = orderPageLines(
      textLines,
      columns,
      page.width,
      warnings,
      page.pageNumber,
    );
    const pageBlocks: PdfMarkdownBlock[] = [];

    type Element =
      | { kind: "line"; y: number; line: PdfLine }
      | { kind: "table"; y: number; table: PdfTable };
    const elements: Element[] = ordered.map((line) => ({
      kind: "line" as const,
      y: line.y,
      line,
    }));
    for (const table of tables) {
      elements.push({ kind: "table" as const, y: table.top, table });
    }
    if (columns.count === 1) {
      elements.sort((a, b) => a.y - b.y);
    } else if (tables.length > 0) {
      warnings.push({
        code: "table-column-placement",
        message: `Page ${page.pageNumber}: a table was found alongside a multi-column layout. Table placement is approximate.`,
      });
    }

    let paragraph: PdfTextBlock | null = null;
    let pageHasHeaderFooter = false;
    let paragraphLastY = 0;
    let paragraphX0 = 0;
    let paragraphColumn = -1;
    let listBlock: PdfTextBlock | null = null;
    let listBaseX = 0;
    let listLastY = 0;
    let listX0 = 0;

    const push = (block: PdfTextBlock | PdfMarkdownBlock) => {
      pageBlocks.push(block);
      blocks.push(block);
      order += 1;
    };
    const flushParagraph = () => {
      if (paragraph) {
        push(paragraph);
        paragraph = null;
        paragraphX0 = 0;
        paragraphColumn = -1;
      }
    };
    const flushList = () => {
      listBlock = null;
    };

    for (const element of elements) {
      if (element.kind === "table") {
        flushParagraph();
        flushList();
        const block: PdfMarkdownBlock = {
          kind: "table",
          page: page.pageNumber,
          order: order,
          table: element.table,
          confidence: element.table.confidence,
        };
        pageBlocks.push(block);
        blocks.push(block);
        order += 1;
        continue;
      }

      const line = element.line;
      const lineHeaderFooter = isHeaderFooter(line, page, repeated);
      if (lineHeaderFooter) pageHasHeaderFooter = true;
      const parsedList = parseListLine(line, listBlock ? listBaseX : line.x0);
      if (parsedList) {
        flushParagraph();
        const block: PdfTextBlock = {
          kind: "list",
          page: page.pageNumber,
          order: order,
          text: parsedList.text,
          ordered: parsedList.ordered,
          depth: parsedList.depth,
          marker: parsedList.marker,
          confidence: "medium",
          isHeaderFooter: lineHeaderFooter,
        };
        pageBlocks.push(block);
        blocks.push(block);
        order += 1;
        listBlock = block;
        listBaseX = line.x0;
        listLastY = line.y;
        listX0 = line.x0;
        continue;
      }

      if (listBlock) {
        const gap = line.y - listLastY;
        const lineHeight = Math.max(8, line.fontSize * 1.2);
        if (
          !lineHeaderFooter &&
          gap <= lineHeight * 1.55 &&
          line.x0 >= listX0 - 4
        ) {
          listBlock.text = joinParagraphText(listBlock.text, line.text);
          listLastY = line.y;
          continue;
        }
        flushList();
      }

      const headerCandidate =
        lineHeaderFooter ||
        (line.y > page.height * 0.91 || line.y < page.height * 0.09) &&
          /^\d{1,4}$/.test(line.text.trim());
      const heading =
        options.detectHeadings &&
        !headerCandidate &&
        line.text.length <= 120 &&
        line.fontSize > bodySize * 1.14 &&
        !/^\d{1,4}$/.test(line.text.trim())
          ? headingLevelForSize(line.fontSize, headingClusters)
          : null;

      if (heading) {
        flushParagraph();
        push({
          kind: "heading",
          page: page.pageNumber,
          order: order,
          text: line.text,
          level: heading,
          confidence: "medium",
          isHeaderFooter: lineHeaderFooter,
        });
        continue;
      }

      const linkUrl = options.preserveLinks ? linkForLine(line, page) : undefined;
      if (paragraph) {
        const gap = line.y - paragraphLastY;
        const lineHeight = Math.max(8, line.fontSize * 1.2);
        const sameColumn = line.column === paragraphColumn;
        const aligned = Math.abs(line.x0 - paragraphX0) < 30;
        if (
          sameColumn &&
          gap <= lineHeight * 1.6 &&
          aligned &&
          !linkUrl &&
          !paragraph.linkUrl
        ) {
          paragraph.text = joinParagraphText(paragraph.text, line.text);
          paragraphLastY = line.y;
          continue;
        }
        flushParagraph();
      }

      paragraph = {
        kind: "paragraph",
        page: page.pageNumber,
        order: order,
        text: line.text,
        confidence: "medium",
        isHeaderFooter: lineHeaderFooter,
        linkUrl,
      };
      paragraphX0 = line.x0;
      paragraphColumn = line.column;
      paragraphLastY = line.y;
    }
    flushParagraph();
    flushList();

    for (const image of page.images) {
      const block: PdfMarkdownBlock = {
        kind: "image",
        page: page.pageNumber,
        order: order,
        image,
        confidence: "medium",
      };
      pageBlocks.push(block);
      blocks.push(block);
      order += 1;
      imageCount += 1;
    }

    const characters = pageBlocks.reduce((sum, block) => {
      if (block.kind === "table") {
        return sum + block.table.rows.flat().join(" ").length;
      }
      if (block.kind === "image") return sum;
      return sum + block.text.length;
    }, 0);
    const pageHasText = pageBlocks.some(
      (block) => block.kind === "paragraph" || block.kind === "heading" || block.kind === "list",
    );
    if (!pageHasText) emptyPages.push(page.pageNumber);
    pageMap.push({
      page: page.pageNumber,
      blocks: pageBlocks.length,
      characters,
      empty: !pageHasText,
      tables: tables.length,
      images: page.images.length,
      columns: columns.count,
    });
    if (pageBlocks.length === 0) {
      warnings.push({
        code: "empty-page",
        message: `Page ${page.pageNumber}: no selectable text or image references were found.`,
      });
    }
    if (pageHasHeaderFooter && options.headerFooterMode === "flag" && !headerFooterWarning) {
      warnings.push({
        code: "header-footer",
        message:
          "Repeated header/footer text was detected near page edges and preserved in the Markdown.",
      });
      headerFooterWarning = true;
    }
  }

  if (tableCount > 0) {
    warnings.push({
      code: "table-approximate",
      message:
        "Simple table detection is heuristic. Merged cells, borderless tables and multi-page tables may not be preserved exactly.",
    });
  }
  if (imageCount > 0) {
    warnings.push({
      code: "image-reference-only",
      message:
        "Image references are included, but image binaries are not exported in this phase.",
    });
  }
  return {
    blocks,
    warnings,
    pageMap,
    emptyPages,
    tableCount,
    imageCount,
  };
}
