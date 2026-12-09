import { getDocument } from "@/core/pdf/pdfjs";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName } from "@/core/files/file-naming";

export interface PdfJsonResult {
  json: string;
  bytes: Uint8Array;
  name: string;
  summary: Record<string, unknown>;
  warnings: string[];
}

interface TextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
  hasEOL?: boolean;
}

const MAX_PAGES = 300;
const MAX_TEXT_ITEMS = 100_000;
const MAX_JSON_BYTES = 10 * 1024 * 1024;

export async function pdfToJson(
  file: File,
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
): Promise<PdfJsonResult> {
  if (file.size > 50 * 1024 * 1024) {
    throw new ConversionError("file-too-large", "PDF to JSON accepts PDFs up to 50 MB.");
  }
  if (signal?.aborted) throw new ConversionError("cancelled", "Export cancelled.");
  onProgress?.({ phase: "preparing", percent: 4, message: "Opening the PDF locally." });
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new ConversionError(
      /password|encrypt/i.test(message) ? "encrypted-pdf" : "invalid-pdf",
      /password|encrypt/i.test(message)
        ? "Encrypted PDFs must be unlocked before export."
        : "This file could not be opened as a PDF.",
      message,
    );
  }
  if (pdf.numPages > MAX_PAGES) {
    await task.destroy();
    throw new ConversionError("page-limit", `PDF to JSON supports at most ${MAX_PAGES} pages.`);
  }
  try {
    const metadata = await pdf.getMetadata().catch(() => null);
    const info = (metadata?.info ?? {}) as Record<string, unknown>;
    const pages = [];
    let totalItems = 0;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      if (signal?.aborted) throw new ConversionError("cancelled", "Export cancelled.");
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = [];
      for (const raw of content.items) {
        const item = raw as TextItemLike;
        if (!item.str) continue;
        totalItems += 1;
        if (totalItems > MAX_TEXT_ITEMS) {
          throw new ConversionError(
            "text-item-limit",
            `The PDF exceeds ${MAX_TEXT_ITEMS.toLocaleString()} text items.`,
          );
        }
        const transform = item.transform ?? [1, 0, 0, 1, 0, 0];
        items.push({
          text: item.str,
          x: Math.round((transform[4] ?? 0) * 100) / 100,
          y: Math.round((transform[5] ?? 0) * 100) / 100,
          width: Math.round((item.width ?? 0) * 100) / 100,
          height: Math.round((item.height ?? 0) * 100) / 100,
          font: item.fontName ?? null,
          hasEOL: Boolean(item.hasEOL),
        });
      }
      pages.push({
        pageNumber,
        width: Math.round(viewport.width * 100) / 100,
        height: Math.round(viewport.height * 100) / 100,
        rotation: page.rotate ?? 0,
        textItems: items,
        textLength: items.reduce((sum, item) => sum + item.text.length, 0),
      });
      page.cleanup();
      onProgress?.({
        phase: "processing",
        percent: 8 + Math.round((pageNumber / pdf.numPages) * 84),
        message: `Exported page ${pageNumber} of ${pdf.numPages}.`,
      });
    }
    onProgress?.({ phase: "finalizing", percent: 96, message: "Serializing JSON." });
    const payload = {
      schemaVersion: 1,
      generator: "APOS PDF to JSON",
      generatedAt: new Date().toISOString(),
      source: {
        name: file.name,
        bytes: file.size,
        pages: pdf.numPages,
      },
      metadata: info,
      pages,
    };
    const json = JSON.stringify(payload, null, 2);
    const bytes = new TextEncoder().encode(json);
    if (bytes.byteLength > MAX_JSON_BYTES) {
      throw new ConversionError(
        "output-too-large",
        "The JSON output exceeds 10 MB. Use a smaller PDF or fewer pages.",
      );
    }
    return {
      json,
      bytes,
      name: `${sanitizeBaseName(file.name.replace(/\.[^.]+$/, ""))}-structure.json`,
      summary: {
        pages: pdf.numPages,
        textItems: totalItems,
        characters: pages.reduce((sum, page) => sum + page.textLength, 0),
        jsonBytes: bytes.byteLength,
        schemaVersion: 1,
      },
      warnings: [
        "Text item positions are PDF.js display coordinates; they are not a semantic layout model.",
      ],
    };
  } finally {
    await task.destroy();
  }
}
