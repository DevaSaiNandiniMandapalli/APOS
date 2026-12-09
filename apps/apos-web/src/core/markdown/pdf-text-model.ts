import { OPS } from "pdfjs-dist";
import { getDocument as getAposDocument } from "@/core/pdf/pdfjs";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import {
  ConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import { validatePdfFile } from "@/core/files/file-validator";
import { ProcessingError } from "@/core/engine/processing-errors";
import { applyPdfMatrix, normalizeViewportRect } from "./pdf-coordinates";
import type {
  PdfExtractionResult,
  PdfImageReference,
  PdfLinkAnnotation,
  PdfMarkdownOptions,
  PdfMarkdownProgress,
  PdfPageModel,
  PdfTextItem,
} from "./pdf-markdown-types";

interface RunOptions {
  onProgress?: (progress: PdfMarkdownProgress) => void;
  signal?: AbortSignal;
}

function toConversionError(cause: unknown): ConversionError {
  if (cause instanceof ConversionError) return cause;
  if (cause instanceof ProcessingError) {
    return new ConversionError(cause.code, cause.message, cause.detail);
  }
  if (cause instanceof Error) {
    return new ConversionError(
      "conversion-failed",
      "The PDF could not be converted.",
      cause.message,
    );
  }
  return new ConversionError(
    "conversion-failed",
    "The PDF could not be converted.",
    String(cause),
  );
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF to Markdown was cancelled.");
  }
}

async function yieldToBrowser(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

function safeAnnotationUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value);
    if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) return null;
    return value;
  } catch {
    return null;
  }
}

function imageDimensions(args: unknown[]): { width?: number; height?: number } {
  if (!args.length) return {};
  const inline = args[0] as { width?: unknown; height?: unknown } | undefined;
  if (inline && typeof inline === "object" && "width" in inline) {
    const width = Number(inline.width);
    const height = Number(inline.height);
    return {
      width: Number.isFinite(width) && width > 0 ? width : undefined,
      height: Number.isFinite(height) && height > 0 ? height : undefined,
    };
  }
  const width = Number(args[1]);
  const height = Number(args[2]);
  return {
    width: Number.isFinite(width) && width > 0 ? width : undefined,
    height: Number.isFinite(height) && height > 0 ? height : undefined,
  };
}

async function extractImages(
  page: PDFPageProxy,
  pageNumber: number,
  warnings: ConversionWarning[],
): Promise<PdfImageReference[]> {
  const images: PdfImageReference[] = [];
  try {
    const operatorList = await page.getOperatorList();
    let index = 0;
    for (let operationIndex = 0; operationIndex < operatorList.fnArray.length; operationIndex += 1) {
      const operation = operatorList.fnArray[operationIndex];
      if (
        operation !== OPS.paintImageXObject &&
        operation !== OPS.paintInlineImageXObject &&
        operation !== OPS.paintImageMaskXObject
      ) {
        continue;
      }
      index += 1;
      const dimensions = imageDimensions(operatorList.argsArray[operationIndex] ?? []);
      images.push({ page: pageNumber, index, ...dimensions });
      if (images.length >= CONVERSION_LIMITS.pdfToMarkdownMaxImages) {
        warnings.push({
          code: "image-limit",
          message: `Page ${pageNumber}: image references were capped at ${CONVERSION_LIMITS.pdfToMarkdownMaxImages}.`,
        });
        break;
      }
    }
  } catch {
    warnings.push({
      code: "image-inspection",
      message: `Page ${pageNumber}: image information could not be inspected; the page text was still extracted.`,
    });
  }
  return images;
}

