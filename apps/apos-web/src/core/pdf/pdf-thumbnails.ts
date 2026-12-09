import { getDocument } from "./pdfjs";

export interface PdfThumbnailData {
  pageNumber: number;
  src: string;
  width: number;
  height: number;
}

export interface PdfThumbnailSet {
  pageCount: number;
  thumbnails: PdfThumbnailData[];
}

const THUMBNAIL_MAX_WIDTH = 190;
const THUMBNAIL_MAX_HEIGHT = 250;

export async function renderPdfThumbnails(
  file: File,
  maxPages: number,
  {
    onProgress,
    signal,
  }: {
    onProgress?: (rendered: number, pageCount: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<PdfThumbnailSet> {
  const buffer = await file.arrayBuffer();
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  try {
    const pdf = await loadingTask.promise;
    const limit = Math.min(pdf.numPages, Math.max(1, maxPages));
    const thumbnails: PdfThumbnailData[] = [];
    for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
      if (signal?.aborted) {
        throw new DOMException("Thumbnail rendering cancelled.", "AbortError");
      }
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(
        0.5,
        THUMBNAIL_MAX_WIDTH / base.width,
        THUMBNAIL_MAX_HEIGHT / base.height,
      );
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas rendering is unavailable.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      thumbnails.push({
        pageNumber,
        src: canvas.toDataURL("image/jpeg", 0.78),
        width: Math.round(base.width),
        height: Math.round(base.height),
      });
      page.cleanup();
      onProgress?.(pageNumber, pdf.numPages);
    }
    return { pageCount: pdf.numPages, thumbnails };
  } finally {
    await loadingTask.destroy();
  }
}
