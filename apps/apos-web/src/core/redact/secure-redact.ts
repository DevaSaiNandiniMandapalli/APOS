import { PDFDocument, PDFName, PDFRef } from "pdf-lib";
import { AnnotationMode } from "pdfjs-dist";
import { getDocument, type PDFDocumentProxy } from "../pdf/pdfjs";
import { ProcessingError } from "../engine/processing-errors";
import { PROCESSING_LIMITS } from "../engine/processing-limits";
import {
  progressPercent,
  type ProcessingProgress,
} from "../engine/processing-progress";
import { safeOutputName } from "../files/file-naming";
import type { ProcessingResult } from "../engine/engine-adapter";

export type {
  RedactOptions,
  RedactRegion,
  NormalizedRect,
  RectLike,
} from "./redact-geometry";
import {
  renderScaleForPage,
  validateRedactRegions,
  type RedactOptions,
  type RedactRegion,
} from "./redact-geometry";

export interface RedactRenderMetrics {
  pageCount: number;
  regionCount: number;
  outputBytes: number;
  durationMs: number;
  sanitizedMetadata: boolean;
  widthPt: number[];
  heightPt: number[];
}

export interface SecureRedactResult {
  files: ProcessingResult["files"];
  summary: RedactRenderMetrics;
}

function hasXfaMarker(bytes: Uint8Array): boolean {
  const text = new TextDecoder("latin1").decode(bytes);
  return /\/XFA(?:\s|\/|\[|<|\()/.test(text);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode a page image."));
    }, type);
  });
}

function metadataValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  return undefined;
}

function applyBasicMetadata(
  document: PDFDocument,
  info: Record<string, unknown>,
): void {
  const title = metadataValue(info.Title);
  const author = metadataValue(info.Author);
  const subject = metadataValue(info.Subject);
  const keywords = metadataValue(info.Keywords);
  const creator = metadataValue(info.Creator);
  const producer = metadataValue(info.Producer);
  if (title) document.setTitle(title);
  if (author) document.setAuthor(author);
  if (subject) document.setSubject(subject);
  if (keywords) {
    document.setKeywords(
      keywords
        .split(",")
        .map((keyword) => keyword.trim())
        .filter(Boolean),
    );
  }
  if (creator) document.setCreator(creator);
  if (producer) document.setProducer(producer);
}

function assertOutputStructure(
  document: PDFDocument,
  expectedPages: number,
  sanitizeMetadata: boolean,
): void {
  if (document.getPageCount() !== expectedPages) {
    throw new ProcessingError(
      "no-output",
      "The redacted PDF did not preserve the page count.",
    );
  }
  if (sanitizeMetadata) {
    const metadata = [
      document.getTitle(),
      document.getAuthor(),
      document.getSubject(),
      document.getKeywords(),
      document.getCreator(),
      document.getProducer(),
    ].filter(Boolean);
    if (metadata.length > 0) {
      throw new ProcessingError(
        "no-output",
        "The redacted PDF still contains document metadata.",
      );
    }
  }
  if (document.catalog.get(PDFName.of("AcroForm"))) {
    throw new ProcessingError(
      "no-output",
      "The redacted PDF still contains an AcroForm.",
    );
  }
  for (const page of document.getPages()) {
    const annotations = page.node.Annots();
    if (annotations && annotations.size() > 0) {
      throw new ProcessingError(
        "no-output",
        "The redacted PDF still contains page annotations.",
      );
    }
  }
  assertNoUnknownPdfObjects(document);
}

