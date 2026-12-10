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
  const pages: LayoutPage[] = ocr.pages.map((page) => ({
    pageNumber: page.pageNumber,
    width: page.widthPt,
    height: page.heightPt,
    lines: page.lines.map(
      (line): LayoutLine => ({
        y: line.y,
        items: [
          { text: line.text, x: line.x, endX: line.endX, size: line.size },
        ],
        text: line.text,
        size: line.size,
      }),
    ),
  }));
  const characters = pages.reduce(
    (sum, page) =>
      sum + page.lines.reduce((lineSum, line) => lineSum + line.text.length, 0),
    0,
  );
  const layout: LayoutDocument = {
    pages,
    bodySize: 10,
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
    const built = buildDocx(layout, { mode });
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
