import { createWorker, OEM, type Worker } from "tesseract.js";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getDocument, type PDFDocumentProxy } from "@/core/pdf/pdfjs";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { ocrLanguage } from "./language-registry";

export interface OcrOptions {
  /** 0-based page indices for PDFs; images use page 0. */
  pages: number[];
  dpi: 150 | 200 | 300;
  language: string;
  baseName: string;
}

export interface OcrWord {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrLine {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrPageResult {
  pageNumber: number;
  text: string;
  confidence: number;
  words: OcrWord[];
  lowConfidenceWords: number;
}

export interface OcrResult {
  pdfBytes: Uint8Array;
  textBytes: Uint8Array;
  pdfName: string;
  textName: string;
  pageCount: number;
  text: string;
  pageResults: OcrPageResult[];
  warnings: string[];
  summary: Record<string, unknown>;
}

export type OcrProgressListener = (progress: {
  phase: "preparing" | "processing" | "finalizing";
  percent: number;
  message: string;
}) => void;

interface RenderedPage {
  pageNumber: number;
  canvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
  text: string;
  confidence: number;
  words: OcrWord[];
  lines: OcrLine[];
}

const TESSERACT_WORKER = "/tesseract/worker.min.js";
const TESSERACT_CORE = "/tesseract/core.js";
const TESSERACT_LANG_PATH = "/tesseract";

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("The OCR page image could not be encoded.")),
      "image/png",
    );
  });
}

async function createOcrWorker(): Promise<Worker> {
  return createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: TESSERACT_WORKER,
    corePath: TESSERACT_CORE,
    langPath: TESSERACT_LANG_PATH,
    gzip: true,
    cacheMethod: "none",
    workerBlobURL: true,
  });
}

function normalizeWords(raw: unknown): OcrWord[] {
  if (!Array.isArray(raw)) return [];
  const words: OcrWord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as {
      text?: string;
      confidence?: number;
      bbox?: { x0?: number; y0?: number; x1?: number; y1?: number };
    };
    const text = (record.text ?? "").trim();
    if (!text || !record.bbox) continue;
    const x0 = Number(record.bbox.x0 ?? 0);
    const y0 = Number(record.bbox.y0 ?? 0);
    const x1 = Number(record.bbox.x1 ?? 0);
    const y1 = Number(record.bbox.y1 ?? 0);
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || x1 <= x0 || y1 <= y0) {
      continue;
    }
    words.push({
      text,
      confidence: Number(record.confidence ?? 0),
      x0,
      y0,
      x1,
      y1,
    });
  }
  return words;
}

/**
 * Tesseract.js 7 exposes words inside blocks -> paragraphs -> lines. Earlier
 * versions exposed a flat `words` array. Support both without retaining the
 * whole block tree.
 */
function wordsFromResult(data: {
  words?: unknown;
  blocks?: unknown;
}): OcrWord[] {
  const flattened: unknown[] = [];
  if (Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      if (!block || typeof block !== "object") continue;
      const paragraphs = (block as { paragraphs?: unknown }).paragraphs;
      if (!Array.isArray(paragraphs)) continue;
      for (const paragraph of paragraphs) {
        if (!paragraph || typeof paragraph !== "object") continue;
        const lines = (paragraph as { lines?: unknown }).lines;
        if (!Array.isArray(lines)) continue;
        for (const line of lines) {
          if (!line || typeof line !== "object") continue;
          const words = (line as { words?: unknown }).words;
          if (Array.isArray(words)) flattened.push(...words);
        }
      }
    }
  }
  if (flattened.length > 0) return normalizeWords(flattened);
  return normalizeWords(data.words);
}

