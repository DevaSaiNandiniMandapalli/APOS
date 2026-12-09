import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { zip } from "fflate";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName, uniqueName } from "@/core/files/file-naming";
import { getDocument, type PDFDocumentProxy } from "@/core/pdf/pdfjs";

export interface ComparePageResult {
  pageNumber: number;
  changedPercent: number;
  changedPixels: number;
  totalPixels: number;
  sizeMismatch: boolean;
  diffName: string;
  diffBytes: Uint8Array;
}

export interface CompareResult {
  reportBytes: Uint8Array;
  reportName: string;
  diffFiles: Array<{ name: string; bytes: Uint8Array }>;
  archive: { name: string; bytes: Uint8Array; size: number };
  pages: ComparePageResult[];
  summary: Record<string, unknown>;
  warnings: string[];
}

export const COMPARE_LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  maxPages: 100,
  maxRenderPixels: 2_000_000,
  threshold: 24,
} as const;

async function renderPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  maxWidth: number,
  maxHeight: number,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(
    maxWidth / base.width,
    maxHeight / base.height,
    Math.sqrt(COMPARE_LIMITS.maxRenderPixels / (base.width * base.height)),
  );
  const viewport = page.getViewport({ scale: Math.max(0.2, scale) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  page.cleanup();
  return { canvas, width: canvas.width, height: canvas.height };
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new ConversionError("encode-failed", "The diff image could not be encoded."));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/png");
  });
}

async function loadPdf(file: File): Promise<PDFDocumentProxy> {
  if (file.size > COMPARE_LIMITS.maxBytes) {
    throw new ConversionError("file-too-large", "Each comparison PDF must be at most 50 MB.");
  }
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    return await task.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new ConversionError(
      /password|encrypt/i.test(message) ? "encrypted-pdf" : "invalid-pdf",
      /password|encrypt/i.test(message)
        ? "Encrypted PDFs must be unlocked before comparison."
        : "One of the comparison files is not a readable PDF.",
      message,
    );
  }
}

function makeDiff(
  first: HTMLCanvasElement,
  second: HTMLCanvasElement,
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; changedPixels: number } {
  const diff = document.createElement("canvas");
  diff.width = width;
  diff.height = height;
  const context = diff.getContext("2d");
  if (!context) throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  const firstContext = first.getContext("2d");
  const secondContext = second.getContext("2d");
  if (!firstContext || !secondContext) {
    throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
  }
  const firstData = firstContext.getImageData(0, 0, first.width, first.height);
  const secondData = secondContext.getImageData(0, 0, second.width, second.height);
  const diffImage = context.getImageData(0, 0, width, height);
  let changedPixels = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const firstIn = x < first.width && y < first.height;
      const secondIn = x < second.width && y < second.height;
      let changed = !firstIn || !secondIn;
      if (firstIn && secondIn) {
        const firstOffset = (y * first.width + x) * 4;
        const secondOffset = (y * second.width + x) * 4;
        const delta =
          Math.abs(firstData.data[firstOffset] - secondData.data[secondOffset]) +
          Math.abs(firstData.data[firstOffset + 1] - secondData.data[secondOffset + 1]) +
          Math.abs(firstData.data[firstOffset + 2] - secondData.data[secondOffset + 2]);
        changed = delta > COMPARE_LIMITS.threshold * 3;
      }
      if (changed) {
        changedPixels += 1;
        const offset = (y * width + x) * 4;
        diffImage.data[offset] = 220;
        diffImage.data[offset + 1] = 30;
        diffImage.data[offset + 2] = 35;
        diffImage.data[offset + 3] = 180;
      }
    }
  }
  context.putImageData(diffImage, 0, 0);
  return { canvas: diff, changedPixels };
}

async function buildReport(
  firstFile: File,
  secondFile: File,
  pages: ComparePageResult[],
  firstCount: number,
  secondCount: number,
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle("APOS PDF comparison");
  document.setCreator("APOS Verify & Compare");
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const cover = document.addPage([841.89, 595.28]);
  cover.drawText("APOS PDF comparison", { x: 40, y: 530, size: 24, font: bold, color: rgb(0.1, 0.1, 0.1) });
  cover.drawText(`A: ${firstFile.name}`, { x: 40, y: 490, size: 10, font });
  cover.drawText(`B: ${secondFile.name}`, { x: 40, y: 472, size: 10, font });
  cover.drawText(`Pages: ${firstCount} vs ${secondCount}`, { x: 40, y: 446, size: 10, font });
  cover.drawText(
    "Red pixels mark visual differences. This is a raster comparison, not a semantic text diff.",
    { x: 40, y: 416, size: 9, font, color: rgb(0.35, 0.35, 0.35) },
  );
  cover.drawText(
    `Changed pages: ${pages.filter((page) => page.changedPixels > 0).length}`,
    { x: 40, y: 394, size: 10, font: bold },
  );

  for (const page of pages) {
    const pdfPage = document.addPage([841.89, 595.28]);
    pdfPage.drawText(
      `Page ${page.pageNumber}: ${page.changedPercent.toFixed(2)}% changed`,
      { x: 40, y: 550, size: 14, font: bold },
    );
    if (page.sizeMismatch) {
      pdfPage.drawText("Page size differs between the two files.", {
        x: 40,
        y: 530,
        size: 9,
        font,
        color: rgb(0.6, 0.1, 0.1),
      });
    }
    const image = await document.embedPng(page.diffBytes);
    const maxWidth = 760;
    const maxHeight = 450;
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
    pdfPage.drawImage(image, {
      x: 40,
      y: 60,
      width: image.width * scale,
      height: image.height * scale,
    });
  }
  return document.save();
}

