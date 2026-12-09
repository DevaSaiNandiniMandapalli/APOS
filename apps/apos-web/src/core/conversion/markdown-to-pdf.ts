import MarkdownIt from "markdown-it";
import { PDFDocument } from "pdf-lib";
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import courierFonts from "pdfmake/build/standard-fonts/Courier";
import { ConversionError } from "./conversion-errors";
import { CONVERSION_LIMITS } from "./conversion-limits";
import {
  buildMarkdownDefinition,
  type MarkdownBuildStats,
  type MarkdownPdfOptions,
} from "./markdown-document";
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

const markdown = new MarkdownIt({
  html: false,
  linkify: false,
  breaks: false,
  typographer: true,
});

markdown.validateLink = (url: string) =>
  /^(https?:|mailto:)/i.test(url.trim());

export interface MarkdownToPdfResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  summary: Record<string, unknown>;
  warnings: string[];
  stats: MarkdownBuildStats;
}

export async function renderMarkdownToPdf(
  source: string,
  options: MarkdownPdfOptions,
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
): Promise<MarkdownToPdfResult> {
  if (!source.trim()) {
    throw new ConversionError(
      "empty-document",
      "Write or open a Markdown document before generating a PDF.",
    );
  }
  if (source.length > CONVERSION_LIMITS.markdownMaxCharacters) {
    throw new ConversionError(
      "document-too-large",
      `The Markdown document exceeds ${CONVERSION_LIMITS.markdownMaxCharacters.toLocaleString()} characters.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF generation was cancelled.");
  }

  onProgress?.({
    phase: "preparing",
    percent: 8,
    message: "Parsing Markdown safely…",
  });
  let tokens;
  try {
    tokens = markdown.parse(source, {});
  } catch (error) {
    throw new ConversionError(
      "markdown-parse-failed",
      "The Markdown could not be parsed.",
      error instanceof Error ? error.message : String(error),
    );
  }

  const built = buildMarkdownDefinition(
    tokens,
    source,
    options,
    sanitizeBaseName(baseName),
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
      "The Markdown PDF could not be generated.",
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
    tables: built.stats.tables,
    codeBlocks: built.stats.codeBlocks,
    links: built.stats.links,
    pageSize: options.pageSize,
    orientation: options.orientation,
    pageNumbers: options.pageNumbers,
  };
  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "Markdown PDF generation complete.",
  });
  return {
    bytes,
    name: `${sanitizeBaseName(baseName)}.pdf`,
    pageCount,
    summary,
    warnings: built.warnings,
    stats: built.stats,
  };
}