function linesFromResult(data: {
  blocks?: unknown;
}): OcrLine[] {
  const result: OcrLine[] = [];
  if (!Array.isArray(data.blocks)) return result;
  const pushLine = (line: unknown) => {
    if (!line || typeof line !== "object") return;
    const record = line as {
      text?: string;
      confidence?: number;
      bbox?: { x0?: number; y0?: number; x1?: number; y1?: number };
    };
    const text = (record.text ?? "").replace(/\s+/g, " ").trim();
    if (!text || !record.bbox) return;
    const x0 = Number(record.bbox.x0 ?? 0);
    const y0 = Number(record.bbox.y0 ?? 0);
    const x1 = Number(record.bbox.x1 ?? 0);
    const y1 = Number(record.bbox.y1 ?? 0);
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || x1 <= x0 || y1 <= y0) {
      return;
    }
    result.push({
      text,
      confidence: Number(record.confidence ?? 0),
      x0,
      y0,
      x1,
      y1,
    });
  };
  for (const block of data.blocks) {
    if (!block || typeof block !== "object") continue;
    const paragraphs = (block as { paragraphs?: unknown }).paragraphs;
    if (!Array.isArray(paragraphs)) continue;
    for (const paragraph of paragraphs) {
      if (!paragraph || typeof paragraph !== "object") continue;
      const lines = (paragraph as { lines?: unknown }).lines;
      if (!Array.isArray(lines)) continue;
      for (const line of lines) pushLine(line);
    }
  }
  return result;
}

async function ocrCanvas(
  worker: Worker,
  canvas: HTMLCanvasElement,
): Promise<{
  text: string;
  confidence: number;
  words: OcrWord[];
  lines: OcrLine[];
}> {
  const result = await worker.recognize(canvas, {}, {
    blocks: true,
    text: true,
  });
  const data = result.data as unknown as {
    text?: string;
    confidence?: number;
    words?: unknown;
    blocks?: unknown;
  };
  return {
    text: data.text ?? "",
    confidence: Number(data.confidence ?? 0),
    words: wordsFromResult(data),
    lines: linesFromResult(data),
  };
}

async function renderPdfPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  dpi: number,
): Promise<{ canvas: HTMLCanvasElement; widthPt: number; heightPt: number }> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  let scale = dpi / 72;
  const maxSide = 5000;
  if (Math.max(base.width, base.height) * scale > maxSide) {
    scale = maxSide / Math.max(base.width, base.height);
  }
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas rendering is unavailable.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return { canvas, widthPt: base.width, heightPt: base.height };
}

async function renderImagePage(file: File): Promise<{
  canvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
}> {
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      bitmap = image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const width = bitmap.width;
  const height = bitmap.height;
  if (
    width > CONVERSION_LIMITS.ocrMaxImageDimension ||
    height > CONVERSION_LIMITS.ocrMaxImageDimension
  ) {
    if ("close" in bitmap) bitmap.close();
    throw new ConversionError(
      "image-too-large",
      `OCR images must be at most ${CONVERSION_LIMITS.ocrMaxImageDimension} pixels on each side.`,
    );
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas rendering is unavailable.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  if ("close" in bitmap) bitmap.close();
  return {
    canvas,
    widthPt: (width * 72) / 96,
    heightPt: (height * 72) / 96,
  };
}

async function addPageToSearchablePdf(
  document: PDFDocument,
  rendered: RenderedPage,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
): Promise<number> {
  const page = document.addPage([rendered.widthPt, rendered.heightPt]);
  page.drawRectangle({
    x: 0,
    y: 0,
    width: rendered.widthPt,
    height: rendered.heightPt,
    color: rgb(1, 1, 1),
  });
  const blob = await canvasToBlob(rendered.canvas);
  const image = await document.embedPng(
    new Uint8Array(await blob.arrayBuffer()),
  );
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: rendered.widthPt,
    height: rendered.heightPt,
  });

  const scaleX = rendered.widthPt / rendered.canvas.width;
  const scaleY = rendered.heightPt / rendered.canvas.height;
  let added = 0;
  const drawWord = (word: OcrWord): number => {
    try {
      font.encodeText(word.text);
    } catch {
      return 0;
    }
    const size = Math.max(4, (word.y1 - word.y0) * scaleY * 0.88);
    page.drawText(word.text, {
      x: word.x0 * scaleX,
      y: rendered.heightPt - word.y1 * scaleY,
      size,
      font,
      color: rgb(0, 0, 0),
      opacity: 0,
    });
    return 1;
  };

  if (rendered.lines.length > 0) {
    for (const line of rendered.lines) {
      try {
        font.encodeText(line.text);
      } catch {
        // A line may contain a character the base font cannot encode; fall
        // back to the encodable words inside that line.
        for (const word of rendered.words) {
          if (
            word.x0 >= line.x0 - 2 &&
            word.x1 <= line.x1 + 2 &&
            word.y0 >= line.y0 - 2 &&
            word.y1 <= line.y1 + 2
          ) {
            added += drawWord(word);
          }
        }
        continue;
      }
      const size = Math.max(4, (line.y1 - line.y0) * scaleY * 0.8);
      page.drawText(line.text, {
        x: line.x0 * scaleX,
        y: rendered.heightPt - line.y1 * scaleY,
        size,
        font,
        color: rgb(0, 0, 0),
        opacity: 0,
      });
      added += line.text.split(/\s+/).filter(Boolean).length;
    }
  } else {
    for (const word of rendered.words) {
      added += drawWord(word);
    }
  }
  return added;
}

