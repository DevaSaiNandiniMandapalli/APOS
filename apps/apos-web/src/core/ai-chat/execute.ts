/**
 * APOS Chat Convert - intent executor.
 *
 * Runs a parsed ChatIntent against the real APOS processing cores (the same
 * code paths the individual tool pages use): browser-local PDF/image cores
 * where possible, the APOS online conversion service for Office and PDF->Office
 * conversions. Nothing is simulated; failures surface as honest errors.
 */

import { ConversionError } from "@/core/conversion/conversion-errors";
import { convertOnLocalService } from "@/core/conversion/server-client";
import { renderOfficeOnLocalService } from "@/core/office/office-client";
import { createPdfFromImages } from "@/core/conversion/images-to-pdf";
import { renderTextToPdf } from "@/core/conversion/text-to-pdf";
import { renderMarkdownToPdf } from "@/core/conversion/markdown-to-pdf";
import { renderHtmlToPdf } from "@/core/conversion/html-to-pdf";
import { renderPdfToImages } from "@/core/conversion/pdf-to-images";
import { processImage } from "@/core/image/image-engine";
import {
  compressPdf,
  type CompressionMode,
} from "@/core/pdf/compress-pdf";
import {
  extractPages,
  mergePdfs,
  rotatePdf,
  splitPdf,
  type PdfBytesInput,
} from "@/core/pdf/pdf-processor";
import type { ProcessingResult } from "@/core/engine/engine-adapter";
import { loadPdfDocument } from "@/core/pdf/pdf-loader";
import {
  chatFileKind,
  parseRangesToIndices,
  type ChatFileKind,
  type ChatIntent,
  type ChatTargetFormat,
} from "./intent";