export async function comparePdfs(
  firstFile: File,
  secondFile: File,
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
): Promise<CompareResult> {
  if (signal?.aborted) throw new ConversionError("cancelled", "Comparison was cancelled.");
  onProgress?.({ phase: "preparing", percent: 4, message: "Opening both PDFs locally." });
  const first = await loadPdf(firstFile);
  const second = await loadPdf(secondFile);
  try {
    if (first.numPages > COMPARE_LIMITS.maxPages || second.numPages > COMPARE_LIMITS.maxPages) {
      throw new ConversionError(
        "page-limit",
        `Verify & Compare supports at most ${COMPARE_LIMITS.maxPages} pages per file.`,
      );
    }
    const compared = Math.min(first.numPages, second.numPages);
    if (compared === 0) throw new ConversionError("no-pages", "One PDF has no pages.");
    const pages: ComparePageResult[] = [];
    for (let pageNumber = 1; pageNumber <= compared; pageNumber += 1) {
      if (signal?.aborted) throw new ConversionError("cancelled", "Comparison was cancelled.");
      onProgress?.({
        phase: "processing",
        percent: 8 + Math.round(((pageNumber - 1) / compared) * 76),
        message: `Comparing page ${pageNumber} of ${compared}.`,
      });
      const left = await renderPage(first, pageNumber, 1400, 1400);
      const right = await renderPage(second, pageNumber, 1400, 1400);
      const width = Math.max(left.width, right.width);
      const height = Math.max(left.height, right.height);
      const diff = makeDiff(left.canvas, right.canvas, width, height);
      const diffBytes = await canvasToPng(diff.canvas);
      pages.push({
        pageNumber,
        changedPixels: diff.changedPixels,
        totalPixels: width * height,
        changedPercent: (diff.changedPixels / (width * height)) * 100,
        sizeMismatch: left.width !== right.width || left.height !== right.height,
        diffName: `diff-page-${String(pageNumber).padStart(3, "0")}.png`,
        diffBytes,
      });
      left.canvas.width = 0;
      left.canvas.height = 0;
      right.canvas.width = 0;
      right.canvas.height = 0;
      diff.canvas.width = 0;
      diff.canvas.height = 0;
    }
    onProgress?.({ phase: "finalizing", percent: 90, message: "Building the comparison report." });
    const reportBytes = await buildReport(
      firstFile,
      secondFile,
      pages,
      first.numPages,
      second.numPages,
    );
    const used = new Set<string>();
    const diffFiles = pages.map((page) => ({
      name: uniqueName(page.diffName, used),
      bytes: page.diffBytes,
    }));
    const reportName = `${sanitizeBaseName(firstFile.name)}-comparison.pdf`;
    const entries: Record<string, Uint8Array> = { [reportName]: reportBytes };
    for (const file of diffFiles) entries[file.name] = file.bytes;
    const archiveBytes = await new Promise<Uint8Array>((resolve, reject) => {
      zip(entries, { level: 6 }, (error, data) => {
        if (error) {
          reject(new ConversionError("archive-failed", "The comparison ZIP could not be created."));
          return;
        }
        resolve(data);
      });
    });
    const changedPages = pages.filter((page) => page.changedPixels > 0).length;
    const warnings = [];
    if (first.numPages !== second.numPages) {
      warnings.push(
        `Page counts differ: A has ${first.numPages}, B has ${second.numPages}. Only the first ${compared} page(s) were compared.`,
      );
    }
    warnings.push(
      "This is a raster/visual comparison. It does not classify text edits, interpret intent or compare hidden metadata.",
    );
    onProgress?.({ phase: "finalizing", percent: 100, message: "Comparison complete." });
    return {
      reportBytes,
      reportName,
      diffFiles,
      archive: { name: "apos-comparison.zip", bytes: archiveBytes, size: archiveBytes.byteLength },
      pages,
      summary: {
        pagesCompared: compared,
        pagesA: first.numPages,
        pagesB: second.numPages,
        changedPages,
        identicalPages: compared - changedPages,
        totalChangedPixels: pages.reduce((sum, page) => sum + page.changedPixels, 0),
      },
      warnings,
    };
  } finally {
    first.cleanup();
    second.cleanup();
  }
}
