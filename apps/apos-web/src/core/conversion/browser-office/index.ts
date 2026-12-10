import { ConversionError } from "../conversion-errors";
import type {
  ConversionProgress,
  ConversionTarget,
  ConversionWarning,
} from "../conversion-types";
import {
  extractLayoutDocument,
  assertSelectableText,
  type LayoutDocument,
  type LayoutLine,
  type LayoutPage,
} from "./pdf-text-layout";
import { runOcrLayout } from "@/core/ocr/ocr-engine";
import { buildDocx, DOCX_CONTENT_TYPE } from "./docx";
import { buildXlsx, XLSX_CONTENT_TYPE } from "./xlsx";
import { buildPptx, PPTX_CONTENT_TYPE } from "./pptx";

export type OfficeBrowserTarget =
  | "pdf-to-word"
  | "pdf-to-excel"
  | "pdf-to-powerpoint";

export interface BrowserOfficeResult {
  target: ConversionTarget;
  mode: "browser";
  output: {
    name: string;
    mimeType: string;
    size: number;
    blob: Blob;
    objectUrl: string;
  };
  warnings: ConversionWarning[];
  summary: Record<string, string | number | boolean>;
  durationMs: number;
}

const OUTPUT_MIME: Record<OfficeBrowserTarget, string> = {
  "pdf-to-word": DOCX_CONTENT_TYPE,
  "pdf-to-excel": XLSX_CONTENT_TYPE,
  "pdf-to-powerpoint": PPTX_CONTENT_TYPE,
};

/**
 * Merge consecutive OCR lines into paragraph blocks: lines with a tight
 * vertical gap that start at a similar left edge belong to the same
 * paragraph. Column clusters stay separate because their x differs.
 */
function mergeIntoParagraphs(
  lines: { text: string; x: number; endX: number; size: number; y: number }[],
): { text: string; x: number; endX: number; size: number; y: number }[] {
  const sorted = [...lines].sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: typeof sorted = [];
  for (const line of sorted) {
    const previous = merged[merged.length - 1];
    const gap = previous ? line.y - (previous.y + previous.size) : Number.POSITIVE_INFINITY;
    const leftDrift = previous ? Math.abs(line.x - previous.x) : Number.POSITIVE_INFINITY;
    // Columns must also overlap horizontally, so a stray fragment from a
    // neighbouring column never joins this paragraph.
    const overlaps =
      previous && line.x < previous.endX + previous.size * 0.25;
    if (previous && overlaps && gap <= previous.size * 0.8 && leftDrift <= Math.max(24, previous.size * 2)) {
      previous.text = `${previous.text} ${line.text}`;
      previous.endX = Math.max(previous.endX, line.endX);
      previous.size = Math.max(previous.size, line.size);
    } else {
      merged.push({ ...line });
    }
  }
  return merged;
}

/**
 * Left edge of a line's text, skipping a leading standalone bullet marker so
 * hanging-indent continuation lines (which start at the text, not the marker)
 * compare against the right x.
 */
function textStartX(line: LayoutLine): number {
  for (const item of line.items) {
    const trimmed = item.text.trim();
    if (trimmed.length > 0 && !/^[•▪◦‣·]$/.test(trimmed)) return item.x;
  }
  return line.x;
}

/**
 * One merged output block with the bookkeeping the continuation passes need.
 */
interface ParagraphFragment extends LayoutLine {
  /** y of the last line folded into this fragment. */
  lastLineY: number;
  /** Font size of the last line folded into this fragment. */
  lastLineSize: number;
  /** Right edge of the last line folded into this fragment. */
  lastLineEndX: number;
  /** True for standalone title/date rows (right-aligned cluster). */
  row: boolean;
}

/** Continuation geometry rules shared by both merging passes. */
function continuationGapBounds(line: { size: number }, lastLineSize: number): {
  min: number;
  max: number;
} {
  return {
    min: -2,
    max: Math.max(1.5, Math.min(line.size, lastLineSize) * 0.7),
  };
}

/** True when a fragment's first line is a "Label: content" line. */
function startsLabelled(text: string): boolean {
  return LABELLED_LINE.test(text);
}