export interface ChatOutputFile {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface ChatRunResult {
  operation: string;
  outputs: ChatOutputFile[];
  warnings: string[];
  summary: string;
  /** True when any part of the run used the APOS online conversion service. */
  serviceUsed: boolean;
}

export class ChatExecutionError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function readBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

function resultToOutputs(result: ProcessingResult): ChatOutputFile[] {
  return result.files.map((file) => ({
    name: file.name,
    mimeType: file.mimeType,
    bytes: file.bytes,
  }));
}

function conversionErrorMessage(error: unknown): ChatExecutionError {
  if (error instanceof ConversionError) {
    return new ChatExecutionError(error.code, error.message);
  }
  if (error instanceof Error) {
    return new ChatExecutionError("processing-failed", error.message);
  }
  return new ChatExecutionError("processing-failed", "The operation failed for an unknown reason.");
}

function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

function withExtension(fileName: string, extension: string): string {
  return `${baseName(fileName)}.${extension}`;
}

async function pageCountOf(bytes: Uint8Array): Promise<number> {
  try {
    const document = await loadPdfDocument(bytes);
    return document.getPageCount();
  } catch (error) {
    throw conversionErrorMessage(error);
  }
}

// ---------------------------------------------------------------------------
// Route implementations
// ---------------------------------------------------------------------------

async function runConvertToPdf(files: File[]): Promise<ChatRunResult> {
  const outputs: ChatOutputFile[] = [];
  const warnings: string[] = [];
  let serviceUsed = false;

  const images = files.filter((file) => chatFileKind(file.name, file.type) === "image");
  if (images.length > 0) {
    try {
      const result = await createPdfFromImages(
        images.map((file) => ({ file, name: file.name, rotation: 0 })),
        {
          pageSize: "fit",
          orientation: "portrait",
          fit: "contain",
          margin: 12,
          encoding: "jpeg",
          quality: 0.9,
          baseName: baseName(images[0].name),
        },
      );
      outputs.push({
        name: `${baseName(images[0].name)}-${images.length}images.pdf`,
        mimeType: "application/pdf",
        bytes: result.bytes,
      });
      warnings.push(...result.warnings.map((message) => `Images to PDF: ${message}`));
    } catch (error) {
      throw conversionErrorMessage(error);
    }
  }

  for (const file of files) {
    const kind = chatFileKind(file.name, file.type);
    try {
      if (kind === "word" || kind === "excel" || kind === "powerpoint") {
        const target =
          kind === "word" ? "word-to-pdf" : kind === "excel" ? "excel-to-pdf" : "powerpoint-to-pdf";
        const result = await renderOfficeOnLocalService(target, file, {});
        serviceUsed = true;
        outputs.push({
          name: result.output.name,
          mimeType: result.output.mimeType,
          bytes: new Uint8Array(await result.output.blob.arrayBuffer()),
        });
        warnings.push(...result.warnings.map((warning) => `${file.name}: ${warning.message}`));
      } else if (kind === "text") {
        const source = await file.text();
        const result = await renderTextToPdf(source, baseName(file.name));
        outputs.push({ name: result.name, mimeType: "application/pdf", bytes: result.bytes });
      } else if (kind === "markdown") {
        const source = await file.text();
        const result = await renderMarkdownToPdf(
          source,
          { pageSize: "A4", orientation: "portrait", margin: 40, header: "", footer: "", pageNumbers: true },
          { baseName: baseName(file.name) },
        );
        outputs.push({ name: result.name, mimeType: "application/pdf", bytes: result.bytes });
      } else if (kind === "html") {
        const source = await file.text();
        const result = await renderHtmlToPdf(
          source,
          { pageSize: "A4", orientation: "portrait", margin: 36, header: "", footer: "", pageNumbers: true },
          { baseName: baseName(file.name) },
        );
        outputs.push({ name: result.name, mimeType: "application/pdf", bytes: result.bytes });
      }
    } catch (error) {
      throw conversionErrorMessage(error);
    }
  }

  if (outputs.length === 0) {
    throw new ChatExecutionError("unsupported-input", "None of the attached files can be converted to PDF.");
  }
  return {
    operation: "Convert to PDF",
    outputs,
    warnings,
    summary: `${outputs.length} PDF${outputs.length === 1 ? "" : "s"} created${serviceUsed ? " (Office files rendered on the APOS online conversion service)" : " locally in your browser"}.`,
    serviceUsed,
  };
}

async function runConvertFromPdf(
  files: File[],
  target: ChatTargetFormat,
): Promise<ChatRunResult> {
  const pdfs = files.filter((file) => chatFileKind(file.name, file.type) === "pdf");
  if (pdfs.length === 0) {
    throw new ChatExecutionError("unsupported-input", "Attach a PDF file for this conversion.");
  }

  // PDF pages rendered as images (browser-local, PDF.js).
  if (target === "jpg" || target === "png") {
    const outputs: ChatOutputFile[] = [];
    for (const file of pdfs) {
      const bytes = await readBytes(file);
      const pageCount = await pageCountOf(bytes);
      try {
        const result = await renderPdfToImages(
          file,
          {
            pages: Array.from({ length: pageCount }, (_, index) => index),
            format: target === "png" ? "png" : "jpeg",
            dpi: 150,
            quality: 0.9,
            baseName: baseName(file.name),
          },
          {},
        );
        outputs.push(
          ...result.files.map((rendered) => ({
            name: rendered.name,
            mimeType: rendered.mimeType,
            bytes: rendered.bytes,
          })),
        );
      } catch (error) {
        throw conversionErrorMessage(error);
      }
    }
    return {
      operation: `PDF to ${target.toUpperCase()}`,
      outputs,
      warnings: ["Pages were rendered at 150 DPI; use the PDF to Images tool for 300 DPI."],
      summary: `${outputs.length} ${target.toUpperCase()} image${outputs.length === 1 ? "" : "s"} rendered locally.`,
      serviceUsed: false,
    };
  }

  const endpoint: "pdf-to-word" | "pdf-to-excel" | "pdf-to-powerpoint" =
    target === "docx" ? "pdf-to-word" : target === "xlsx" ? "pdf-to-excel" : "pdf-to-powerpoint";
  const outputs: ChatOutputFile[] = [];
  const warnings: string[] = [];
  for (const file of pdfs) {
    try {
      const result = await convertOnLocalService(endpoint, file, {});
      outputs.push({
        name: result.output.name,
        mimeType: result.output.mimeType,
        bytes: new Uint8Array(await result.output.blob.arrayBuffer()),
      });
      warnings.push(...result.warnings.map((warning) => `${file.name}: ${warning.message}`));
    } catch (error) {
      throw conversionErrorMessage(error);
    }
  }
  return {
    operation: `PDF to ${target.toUpperCase()}`,
    outputs,
    warnings,
    summary: `${outputs.length} ${target.toUpperCase()} file${outputs.length === 1 ? "" : "s"} produced on the APOS online conversion service (files were sent to the APOS online conversion service).`,
    serviceUsed: true,
  };
}

async function runConvertImages(
  files: File[],
  target: Extract<ChatTargetFormat, "jpg" | "png" | "webp">,
): Promise<ChatRunResult> {
  const images = files.filter((file) => chatFileKind(file.name, file.type) === "image");
  if (images.length === 0) {
    throw new ChatExecutionError("unsupported-input", "Attach image files (PNG, JPG, WEBP, GIF, BMP) to convert.");
  }
  const outputs: ChatOutputFile[] = [];
  const warnings: string[] = [];
  for (const file of images) {
    try {
      const { output, warnings: imageWarnings } = await processImage(file, {
        operation: "convert",
        outputFormat: target === "jpg" ? "jpeg" : target,
        quality: 0.9,
        maxDimensionPercent: 100,
        resizeMode: "percentage",
        width: 0,
        height: 0,
        percentage: 100,
        maintainAspect: true,
      });
      outputs.push({
        name: withExtension(file.name, target === "jpg" ? "jpg" : target),
        mimeType: output.mimeType,
        bytes: output.bytes,
      });
      warnings.push(...imageWarnings.map((message) => `${file.name}: ${message}`));
    } catch (error) {
      throw conversionErrorMessage(error);
    }
  }
  return {
    operation: `Image convert to ${target.toUpperCase()}`,
    outputs,
    warnings,
    summary: `${outputs.length} image${outputs.length === 1 ? "" : "s"} converted locally.`,
    serviceUsed: false,
  };
}

async function runMerge(files: File[]): Promise<ChatRunResult> {
  const pdfs = files.filter((file) => chatFileKind(file.name, file.type) === "pdf");
  if (pdfs.length < 2) {
    throw new ChatExecutionError("no-pages", "Merging needs at least two PDF files attached.");
  }
  const inputs: PdfBytesInput[] = [];
  for (const file of pdfs) {
    inputs.push({ name: file.name, bytes: await readBytes(file) });
  }
  try {
    const result = await mergePdfs(inputs);
    return {
      operation: "Merge PDFs",
      outputs: resultToOutputs(result),
      warnings: [],
      summary: `${pdfs.length} PDFs merged into one document, in the order they were attached.`,
      serviceUsed: false,
    };
  } catch (error) {
    throw conversionErrorMessage(error);
  }
}

async function runSplit(
  files: File[],
  mode: "every-page" | "every-n" | "ranges",
  pagesPerFile?: number,
  ranges?: string,
): Promise<ChatRunResult> {
  const pdfs = files.filter((file) => chatFileKind(file.name, file.type) === "pdf");
  if (pdfs.length !== 1) {
    throw new ChatExecutionError("unsupported-input", "Splitting works on exactly one PDF at a time - attach a single PDF.");
  }
  const input: PdfBytesInput = { name: pdfs[0].name, bytes: await readBytes(pdfs[0]) };
  try {
    const options =
      mode === "every-n" && pagesPerFile
        ? ({ mode: "every-n", pagesPerFile } as const)
        : mode === "ranges" && ranges
          ? ({ mode: "ranges", ranges } as const)
          : ({ mode: "every-page" } as const);
    const result = await splitPdf(input, options);
    return {
      operation: "Split PDF",
      outputs: resultToOutputs(result),
      warnings: [],
      summary: `Split into ${result.files.length} document${result.files.length === 1 ? "" : "s"} locally.`,
      serviceUsed: false,
    };
  } catch (error) {
    throw conversionErrorMessage(error);
  }
}

async function runExtract(files: File[], ranges: string): Promise<ChatRunResult> {
  const pdfs = files.filter((file) => chatFileKind(file.name, file.type) === "pdf");
  if (pdfs.length !== 1) {
    throw new ChatExecutionError("unsupported-input", "Page extraction works on exactly one PDF at a time.");
  }
  const bytes = await readBytes(pdfs[0]);
  const pageCount = await pageCountOf(bytes);
  const pages = parseRangesToIndices(ranges, pageCount);
  if (pages.length === 0) {
    throw new ChatExecutionError(
      "invalid-page-selection",
      `None of the requested pages exist. This PDF has ${pageCount} page${pageCount === 1 ? "" : "s"}.`,
    );
  }
  try {
    const result = await extractPages({ name: pdfs[0].name, bytes }, { pages });
    return {
      operation: "Extract pages",
      outputs: resultToOutputs(result),
      warnings: [],
      summary: `Extracted ${pages.length} page${pages.length === 1 ? "" : "s"} (${pages.map((index) => index + 1).join(", ")}) into a new PDF.`,
      serviceUsed: false,
    };
  } catch (error) {
    throw conversionErrorMessage(error);
  }
}

async function runRotate(files: File[], angle: 90 | 180 | 270): Promise<ChatRunResult> {
  const pdfs = files.filter((file) => chatFileKind(file.name, file.type) === "pdf");
  if (pdfs.length !== 1) {
    throw new ChatExecutionError("unsupported-input", "Rotation works on exactly one PDF at a time.");
  }
  const bytes = await readBytes(pdfs[0]);
  const pageCount = await pageCountOf(bytes);
  const rotations: Record<number, number> = {};
  for (let index = 0; index < pageCount; index += 1) rotations[index] = angle;
  try {
    const result = await rotatePdf({ name: pdfs[0].name, bytes }, { rotations });
    return {
      operation: "Rotate PDF",
      outputs: resultToOutputs(result),
      warnings: [],
      summary: `All ${pageCount} page${pageCount === 1 ? "" : "s"} rotated by ${angle} degrees.`,
      serviceUsed: false,
    };
  } catch (error) {
    throw conversionErrorMessage(error);
  }
}

async function runCompress(files: File[], mode: CompressionMode): Promise<ChatRunResult> {
  const pdfs = files.filter((file) => chatFileKind(file.name, file.type) === "pdf");
  if (pdfs.length !== 1) {
    throw new ChatExecutionError("unsupported-input", "Compression works on exactly one PDF at a time.");
  }
  try {
    const result = await compressPdf({ name: pdfs[0].name, bytes: await readBytes(pdfs[0]) }, { mode });
    const original = result.summary && typeof result.summary["originalBytes"] === "number" ? result.summary["originalBytes"] : null;
    const compressed = result.summary && typeof result.summary["compressedBytes"] === "number" ? result.summary["compressedBytes"] : null;
    const saved =
      original && compressed && original > 0
        ? ` (${Math.max(0, Math.round(((original - compressed) / original) * 100))}% smaller)`
        : "";
    return {
      operation: "Compress PDF",
      outputs: resultToOutputs(result),
      warnings: [],
      summary: `Compression mode "${mode}" applied locally${saved}.`,
      serviceUsed: false,
    };
  } catch (error) {
    throw conversionErrorMessage(error);
  }
}

/** Execute a parsed intent against the attached files. */
export async function executeChatIntent(
  intent: ChatIntent,
  files: File[],
): Promise<ChatRunResult> {
  switch (intent.kind) {
    case "convert":
      if (intent.target === "pdf") return runConvertToPdf(files);
      if (intent.target === "jpg" || intent.target === "png" || intent.target === "webp") {
        const hasPdf = files.some((file) => chatFileKind(file.name, file.type) === "pdf");
        const hasImage = files.some((file) => chatFileKind(file.name, file.type) === "image");
        // PDF sources render pages; image sources convert format.
        if (hasPdf && !hasImage) return runConvertFromPdf(files, intent.target);
        if (hasImage) return runConvertImages(files, intent.target);
        throw new ChatExecutionError("unsupported-input", "Attach a PDF or image files first.");
      }
      return runConvertFromPdf(files, intent.target);
    case "merge":
      return runMerge(files);
    case "split":
      return runSplit(files, intent.mode, intent.pagesPerFile, intent.ranges);
    case "extract":
      return runExtract(files, intent.ranges);
    case "rotate":
      return runRotate(files, intent.angle);
    case "compress":
      return runCompress(files, intent.mode);
    default:
      throw new ChatExecutionError("unsupported-command", "This command has no executable operation.");
  }
}

/** Human-readable name for a chat file kind, used in replies. */
export function kindLabel(kind: ChatFileKind): string {
  switch (kind) {
    case "pdf": return "PDF";
    case "word": return "Word";
    case "excel": return "Excel";
    case "powerpoint": return "PowerPoint";
    case "image": return "image";
    case "text": return "text";
    case "markdown": return "Markdown";
    case "html": return "HTML";
    default: return "unsupported";
  }
}