interface LoadedPdf {
  pdf: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

async function loadPdfProxy(bytes: Uint8Array): Promise<LoadedPdf> {
  const loadingTask = getDocument({ data: bytes });
  try {
    return {
      pdf: await loadingTask.promise,
      destroy: () => loadingTask.destroy(),
    };
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    const message = error instanceof Error ? error.message : String(error);
    if (/password|encrypt|decrypt/i.test(message)) {
      throw new ProcessingError(
        "encrypted-pdf",
        "This PDF is password-protected. Unlock it before redacting.",
        message,
      );
    }
    throw new ProcessingError(
      "invalid-pdf",
      "This file could not be read as a valid PDF.",
      message,
    );
  }
}

export async function secureRedactPdf(
  file: File,
  options: RedactOptions,
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: ProcessingProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<SecureRedactResult> {
  if (signal?.aborted) {
    throw new ProcessingError("cancelled", "Redaction was cancelled.");
  }
  if (file.size === 0) {
    throw new ProcessingError("empty-file", "The selected file is empty.");
  }
  if (file.size > PROCESSING_LIMITS.maxFileBytes) {
    throw new ProcessingError(
      "file-too-large",
      "This PDF exceeds the browser redaction limit.",
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!/^\s*%PDF-\d\.\d/.test(new TextDecoder("latin1").decode(bytes.slice(0, 1024)))) {
    throw new ProcessingError(
      "invalid-signature",
      "This file does not contain a valid PDF header.",
    );
  }
  if (hasXfaMarker(bytes)) {
    throw new ProcessingError(
      "invalid-options",
      "XFA forms are not supported by secure redaction. Use a dedicated XFA editor.",
    );
  }

  onProgress?.({
    phase: "validating",
    percent: 2,
    current: 0,
    total: 1,
    message: "Validating redaction regions.",
  });

  const loaded = await loadPdfProxy(bytes.slice());
  const pdf = loaded.pdf;
  const pageCount = pdf.numPages;
  if (pageCount === 0 || pageCount > PROCESSING_LIMITS.maxRedactPages) {
    await loaded.destroy();
    throw new ProcessingError(
      "page-limit",
      `Redaction supports between 1 and ${PROCESSING_LIMITS.maxRedactPages} pages.`,
    );
  }
  const errors = validateRedactRegions(options.regions, pageCount);
  if (errors.length > 0) {
    await loaded.destroy();
    throw new ProcessingError("invalid-options", errors.join(" "));
  }

  const started = Date.now();
  const output = await PDFDocument.create({ updateMetadata: false });
  const widths: number[] = [];
  const heights: number[] = [];
  try {
    let info: Record<string, unknown> = {};
    if (!options.sanitizeMetadata) {
      try {
        const meta = await pdf.getMetadata();
        info = (meta.info ?? {}) as Record<string, unknown>;
      } catch {
        info = {};
      }
    }

    for (let index = 0; index < pageCount; index += 1) {
      if (signal?.aborted) {
        throw new ProcessingError("cancelled", "Redaction was cancelled.");
      }
      const pageNumber = index + 1;
      onProgress?.({
        phase: "processing",
        percent: progressPercent(index, pageCount),
        current: index,
        total: pageCount,
        message: `Rendering page ${pageNumber} of ${pageCount}.`,
      });
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = renderScaleForPage(base.width, base.height);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const context = canvas.getContext("2d");
      if (!context) {
        page.cleanup();
        throw new ProcessingError(
          "worker-failed",
          "Canvas rendering is unavailable in this browser.",
        );
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({
        canvas,
        canvasContext: context,
        viewport,
        intent: "display",
        annotationMode: AnnotationMode.ENABLE,
        background: "rgb(255,255,255)",
      }).promise;
      page.cleanup();

      const padding = Math.max(1, Math.ceil(scale * 1.25));
      context.fillStyle = "#000000";
      for (const region of options.regions.filter(
        (item) => item.pageNumber === pageNumber,
      )) {
        const x = Math.round(region.x * canvas.width) - padding;
        const y = Math.round(region.y * canvas.height) - padding;
        const width = Math.round(region.width * canvas.width) + padding * 2;
        const height = Math.round(region.height * canvas.height) + padding * 2;
        context.fillRect(x, y, width, height);
      }

      const blob = await canvasToBlob(canvas, "image/png");
      const image = await output.embedPng(
        new Uint8Array(await blob.arrayBuffer()),
      );
      const outputPage = output.addPage([base.width, base.height]);
      outputPage.drawImage(image, {
        x: 0,
        y: 0,
        width: base.width,
        height: base.height,
      });
      widths.push(base.width);
      heights.push(base.height);
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.({
        phase: "processing",
        percent: progressPercent(index + 1, pageCount),
        current: index + 1,
        total: pageCount,
        message: `Redacted page ${pageNumber} of ${pageCount}.`,
      });
    }

    if (!options.sanitizeMetadata) {
      applyBasicMetadata(output, info);
    }

    onProgress?.({
      phase: "building",
      percent: 94,
      current: pageCount,
      total: pageCount,
      message: "Building the image-only redacted PDF.",
    });
    let outputBytes: Uint8Array;
    try {
      outputBytes = await output.save({
        useObjectStreams: true,
        addDefaultPage: false,
        updateFieldAppearances: false,
        objectsPerTick: 50,
      });
    } catch (error) {
      throw new ProcessingError(
        "worker-failed",
        "The redacted PDF could not be written.",
        error instanceof Error ? error.message : String(error),
      );
    }

    const verified = await PDFDocument.load(outputBytes, {
      updateMetadata: false,
    });
    assertOutputStructure(verified, pageCount, options.sanitizeMetadata);

    onProgress?.({
      phase: "finishing",
      percent: 100,
      current: pageCount,
      total: pageCount,
      message: "Redacted PDF verified.",
    });
    return {
      files: [
        {
          name: safeOutputName(file.name, "-redacted"),
          bytes: outputBytes,
          mimeType: "application/pdf",
        },
      ],
      summary: {
        pageCount,
        regionCount: options.regions.length,
        outputBytes: outputBytes.byteLength,
        durationMs: Date.now() - started,
        sanitizedMetadata: options.sanitizeMetadata,
        widthPt: widths,
        heightPt: heights,
      },
    };
  } finally {
    await loaded.destroy();
  }
}

export function redactionPagesLabel(regions: RedactRegion[]): string {
  const pages = [...new Set(regions.map((region) => region.pageNumber))].sort(
    (a, b) => a - b,
  );
  return pages.length === 1
    ? `page ${pages[0]}`
    : `pages ${pages.join(", ")}`;
}

export function assertNoUnknownPdfObjects(document: PDFDocument): void {
  for (const page of document.getPages()) {
    const annotations = page.node.Annots();
    if (!annotations) continue;
    for (let index = 0; index < annotations.size(); index += 1) {
      const item = annotations.get(index);
      if (item instanceof PDFRef) {
        const resolved = document.context.lookup(item);
        if (resolved === undefined) {
          throw new ProcessingError(
            "no-output",
            "The redacted PDF contains a broken annotation reference.",
          );
        }
      }
    }
  }
}


