import { PDFDocument } from "pdf-lib";
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import courierFonts from "pdfmake/build/standard-fonts/Courier";
import { ConversionError } from "./conversion-errors";
import { CONVERSION_LIMITS } from "./conversion-limits";
import {
  buildHtmlDefinition,
  createHtmlBuildContext,
  HTML_PAGE_HEIGHTS,
  HTML_PAGE_WIDTHS,
  sanitizeHtml,
  type HtmlBuildStats,
  type HtmlPdfOptions,
} from "./html-document";
import { sanitizeBaseName } from "@/core/files/file-naming";

let vfsReady = false;

function ensureFonts(): void {
  if (vfsReady) return;
  pdfMake.addVirtualFileSystem(pdfFonts);
  pdfMake.addFontContainer(
    courierFonts as unknown as Parameters<typeof pdfMake.addFontContainer>[0],
  );
  vfsReady = true;
}

export interface HtmlToPdfResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  summary: Record<string, unknown>;
  warnings: string[];
  stats: HtmlBuildStats;
  sanitizedHtml: string;
}

export async function renderHtmlToPdf(
  source: string,
  options: HtmlPdfOptions,
  {
    baseName,
    onProgress,
    signal,
  }: {
    baseName: string;
    onProgress?: (progress: {
      phase: "preparing" | "processing" | "finalizing";
      percent: number;
      message: string;
    }) => void;
    signal?: AbortSignal;
  },
): Promise<HtmlToPdfResult> {
  if (!source.trim()) {
    throw new ConversionError(
      "empty-document",
      "Paste or open an HTML document before generating a PDF.",
    );
  }
  if (source.length > CONVERSION_LIMITS.htmlMaxCharacters) {
    throw new ConversionError(
      "document-too-large",
      `The HTML document exceeds ${CONVERSION_LIMITS.htmlMaxCharacters.toLocaleString()} characters.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF generation was cancelled.");
  }

  onProgress?.({
    phase: "preparing",
    percent: 8,
    message: "Parsing and sanitizing HTML safely…",
  });

  const pageWidth =
    options.orientation === "landscape"
      ? HTML_PAGE_HEIGHTS[options.pageSize]
      : HTML_PAGE_WIDTHS[options.pageSize];
  const contentWidth = pageWidth - options.margin * 2;
  const context = createHtmlBuildContext(contentWidth);
  context.elementBudget = CONVERSION_LIMITS.htmlMaxElements;

  let document_: Document;
  try {
    document_ = sanitizeHtml(source, context);
  } catch (error) {
    if (error instanceof Error && error.message.includes("element budget")) {
      throw new ConversionError(
        "document-too-large",
        `The HTML document exceeds ${CONVERSION_LIMITS.htmlMaxElements.toLocaleString()} elements.`,
      );
    }
    throw new ConversionError(
      "html-parse-failed",
      "The HTML could not be parsed.",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (document_.body.textContent?.trim() === "" && context.stats.tables === 0) {
    throw new ConversionError(
      "empty-document",
      "The HTML document has no renderable text content.",
    );
  }

  const built = buildHtmlDefinition(
    document_,
    options,
    sanitizeBaseName(baseName),
    context,
  );
  ensureFonts();
  onProgress?.({
    phase: "processing",
    percent: 38,
    message: "Rendering the PDF with bundled fonts…",
  });

  let blob: Blob;
  try {
    const pdf = pdfMake.createPdf(
      built.definition as unknown as Parameters<typeof pdfMake.createPdf>[0],
    );
    blob = await pdf.getBlob();
  } catch (error) {
    throw new ConversionError(
      "pdf-render-failed",
      "The HTML PDF could not be generated.",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF generation was cancelled.");
  }

  onProgress?.({
    phase: "finalizing",
    percent: 86,
    message: "Reopening the PDF to validate it…",
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let pageCount: number;
  try {
    const reopened = await PDFDocument.load(bytes, { updateMetadata: false });
    pageCount = reopened.getPageCount();
    if (pageCount < 1) throw new Error("The PDF has no pages.");
  } catch (error) {
    throw new ConversionError(
      "output-invalid",
      "The generated PDF did not pass validation.",
      error instanceof Error ? error.message : String(error),
    );
  }

  const summary = {
    pagesGenerated: pageCount,
    words: built.stats.words,
    headings: built.stats.headings,
    paragraphs: built.stats.paragraphs,
    lists: built.stats.lists,
    tables: built.stats.tables,
    codeBlocks: built.stats.codeBlocks,
    links: built.stats.links,
    removedElements: built.stats.removedElements,
    pageSize: options.pageSize,
    orientation: options.orientation,
    pageNumbers: options.pageNumbers,
  };
  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "HTML PDF generation complete.",
  });
  return {
    bytes,
    name: `${sanitizeBaseName(baseName)}.pdf`,
    pageCount,
    summary,
    warnings: built.warnings,
    stats: built.stats,
    sanitizedHtml: built.sanitizedHtml,
  };
}