/** A "Label: content" line starts its own paragraph, like a bold label. */
const LABELLED_LINE = /^[A-Z][A-Za-z0-9&/ ,'()-]{0,30}:\s\S/;

/**
 * Merge consecutive layout lines into paragraph blocks for Word output
 * (port of the service paragraph loop): lines with a tight vertical gap that
 * start at the same left edge and fill the previous line's width continue the
 * same paragraph. Bullets, headings, dates on the right and indentation
 * changes always start a new paragraph. Bare bullet markers land on the
 * following line, like the service's pending-bullet handling. A second pass
 * re-attaches wrapped continuations that sit below a title/date row.
 */
export function mergeLinesIntoParagraphs(
  lines: LayoutLine[],
  pageWidth: number,
  bodySize: number,
): LayoutLine[] {
  const merged: ParagraphFragment[] = [];
  let current: ParagraphFragment | null = null;
  let pendingBullet = "";

  const flushCurrent = () => {
    if (current) {
      merged.push(current);
      current = null;
    }
  };

  for (const line of lines) {
    if (line.text.length === 0 && !line.rightText) continue;
    if (line.text.length === 0) {
      // A right-date fragment on its own line stays its own paragraph.
      flushCurrent();
      merged.push({
        ...line,
        lastLineY: line.y,
        lastLineSize: line.size,
        lastLineEndX: line.endX,
        row: true,
      });
      continue;
    }
    let text = line.text;
    if (/^[•▪◦‣·]$/.test(text.trim()) || /^[-–—]$/.test(text.trim())) {
      const marker = text.trim();
      // A marker that landed off its text line (designer exports shift the
      // bullet glyph away from the entry) belongs to the line it marks:
      // prefer the open/last paragraph whose last line sits just above it.
      const candidate: ParagraphFragment | undefined =
        current ?? merged[merged.length - 1];
      if (
        candidate &&
        !candidate.row &&
        !/^[•▪◦‣·]\s|^[-–—]\s/.test(candidate.text) &&
        candidate.lastLineY >= line.y - 13 &&
        candidate.lastLineY <= line.y + 1
      ) {
        candidate.text = `${marker} ${candidate.text}`;
        candidate.runs = [{ text: `${marker} ` }, ...candidate.runs];
      } else {
        pendingBullet = marker;
      }
      continue;
    }
    let runs = line.runs;
    if (pendingBullet) {
      text = `${pendingBullet} ${text}`;
      runs = [{ text: `${pendingBullet} ` }, ...runs];
      pendingBullet = "";
    }
    if (line.rightText && current) flushCurrent();

    if (line.size >= bodySize * 1.18) {
      // Headings always stand alone.
      flushCurrent();
      merged.push({
        ...line,
        text,
        lastLineY: line.y,
        lastLineSize: line.size,
        lastLineEndX: line.endX,
        row: false,
      });
      continue;
    }

    if (current) {
      const active: LayoutLine = current;
      const fragment = current;
      const gap = line.y - (fragment.lastLineY + fragment.lastLineSize * 1.2);
      const bounds = continuationGapBounds(line, fragment.lastLineSize);
      const bullet = /^[•▪◦‣·]\s+/.test(text) || /^[-–—]\s+\S/.test(text);
      const continuation =
        gap >= bounds.min &&
        gap <= bounds.max &&
        Math.abs(line.size - fragment.lastLineSize) <= 0.5 &&
        Math.abs(line.x - textStartX(active)) <= 8 &&
        fragment.lastLineEndX >= pageWidth * 0.75 &&
        !bullet &&
        !line.centered &&
        !fragment.centered &&
        !LABELLED_LINE.test(text) &&
        !startsLabelled(fragment.text);
      if (!continuation) flushCurrent();
    }
    if (current) {
      const active: ParagraphFragment = current;
      current = {
        ...active,
        text: `${active.text} ${text}`,
        runs: [...active.runs, { text: " " }, ...runs],
        endX: Math.max(active.endX, line.endX),
        size: Math.max(active.size, line.size),
        lastLineY: line.y,
        lastLineSize: line.size,
        lastLineEndX: line.endX,
      };
    } else {
      current = {
        ...line,
        text,
        runs,
        lastLineY: line.y,
        lastLineSize: line.size,
        lastLineEndX: line.endX,
        row: Boolean(line.rightText),
      };
    }
  }
  flushCurrent();

  // Second pass: a wrapped continuation can land below a title/date row (the
  // row flushed the paragraph in the first pass). Re-attach such orphan
  // fragments to the paragraph they continue.
  for (let index = 0; index < merged.length; index += 1) {
    const fragment = merged[index];
    if (fragment.row || fragment.text.length === 0) continue;
    if (fragment.size >= bodySize * 1.18) continue;
    if (/^[•▪◦‣·]\s+/.test(fragment.text) || /^[-–—]\s+\S/.test(fragment.text)) {
      continue;
    }
    if (LABELLED_LINE.test(fragment.text)) continue;
    let targetIndex = index - 1;
    while (targetIndex >= 0 && merged[targetIndex].row) targetIndex -= 1;
    if (targetIndex < 0) continue;
    const target = merged[targetIndex];
    if (target.size >= bodySize * 1.18) continue;
    if (startsLabelled(target.text)) continue;
    const gap =
      fragment.y - (target.lastLineY + target.lastLineSize * 1.2);
    const bounds = continuationGapBounds(fragment, target.lastLineSize);
    if (gap < bounds.min || gap > bounds.max) continue;
    if (Math.abs(fragment.size - target.lastLineSize) > 0.5) continue;
    if (Math.abs(fragment.x - textStartX(target)) > 8) continue;
    if (target.lastLineEndX < pageWidth * 0.75) continue;
    target.text = `${target.text} ${fragment.text}`;
    target.runs = [...target.runs, { text: " " }, ...fragment.runs];
    target.endX = Math.max(target.endX, fragment.endX);
    target.size = Math.max(target.size, fragment.size);
    target.lastLineY = fragment.y;
    target.lastLineSize = fragment.size;
    target.lastLineEndX = fragment.endX;
    merged.splice(index, 1);
    index -= 1;
  }

  return merged;
}

/** OCR branch: recognized lines become the layout for the DOCX builder. */
async function convertWithOcr(
  file: File,
  onProgress?: BrowserOfficeProgress,
  started = performance.now(),
): Promise<BrowserOfficeResult> {
  const ocr = await runOcrLayout(file, (progress) =>
    onProgress?.({
      phase: progress.phase,
      percent: progress.percent,
      message: progress.message,
    }),
  );
  // Merge tight consecutive lines into paragraphs so the Word document
  // flows naturally instead of one paragraph per recognized line.
  const paragraphsPerPage = ocr.pages.map((page) =>
    mergeIntoParagraphs(page.lines),
  );
  const pages: LayoutPage[] = ocr.pages.map((page, index) => ({
    pageNumber: page.pageNumber,
    width: page.widthPt,
    height: page.heightPt,
    lines: paragraphsPerPage[index].map(
      (line): LayoutLine => ({
        y: line.y,
        x: line.x,
        items: [
          { text: line.text, x: line.x, endX: line.endX, size: line.size },
        ],
        runs: [{ text: line.text }],
        text: line.text,
        size: line.size,
        endX: line.endX,
      }),
    ),
    images: [],
    rules: [],
  }));
  const characters = pages.reduce(
    (sum, page) =>
      sum + page.lines.reduce((lineSum, line) => lineSum + line.text.length, 0),
    0,
  );
  // The body size is the text-length-weighted median line size, so heading
  // detection in the DOCX builder reflects the document's real text scale.
  const allSizes: number[] = [];
  for (const lines of paragraphsPerPage) {
    for (const line of lines) {
      for (let i = 0; i < Math.max(1, Math.round(line.text.length / 12)); i += 1) {
        allSizes.push(line.size);
      }
    }
  }
  allSizes.sort((a, b) => a - b);
  const bodySize = allSizes.length
    ? Math.max(6, Math.round(allSizes[Math.floor(allSizes.length / 2)] * 2) / 2)
    : 10;
  const layout: LayoutDocument = {
    pages,
    bodySize,
    totalCharacters: characters,
  };

  const built = buildDocx(layout, { mode: "flow" });
  const bytes = built.bytes;
  const blob = new Blob([bytes as BlobPart], { type: OUTPUT_MIME["pdf-to-word"] });
  const baseName = file.name.replace(/\.pdf$/i, "") || "document";
  const warnings: ConversionWarning[] = [
    {
      code: "ocr-engine",
      message:
        "Text was recognized with local OCR (tesseract). Verify wording on low-confidence pages.",
    },
    ...ocr.warnings.map((message) => ({
      code: "ocr-page",
      message,
    })),
  ];
  if (ocr.averageConfidence > 0 && ocr.averageConfidence < 70) {
    warnings.unshift({
      code: "ocr-confidence",
      message: `Average OCR confidence is ${ocr.averageConfidence}% - check the result carefully.`,
    });
  }

  onProgress?.({ phase: "completed", percent: 100, message: "Done." });
  return {
    target: "pdf-to-word",
    mode: "browser",
    output: {
      name: `${baseName}.docx`,
      mimeType: OUTPUT_MIME["pdf-to-word"],
      size: blob.size,
      blob,
      objectUrl: URL.createObjectURL(blob),
    },
    warnings,
    summary: {
      pages: pages.length,
      paragraphs: built.paragraphs,
      headings: built.headings,
      mode: "OCR",
      engine: "APOS browser engine (tesseract + OOXML)",
      averageConfidence: ocr.averageConfidence,
    },
    durationMs: Math.round(performance.now() - started),
  };
}

const OUTPUT_EXTENSION: Record<OfficeBrowserTarget, string> = {
  "pdf-to-word": "docx",
  "pdf-to-excel": "xlsx",
  "pdf-to-powerpoint": "pptx",
};

export type BrowserOfficeProgress = (
  progress: ConversionProgress,
) => void;

/**
 * Convert a PDF to DOCX/XLSX/PPTX entirely in the browser: pdf.js extracts
 * the text layout and the OOXML builders write the output package. No
 * upload, no service, no database.
 */
export async function runBrowserOfficeConversion(
  target: OfficeBrowserTarget,
  file: File,
  options: Record<string, unknown>,
  onProgress?: BrowserOfficeProgress,
): Promise<BrowserOfficeResult> {
  const started = performance.now();
  const warnings: ConversionWarning[] = [
    {
      code: "browser-engine",
      message:
        "Converted in your browser with the APOS engine - the file never left this device.",
    },
  ];

  onProgress?.({
    phase: "preparing",
    percent: 4,
    message: "Reading the PDF in your browser…",
  });

  // OCR mode: render pages and recognize them locally, then feed the
  // recognized lines into the same DOCX builder.
  if (target === "pdf-to-word" && options.mode === "ocr") {
    return convertWithOcr(file, onProgress, started);
  }

  const layout = await extractLayoutDocument(file, (percent, message) => {
    onProgress?.({ phase: "processing", percent, message });
  });
  assertSelectableText(layout);

  const pages = layout.pages.length;
  if (pages === 0) {
    throw new ConversionError(
      "empty-document",
      "This PDF has no pages to convert.",
    );
  }

  onProgress?.({
    phase: "processing",
    percent: 68,
    message: "Building the output document…",
  });

  let bytes: Uint8Array;
  const summary: Record<string, string | number | boolean> = {
    pages,
    engine: "APOS browser engine (pdf.js + OOXML)",
  };

  if (target === "pdf-to-word") {
    const mode = options.mode === "pages" ? "pages" : "flow";
    // Word output flows: consecutive layout lines that read as one paragraph
    // are merged so the document matches the source's paragraph structure.
    // Excel/PowerPoint keep the raw line granularity on purpose.
    const paragraphLayout: LayoutDocument = {
      ...layout,
      pages: layout.pages.map((page) => ({
        ...page,
        lines: mergeLinesIntoParagraphs(page.lines, page.width, layout.bodySize),
      })),
    };
    const built = buildDocx(paragraphLayout, { mode });
    bytes = built.bytes;
    summary.mode = mode === "pages" ? "Page-preserving" : "Editable document";
    summary.paragraphs = built.paragraphs;
    summary.headings = built.headings;
  } else if (target === "pdf-to-excel") {
    const built = buildXlsx(layout);
    bytes = built.bytes;
    summary.worksheets = built.sheets;
    summary.rows = built.rows;
    summary.cells = built.cells;
    summary.numericCells = built.numericCells;
    if (pages > built.sheets) {
      warnings.push({
        code: "sheet-limit",
        message: `Only the first ${built.sheets} pages were converted to worksheets.`,
      });
    }
  } else {
    const built = buildPptx(layout);
    bytes = built.bytes;
    summary.slides = built.slides;
  }

  if (layout.totalCharacters < 40 * pages) {
    warnings.push({
      code: "sparse-text",
      message:
        "Some pages contain very little text - those pages may be scans; check the result.",
    });
  }

  onProgress?.({
    phase: "finalizing",
    percent: 96,
    message: "Packaging the file…",
  });

  const blob = new Blob([bytes as BlobPart], { type: OUTPUT_MIME[target] });
  const baseName = file.name.replace(/\.pdf$/i, "") || "document";
  const name = `${baseName}.${OUTPUT_EXTENSION[target]}`;

  onProgress?.({ phase: "completed", percent: 100, message: "Done." });

  return {
    target,
    mode: "browser",
    output: {
      name,
      mimeType: OUTPUT_MIME[target],
      size: blob.size,
      blob,
      objectUrl: URL.createObjectURL(blob),
    },
    warnings,
    summary,
    durationMs: Math.round(performance.now() - started),
  };
}