export interface OcrLayoutLine {
  text: string;
  x: number;
  endX: number;
  /** Approximate font size in points (line height). */
  size: number;
  /** Top edge in PDF points, top-down. */
  y: number;
}

export interface OcrLayoutPage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  lines: OcrLayoutLine[];
}

/**
 * Rebuild positioned text lines from recognized words.
 *
 * Tesseract's own line boxes span the full row, so on cards and two-column
 * layouts unrelated text is interleaved ("Name | = Verify identity...").
 * Grouping words by vertical centre and splitting at large horizontal gaps
 * keeps columns separate and gives each column cluster a real position,
 * which the Excel builder also needs to detect columns.
 */
function buildLayoutLines(
  words: OcrWord[],
  scaleX: number,
  scaleY: number,
): OcrLayoutLine[] {
  const kept = words.filter(
    (word) => word.confidence >= 30 && word.text.trim().length > 0,
  );
  if (kept.length === 0) return [];

  const heights = kept
    .map((word) => word.y1 - word.y0)
    .sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 12;

  // 1. Group words into visual lines by vertical centre proximity.
  const sorted = [...kept].sort(
    (a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2,
  );
  const lineGroups: OcrWord[][] = [];
  let current: OcrWord[] = [];
  let currentCenter = Number.NaN;
  for (const word of sorted) {
    const center = (word.y0 + word.y1) / 2;
    if (
      Number.isFinite(currentCenter) &&
      Math.abs(center - currentCenter) <= medianHeight * 0.6
    ) {
      current.push(word);
      currentCenter += (center - currentCenter) * 0.3;
    } else {
      if (current.length > 0) lineGroups.push(current);
      current = [word];
      currentCenter = center;
    }
  }
  if (current.length > 0) lineGroups.push(current);

  // 2. Split each line into column clusters at large horizontal gaps and
  //    emit one positioned line per cluster, left to right.
  const lines: OcrLayoutLine[] = [];
  for (const group of lineGroups) {
    group.sort((a, b) => a.x0 - b.x0);
    const clusters: OcrWord[][] = [];
    for (const word of group) {
      const last = clusters[clusters.length - 1];
      const previous = last?.[last.length - 1];
      const gap = previous ? word.x0 - previous.x1 : 0;
      if (previous && gap > medianHeight * 1.2) {
        clusters.push([word]);
      } else if (last) {
        last.push(word);
      } else {
        clusters.push([word]);
      }
    }

    for (const cluster of clusters) {
      const text = cluster
        .map((word) => word.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;
      const confidence =
        cluster.reduce((sum, word) => sum + word.confidence, 0) /
        cluster.length;
      const x0 = Math.min(...cluster.map((word) => word.x0));
      const x1 = Math.max(...cluster.map((word) => word.x1));
      const y0 = Math.min(...cluster.map((word) => word.y0));
      const y1 = Math.max(...cluster.map((word) => word.y1));
      // 3. Drop glyph garbage: low confidence text that is mostly symbols.
      if (!isPlausibleText(text, confidence)) continue;
      lines.push({
        text,
        x: x0 * scaleX,
        endX: x1 * scaleX,
        size: Math.max(6, (y1 - y0) * scaleY * 0.9),
        y: y0 * scaleY,
      });
    }
  }
  return lines.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Common punctuation that is legitimate even at lower confidence. */
const PUNCTUATION = /[.,;:!?()\-–—'"’“”/\\|&@#%*+=<>\[\]{}$_°€£¥]/;

function isPlausibleText(text: string, confidence: number): boolean {
  // Pure punctuation/symbols ("|", ":", "°") are card decorations that
  // Tesseract recognizes confidently but are never useful content.
  if (!/[A-Za-z0-9]/.test(text)) return false;
  if (confidence >= 60) return true;
  if (confidence < 35) return false;
  // Very short low-confidence fragments are glyph noise.
  if (text.trim().length <= 2 && confidence < 70) return false;
  const useful = [...text].filter(
    (char) => /[A-Za-z0-9]/.test(char) || PUNCTUATION.test(char),
  ).length;
  return useful / Math.max(1, text.length) >= 0.6;
}

export interface OcrLayoutResult {
  pages: OcrLayoutPage[];
  averageConfidence: number;
  warnings: string[];
}

/**
 * OCR a PDF into positioned text lines without building a searchable PDF.
 * Used by PDF to Word's OCR mode: rendered pages are recognized locally and
 * the recognized lines feed the DOCX builder.
 */
export async function runOcrLayout(
  file: File,
  onProgress?: OcrProgressListener,
  signal?: AbortSignal,
): Promise<OcrLayoutResult> {
  if (file.size > CONVERSION_LIMITS.ocrMaxFileBytes) {
    throw new ConversionError(
      "file-too-large",
      `OCR input must be at most ${CONVERSION_LIMITS.ocrMaxFileBytes / (1024 * 1024)} MB.`,
    );
  }

  onProgress?.({
    phase: "preparing",
    percent: 3,
    message: "Loading the local OCR engine and English language data…",
  });

  let worker: Worker | null = null;
  let pdf: PDFDocumentProxy | null = null;
  let loadingTask: ReturnType<typeof getDocument> | null = null;
  const pages: OcrLayoutPage[] = [];
  const warnings = new Set<string>();
  const confidenceValues: number[] = [];

  try {
    worker = await createOcrWorker();
    const buffer = await file.arrayBuffer();
    loadingTask = getDocument({ data: new Uint8Array(buffer) });
    pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "Conversion was cancelled.");
      }
      onProgress?.({
        phase: "preparing",
        percent: 5 + Math.round(((pageNumber - 1) / pageCount) * 18),
        message: `Rendering page ${pageNumber} of ${pageCount} for OCR…`,
      });
      const rendered = await renderPdfPage(pdf, pageNumber, 200);
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "Conversion was cancelled.");
      }
      onProgress?.({
        phase: "processing",
        percent: 24 + Math.round(((pageNumber - 1) / pageCount) * 60),
        message: `Recognizing page ${pageNumber} of ${pageCount} locally…`,
      });
      const ocr = await ocrCanvas(worker, rendered.canvas);
      // Canvas pixels -> PDF points. Compute before releasing the bitmap.
      const scaleX = rendered.widthPt / rendered.canvas.width;
      const scaleY = rendered.heightPt / rendered.canvas.height;
      rendered.canvas.width = 0;
      rendered.canvas.height = 0;

      // Rebuild lines from recognized WORDS (not Tesseract's line boxes,
      // which span columns on cards and merge unrelated text).
      const lines = buildLayoutLines(ocr.words, scaleX, scaleY);
      pages.push({
        pageNumber,
        widthPt: rendered.widthPt,
        heightPt: rendered.heightPt,
        lines,
      });
      confidenceValues.push(ocr.confidence);
      if (ocr.words.length === 0) {
        warnings.add(`Page ${pageNumber} produced no recognized words.`);
      } else if (ocr.confidence < 60) {
        warnings.add(
          `Page ${pageNumber} has low average confidence (${Math.round(ocr.confidence)}%).`,
        );
      }
      onProgress?.({
        phase: "processing",
        percent: 24 + Math.round((pageNumber / pageCount) * 60),
        message: `Page ${pageNumber} recognized (${ocr.words.length} words).`,
      });
    }

    const averageConfidence = confidenceValues.length
      ? confidenceValues.reduce((sum, value) => sum + value, 0) /
        confidenceValues.length
      : 0;
    onProgress?.({
      phase: "finalizing",
      percent: 96,
      message: "Building the Word document…",
    });
    return {
      pages,
      averageConfidence: Math.round(averageConfidence * 10) / 10,
      warnings: [...warnings],
    };
  } catch (cause) {
    if (cause instanceof ConversionError) throw cause;
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/cancel/i.test(message)) {
      throw new ConversionError("cancelled", "Conversion was cancelled.");
    }
    throw new ConversionError(
      "ocr-failed",
      "The local OCR engine could not process this document.",
      message,
    );
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Worker is already gone.
      }
    }
    await loadingTask?.destroy();
  }
}