export async function extractPdfPages(
  file: File,
  options: PdfMarkdownOptions,
  { onProgress, signal }: RunOptions = {},
): Promise<PdfExtractionResult> {
  checkAbort(signal);
  if (file.size > CONVERSION_LIMITS.pdfToMarkdownMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `PDF to Markdown supports files up to ${CONVERSION_LIMITS.pdfToMarkdownMaxBytes / (1024 * 1024)} MB.`,
    );
  }

  onProgress?.({
    phase: "preparing",
    percent: 2,
    message: "Validating the PDF and preparing PDF.js.",
  });

  let bytes: Uint8Array;
  try {
    bytes = (await validatePdfFile(file, CONVERSION_LIMITS.pdfToMarkdownMaxBytes)).bytes;
  } catch (cause) {
    throw toConversionError(cause);
  }

  const loadingTask = getAposDocument({ data: bytes });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await loadingTask.promise;
  } catch (cause) {
    await loadingTask.destroy();
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/password|encrypt|decrypt/i.test(message)) {
      throw new ConversionError(
        "encrypted-pdf",
        "This PDF is password-protected. Unlock it before converting to Markdown.",
      );
    }
    throw new ConversionError(
      "invalid-pdf",
      "This file could not be opened as a PDF. It may be malformed.",
      message,
    );
  }

  try {
    if (pdf.numPages > CONVERSION_LIMITS.pdfToMarkdownMaxPages) {
      throw new ConversionError(
        "page-limit",
        `This PDF has ${pdf.numPages} pages. PDF to Markdown supports up to ${CONVERSION_LIMITS.pdfToMarkdownMaxPages} pages.`,
      );
    }

    const selectedPages =
      options.pages.length > 0
        ? [...new Set(options.pages)].sort((a, b) => a - b)
        : Array.from({ length: pdf.numPages }, (_, index) => index + 1);
    if (selectedPages.length === 0) {
      throw new ConversionError("no-pages", "Select at least one page.");
    }
    for (const pageNumber of selectedPages) {
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
        throw new ConversionError(
          "invalid-page-range",
          `Page ${pageNumber} is outside this PDF (1-${pdf.numPages}).`,
        );
      }
    }

    const pages: PdfPageModel[] = [];
    const warnings: ConversionWarning[] = [];
    let itemCount = 0;
    let characterCount = 0;

    for (let index = 0; index < selectedPages.length; index += 1) {
      checkAbort(signal);
      const pageNumber = selectedPages[index];
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const matrix = viewport.transform;
      const items: PdfTextItem[] = [];

      try {
        const content = await page.getTextContent();
        for (const raw of content.items) {
          if (!("str" in raw)) continue;
          const text = String(raw.str ?? "");
          if (!text.trim()) continue;
          const transform = raw.transform ?? [];
          const point = applyPdfMatrix(
            matrix,
            Number(transform[4] ?? 0),
            Number(transform[5] ?? 0),
          );
          const width = Math.abs(Number(raw.width) || 0);
          const height = Math.max(
            1,
            Math.abs(Number(raw.height) || 0) ||
              Math.hypot(Number(transform[2] ?? 0), Number(transform[3] ?? 0)) ||
              10,
          );
          if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
          items.push({
            page: pageNumber,
            text,
            x: point.x,
            y: point.y,
            width,
            height,
            fontName: String(raw.fontName ?? ""),
            direction: String(raw.dir ?? "ltr"),
          });
          itemCount += 1;
          characterCount += text.length;
          if (itemCount > CONVERSION_LIMITS.pdfToMarkdownMaxTextItems) {
            throw new ConversionError(
              "text-limit",
              `This PDF exceeds the ${CONVERSION_LIMITS.pdfToMarkdownMaxTextItems.toLocaleString()} text-item limit. Split it before converting.`,
            );
          }
          if (characterCount > CONVERSION_LIMITS.pdfToMarkdownMaxCharacters) {
            throw new ConversionError(
              "text-limit",
              `This PDF exceeds the ${CONVERSION_LIMITS.pdfToMarkdownMaxCharacters.toLocaleString()} character limit. Split it before converting.`,
            );
          }
        }
      } catch (cause) {
        if (cause instanceof ConversionError) throw cause;
        throw new ConversionError(
          "text-extraction-failed",
          `Page ${pageNumber} text could not be extracted.`,
          cause instanceof Error ? cause.message : String(cause),
        );
      }

      const links: PdfLinkAnnotation[] = [];
      if (options.preserveLinks) {
        try {
          const annotations = await page.getAnnotations({ intent: "display" });
          for (const annotation of annotations) {
            const record = annotation as {
              subtype?: string;
              url?: unknown;
              unsafeUrl?: unknown;
              rect?: number[];
            };
            if (record.subtype !== "Link") continue;
            const url = safeAnnotationUrl(record.url ?? record.unsafeUrl);
            if (!url) continue;
            const rect = record.rect ? normalizeViewportRect(matrix, record.rect) : null;
            if (!rect) continue;
            links.push({ page: pageNumber, url, ...rect });
            if (links.length >= CONVERSION_LIMITS.pdfToMarkdownMaxLinks) {
              warnings.push({
                code: "link-limit",
                message: `Page ${pageNumber}: link annotations were capped at ${CONVERSION_LIMITS.pdfToMarkdownMaxLinks}.`,
              });
              break;
            }
          }
        } catch {
          warnings.push({
            code: "link-inspection",
            message: `Page ${pageNumber}: link annotations could not be inspected; links were not preserved on this page.`,
          });
        }
      }

      const images = options.includeImageReferences
        ? await extractImages(page, pageNumber, warnings)
        : [];

      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        rotation: Number(page.rotate) || 0,
        items,
        lines: [],
        links,
        images,
      });
      page.cleanup();

      onProgress?.({
        phase: "processing",
        percent: Math.min(
          88,
          8 + Math.round(((index + 1) / selectedPages.length) * 80),
        ),
        message: `Extracting text from page ${pageNumber} (${index + 1} of ${selectedPages.length}).`,
      });
      await yieldToBrowser();
    }

    return { pageCount: pdf.numPages, pages, warnings };
  } finally {
    await loadingTask.destroy();
  }
}
