import { getDocument } from "@/core/pdf/pdfjs";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { sanitizeBaseName } from "@/core/files/file-naming";

export type ExtractTextFormat = "txt" | "markdown";

export interface ExtractTextOptions {
  format: ExtractTextFormat;
  includePageMarkers: boolean;
}

export interface ExtractTextResult {
  text: string;
  bytes: Uint8Array;
  name: string;
  mimeType: string;
  pageCount: number;
  emptyPages: number[];
  warnings: string[];
  summary: Record<string, unknown>;
}

interface TextItemLike {
  str?: string;
  hasEOL?: boolean;
}

export async function extractPdfText(
  file: File,
  options: ExtractTextOptions,
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: {
      phase: "preparing" | "processing" | "finalizing";
      percent: number;
      message: string;
    }) => void;
    signal?: AbortSignal;
  } = {},
): Promise<ExtractTextResult> {
  if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `PDF text extraction supports files up to ${CONVERSION_LIMITS.localServiceMaxBytes / (1024 * 1024)} MB.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "Text extraction was cancelled.");
  }
  onProgress?.({
    phase: "preparing",
    percent: 4,
    message: "Opening the PDF locally with PDF.js.",
  });
  const loadingTask = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new ConversionError(
      /password|encrypt/i.test(message) ? "encrypted-pdf" : "invalid-pdf",
      /password|encrypt/i.test(message)
        ? "This PDF is encrypted. Unlock it before extracting text."
        : "This file could not be opened as a PDF.",
      message,
    );
  }
  if (pdf.numPages > CONVERSION_LIMITS.localServiceMaxPages) {
    await loadingTask.destroy();
    throw new ConversionError(
      "page-limit",
      `This PDF has ${pdf.numPages} pages; the extraction limit is ${CONVERSION_LIMITS.localServiceMaxPages}.`,
    );
  }
  const pageCount = pdf.numPages;

  const pageTexts: string[] = [];
  const emptyPages: number[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "Text extraction was cancelled.");
      }
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = "";
      for (const raw of content.items) {
        const item = raw as TextItemLike;
        const value = item.str ?? "";
        if (!value) continue;
        text += value;
        if (item.hasEOL) {
          text += "\n";
        } else if (!/\s$/.test(value)) {
          text += " ";
        }
      }
      text = text
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (!text) emptyPages.push(pageNumber);
      pageTexts.push(text);
      page.cleanup();
      onProgress?.({
        phase: "processing",
        percent: 8 + Math.round((pageNumber / pdf.numPages) * 82),
        message: `Extracted text from page ${pageNumber} of ${pdf.numPages}.`,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  const documentText = options.includePageMarkers
    ? pageTexts
        .map((text, index) =>
          options.format === "markdown"
            ? `## Page ${index + 1}\n\n${text || "_No extractable text._"}`
            : `--- Page ${index + 1} ---\n${text || "[No extractable text]"}`,
        )
        .join("\n\n")
    : pageTexts.join("\n\n");
  const warnings: string[] = [];
  if (emptyPages.length === pageCount) {
    warnings.push("Every page produced no extractable text. The PDF may be scanned or image-only; use OCR PDF.");
  } else if (emptyPages.length > 0) {
    warnings.push(
      `${emptyPages.length} page(s) produced no extractable text${emptyPages.length <= 12 ? `: ${emptyPages.join(", ")}` : ""}.`,
    );
  }
  if (!documentText.trim()) {
    warnings.push("No text was extracted. The downloaded file is empty apart from page markers.");
  }
  warnings.push(
    "Text order follows PDF.js text items. Multi-column layouts and vector outlines may not match reading order.",
  );
  const base = sanitizeBaseName(file.name.replace(/\.[^.]+$/, ""));
  const extension = options.format === "markdown" ? "md" : "txt";
  const text =
    options.format === "markdown"
      ? `# Extracted text: ${base}\n\n${documentText}\n`
      : `${documentText}\n`;
  const bytes = new TextEncoder().encode(text);
  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "Text extraction complete.",
  });
  return {
    text,
    bytes,
    name: `${base}-extracted.${extension}`,
    mimeType: options.format === "markdown" ? "text/markdown" : "text/plain",
    pageCount,
    emptyPages,
    warnings,
    summary: {
      pages: pageCount,
      characters: text.length,
      words: text.split(/\s+/).filter(Boolean).length,
      emptyPages: emptyPages.length,
      format: options.format.toUpperCase(),
      pageMarkers: options.includePageMarkers,
    },
  };
}