/**
 * Browser-local OCR using PDF.js rendering, Tesseract.js and pdf-lib.
 * The output page is a visual page image plus an invisible searchable text layer.
 */
export async function runOcr(
  file: File,
  kind: "pdf" | "image",
  options: OcrOptions,
  {
    onProgress,
    signal,
  }: {
    onProgress?: OcrProgressListener;
    signal?: AbortSignal;
  } = {},
): Promise<OcrResult> {
  const language = ocrLanguage(options.language);
  if (language.code !== "eng") {
    throw new ConversionError(
      "unsupported-language",
      "Only the bundled English OCR language is available.",
    );
  }
  if (options.pages.length === 0) {
    throw new ConversionError("no-pages", "Select at least one page for OCR.");
  }
  if (options.pages.length > CONVERSION_LIMITS.ocrMaxPages) {
    throw new ConversionError(
      "page-limit",
      `Browser-local OCR supports at most ${CONVERSION_LIMITS.ocrMaxPages} pages per run.`,
    );
  }
  if (file.size > CONVERSION_LIMITS.ocrMaxFileBytes) {
    throw new ConversionError(
      "file-too-large",
      `OCR input must be at most ${CONVERSION_LIMITS.ocrMaxFileBytes / (1024 * 1024)} MB.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "OCR was cancelled.");
  }

  onProgress?.({
    phase: "preparing",
    percent: 3,
    message: "Loading the local OCR engine and English language data…",
  });

  let worker: Worker | null = null;
  let pdf: PDFDocumentProxy | null = null;
  let loadingTask: ReturnType<typeof getDocument> | null = null;
  const pageResults: OcrPageResult[] = [];
  const warnings = new Set<string>();
  if (kind === "pdf") {
    warnings.add(
      "OCR output is rasterized for visual fidelity and includes an invisible text layer; original vector/selectable text is not preserved.",
    );
  }

  try {
    worker = await createOcrWorker();
    const document = await PDFDocument.create();
    document.setTitle(sanitizeBaseName(options.baseName));
    document.setProducer("APOS OCR Engine");
    document.setCreator("APOS");
    const font = await document.embedFont(StandardFonts.Helvetica);
    let wordsAdded = 0;

    if (kind === "pdf") {
      const buffer = await file.arrayBuffer();
      loadingTask = getDocument({ data: new Uint8Array(buffer) });
      pdf = await loadingTask.promise;
      for (const pageIndex of options.pages) {
        const pageNumber = pageIndex + 1;
        if (pageNumber < 1 || pageNumber > pdf.numPages) {
          throw new ConversionError(
            "invalid-page-range",
            `Page ${pageNumber} is outside this PDF.`,
          );
        }
      }
    }

    for (let index = 0; index < options.pages.length; index += 1) {
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "OCR was cancelled.");
      }
      const pageIndex = options.pages[index];
      const pageNumber = pageIndex + 1;
      onProgress?.({
        phase: "preparing",
        percent: 6 + Math.round((index / options.pages.length) * 20),
        message: `Rendering page ${pageNumber} for OCR…`,
      });

      const rendered =
        kind === "pdf" && pdf
          ? await renderPdfPage(pdf, pageNumber, options.dpi)
          : await renderImagePage(file);
      if (signal?.aborted) {
        throw new ConversionError("cancelled", "OCR was cancelled.");
      }
      onProgress?.({
        phase: "processing",
        percent: 25 + Math.round((index / options.pages.length) * 65),
        message: `Recognizing page ${pageNumber} locally…`,
      });
      const ocr = await ocrCanvas(worker, rendered.canvas);
      const lowConfidence = ocr.words.filter((word) => word.confidence < 60).length;
      if (ocr.words.length === 0) {
        warnings.add(`Page ${pageNumber} produced no recognized words.`);
      } else if (ocr.confidence < 60) {
        warnings.add(
          `Page ${pageNumber} has low average confidence (${Math.round(ocr.confidence)}%).`,
        );
      }
      wordsAdded += await addPageToSearchablePdf(
        document,
        {
          pageNumber,
          canvas: rendered.canvas,
          widthPt: rendered.widthPt,
          heightPt: rendered.heightPt,
          text: ocr.text,
          confidence: ocr.confidence,
          words: ocr.words,
          lines: ocr.lines,
        },
        font,
      );
      // Release the page bitmap promptly; only the embedded image copy is
      // needed by the output document.
      rendered.canvas.width = 0;
      rendered.canvas.height = 0;
      pageResults.push({
        pageNumber,
        text: ocr.text,
        confidence: ocr.confidence,
        words: ocr.words,
        lowConfidenceWords: lowConfidence,
      });
      onProgress?.({
        phase: "processing",
        percent: 25 + Math.round(((index + 1) / options.pages.length) * 65),
        message: `Page ${pageNumber} recognized (${ocr.words.length} words).`,
      });
    }

    if (signal?.aborted) {
      throw new ConversionError("cancelled", "OCR was cancelled.");
    }
    onProgress?.({
      phase: "finalizing",
      percent: 93,
      message: "Building the searchable PDF text layer…",
    });
    const pdfBytes = await document.save();
    const reopened = await PDFDocument.load(pdfBytes);
    if (reopened.getPageCount() !== pageResults.length) {
      throw new ConversionError(
        "output-invalid",
        "The searchable PDF page count did not match the OCR input.",
      );
    }
    const text = pageResults
      .map((page) => `--- Page ${page.pageNumber} ---\n${page.text.trim()}`)
      .join("\n\n");
    const textBytes = new TextEncoder().encode(text);
    const confidenceValues = pageResults
      .map((page) => page.confidence)
      .filter((value) => Number.isFinite(value));
    const averageConfidence = confidenceValues.length
      ? confidenceValues.reduce((sum, value) => sum + value, 0) /
        confidenceValues.length
      : 0;
    const base = sanitizeBaseName(options.baseName);
    onProgress?.({
      phase: "finalizing",
      percent: 100,
      message: "Searchable PDF and text are ready.",
    });
    return {
      pdfBytes,
      textBytes,
      pdfName: `${base}-searchable.pdf`,
      textName: `${base}-ocr.txt`,
      pageCount: pageResults.length,
      text,
      pageResults,
      warnings: [...warnings],
      summary: {
        pagesProcessed: pageResults.length,
        language: language.label,
        dpi: options.dpi,
        averageConfidence: Math.round(averageConfidence * 10) / 10,
        wordsAdded,
        lowConfidenceWords: pageResults.reduce(
          (sum, page) => sum + page.lowConfidenceWords,
          0,
        ),
        rasterized: true,
        searchableTextLayer: true,
      },
    };
  } catch (cause) {
    if (cause instanceof ConversionError) throw cause;
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/cancel/i.test(message)) {
      throw new ConversionError("cancelled", "OCR was cancelled.");
    }
    throw new ConversionError(
      "ocr-failed",
      "The local OCR engine could not process this document.",
      message,
    );
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Worker is already gone.
      }
    }
    await loadingTask?.destroy();
  }
}
