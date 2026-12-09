import { zip } from "fflate";
import { getDocument } from "@/core/pdf/pdfjs";
import { ConversionError } from "./conversion-errors";
import { CONVERSION_LIMITS } from "./conversion-limits";
import { sanitizeBaseName } from "@/core/files/file-naming";

export type PdfImageFormat = "png" | "jpeg";

export interface PdfToImagesOptions {
  pages: number[];
  format: PdfImageFormat;
  dpi: 96 | 150 | 300;
  quality: number;
  baseName: string;
}

export interface RenderedImageFile {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  pageNumber: number;
}

export interface PdfToImagesResult {
  files: RenderedImageFile[];
  archive: {
    name: string;
    bytes: Uint8Array;
    mimeType: string;
    size: number;
  };
  warnings: string[];
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new ConversionError("render-failed", "The page image could not be encoded."));
      },
      mimeType,
      quality,
    );
  });
}

function archiveImages(
  entries: Record<string, Uint8Array>,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => {
      if (error) {
        reject(
          new ConversionError(
            "archive-failed",
            "The image ZIP archive could not be created.",
            error.message,
          ),
        );
        return;
      }
      resolve(data);
    });
  });
}

/**
 * Render selected PDF pages with PDF.js. PDF.js performs parsing in its own
 * worker; canvas encoding runs in the tab. The source never leaves the browser.
 */
export async function renderPdfToImages(
  file: File,
  options: PdfToImagesOptions,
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
): Promise<PdfToImagesResult> {
  if (options.pages.length === 0) {
    throw new ConversionError(
      "no-pages",
      "Select at least one page to export as an image.",
    );
  }
  if (options.pages.length > CONVERSION_LIMITS.pdfToImagesMaxPages) {
    throw new ConversionError(
      "page-limit",
      `Select at most ${CONVERSION_LIMITS.pdfToImagesMaxPages} pages per image export.`,
    );
  }
  if (new Set(options.pages).size !== options.pages.length) {
    throw new ConversionError(
      "invalid-pages",
      "Each page can be exported only once.",
    );
  }

  const buffer = await file.arrayBuffer();
  onProgress?.({
    phase: "preparing",
    percent: 4,
    message: "Reading the PDF structure with PDF.js…",
  });
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  const warnings = new Set<string>();
  const files: RenderedImageFile[] = [];

  try {
    const pdf = await loadingTask.promise;
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Image export was cancelled.");
    }
    for (const pageNumber of options.pages) {
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
        throw new ConversionError(
          "invalid-pages",
          `Page ${pageNumber} is outside this PDF (1–${pdf.numPages}).`,
        );
      }
    }

    for (let index = 0; index < options.pages.length; index += 1) {
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "Image export was cancelled.");
      }
      const pageNumber = options.pages[index];
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      let scale = options.dpi / 72;
      const dimensionScale =
        CONVERSION_LIMITS.pdfToImagesMaxDimension /
        Math.max(baseViewport.width, baseViewport.height);
      const pixelScale = Math.sqrt(
        CONVERSION_LIMITS.pdfToImagesMaxPixels /
          (baseViewport.width * baseViewport.height),
      );
      if (scale > dimensionScale || scale > pixelScale) {
        warnings.add(
          "This PDF contains a very large page; its render scale was reduced to keep canvas memory bounded.",
        );
        scale = Math.min(scale, dimensionScale, pixelScale);
      }
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const context = canvas.getContext("2d", { alpha: options.format === "png" });
      if (!context) {
        throw new ConversionError(
          "render-failed",
          "This browser could not create a canvas for PDF rendering.",
        );
      }
      if (options.format === "jpeg") {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "Image export was cancelled.");
      }
      const mimeType = options.format === "jpeg" ? "image/jpeg" : "image/png";
      const blob = await canvasToBlob(
        canvas,
        mimeType,
        options.format === "jpeg" ? options.quality : undefined,
      );
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const extension = options.format === "jpeg" ? "jpg" : "png";
      const name = `${sanitizeBaseName(options.baseName)}-page-${String(pageNumber).padStart(3, "0")}.${extension}`;
      files.push({
        name,
        bytes,
        mimeType,
        size: bytes.byteLength,
        width: canvas.width,
        height: canvas.height,
        pageNumber,
      });
      page.cleanup();
      onProgress?.({
        phase: "processing",
        percent: 6 + Math.round(((index + 1) / options.pages.length) * 82),
        message: `Rendered page ${pageNumber} (${index + 1} of ${options.pages.length}).`,
      });
    }

    onProgress?.({
      phase: "finalizing",
      percent: 92,
      message: "Building the ZIP archive…",
    });
    const entries: Record<string, Uint8Array> = {};
    for (const output of files) entries[output.name] = output.bytes;
    const archiveBytes = await archiveImages(entries);
    const archive = {
      name: `${sanitizeBaseName(options.baseName)}-images.zip`,
      bytes: archiveBytes,
      mimeType: "application/zip",
      size: archiveBytes.byteLength,
    };
    onProgress?.({
      phase: "finalizing",
      percent: 100,
      message: "Image export complete.",
    });
    return { files, archive, warnings: [...warnings] };
  } catch (error) {
    if (error instanceof ConversionError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    if (/password|encrypt/i.test(message)) {
      throw new ConversionError(
        "encrypted-pdf",
        "This PDF is password-protected and cannot be rendered without the password.",
      );
    }
    throw new ConversionError(
      "render-failed",
      "The PDF pages could not be rendered as images.",
      message,
    );
  } finally {
    await loadingTask.destroy();
  }
}
