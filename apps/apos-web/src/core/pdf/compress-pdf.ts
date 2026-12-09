import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  type PDFDict,
  type PDFRef,
} from "pdf-lib";
import { loadPdfDocument } from "./pdf-loader";
import { ProcessingError } from "../engine/processing-errors";
import { PROCESSING_LIMITS, formatBytes } from "../engine/processing-limits";
import { progressPercent } from "../engine/processing-progress";
import { safeOutputName } from "../files/file-naming";
import type {
  ProcessingResult,
  ProgressListener,
} from "../engine/engine-adapter";
import type { PdfBytesInput } from "./pdf-processor";

export type CompressionMode = "low" | "balanced" | "high";

export interface CompressionOptions {
  mode: CompressionMode;
}

export const COMPRESSION_MODES: Record<
  CompressionMode,
  {
    label: string;
    description: string;
    quality: number;
    maxDimension: number;
    minBytes: number;
    minPixels: number;
    optimizeImages: boolean;
  }
> = {
  low: {
    label: "Low compression / high quality",
    description:
      "Structural rewrite only. Page images are left untouched, so text and photos keep their original encoding.",
    quality: 0.95,
    maxDimension: 3000,
    minBytes: 256 * 1024,
    minPixels: 2_000_000,
    optimizeImages: false,
  },
  balanced: {
    label: "Recommended compression",
    description:
      "Structural rewrite plus conservative JPEG downsampling for large photos. Text, fonts, forms and annotations are not rasterized.",
    quality: 0.82,
    maxDimension: 2200,
    minBytes: 100 * 1024,
    minPixels: 1_000_000,
    optimizeImages: true,
  },
  high: {
    label: "High compression / smaller file",
    description:
      "Stronger JPEG downsampling for image-heavy PDFs. Text and vector content stay intact; small or already-optimized images are skipped.",
    quality: 0.65,
    maxDimension: 1500,
    minBytes: 48 * 1024,
    minPixels: 400_000,
    optimizeImages: true,
  },
};

interface ImageCandidate {
  ref: PDFRef;
  dict: PDFDict;
  bytes: Uint8Array;
  width: number;
  height: number;
}

function pageCount(document: PDFDocument): number {
  const count = document.getPageCount();
  if (count === 0) {
    throw new ProcessingError("no-pages", "This PDF has no pages.");
  }
  if (count > PROCESSING_LIMITS.maxPagesPerFile) {
    throw new ProcessingError(
      "page-limit",
      `This PDF has ${count} pages. The limit is ${PROCESSING_LIMITS.maxPagesPerFile}.`,
    );
  }
  return count;
}

function isSafeJpegImage(stream: PDFRawStream): ImageCandidate | null {
  const dict = stream.dict;
  const subtype = dict.lookupMaybe(PDFName.of("Subtype"), PDFName);
  if (subtype?.asString() !== "/Image") return null;

  const filter = dict.lookup(PDFName.of("Filter"));
  if (!(filter instanceof PDFName) || filter.asString() !== "/DCTDecode") return null;

  const colorSpace = dict.lookup(PDFName.of("ColorSpace"));
  if (!(colorSpace instanceof PDFName) || colorSpace.asString() !== "/DeviceRGB") {
    return null;
  }

  const bits = dict.lookupMaybe(PDFName.of("BitsPerComponent"), PDFNumber);
  if (!bits || bits.asNumber() !== 8) return null;

  for (const unsafeKey of [
    "SMask",
    "Mask",
    "Decode",
    "DecodeParms",
    "ImageMask",
    "Alternates",
  ]) {
    if (dict.has(PDFName.of(unsafeKey))) return null;
  }

  const width = dict.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber();
  const height = dict.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber();
  if (!width || !height) return null;

  const bytes = stream.getContents();
  if (bytes.length === 0) return null;

  const ref = stream.dict.context.getObjectRef(stream);
  if (!ref) return null;

  return { ref, dict, bytes, width, height };
}

async function recompressJpeg(
  candidate: ImageCandidate,
  mode: CompressionMode,
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const settings = COMPRESSION_MODES[mode];
  if (!settings.optimizeImages) return null;
  if (candidate.bytes.byteLength < settings.minBytes) return null;
  if (candidate.width * candidate.height < settings.minPixels) return null;
  if (
    candidate.width <= settings.maxDimension &&
    candidate.height <= settings.maxDimension
  ) {
    return null;
  }
  if (
    typeof createImageBitmap === "undefined" ||
    typeof OffscreenCanvas === "undefined"
  ) {
    return null;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    const blob = new Blob([candidate.bytes as BlobPart], {
      type: "image/jpeg",
    });
    bitmap = await createImageBitmap(blob, {
      imageOrientation: "none",
      premultiplyAlpha: "none",
      colorSpaceConversion: "none",
    });
    const scale = Math.min(
      1,
      settings.maxDimension / Math.max(candidate.width, candidate.height),
    );
    const width = Math.max(1, Math.round(candidate.width * scale));
    const height = Math.max(1, Math.round(candidate.height * scale));
    if (width >= candidate.width && height >= candidate.height) return null;

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, width, height);
    const output = await canvas.convertToBlob({
      type: "image/jpeg",
      quality: settings.quality,
    });
    const bytes = new Uint8Array(await output.arrayBuffer());
    // Do not replace an image unless the result is meaningfully smaller.
    if (bytes.length === 0 || bytes.length >= candidate.bytes.length * 0.95) {
      return null;
    }
    return { bytes, width, height };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

function installCompressedImage(
  document: PDFDocument,
  candidate: ImageCandidate,
  replacement: { bytes: Uint8Array; width: number; height: number },
): void {
  candidate.dict.set(PDFName.of("Width"), PDFNumber.of(replacement.width));
  candidate.dict.set(PDFName.of("Height"), PDFNumber.of(replacement.height));
  candidate.dict.set(PDFName.of("Length"), PDFNumber.of(replacement.bytes.length));
  candidate.dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
  candidate.dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
  candidate.dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
  document.context.assign(
    candidate.ref,
    PDFRawStream.of(candidate.dict, replacement.bytes),
  );
}

async function saveCompressedDocument(document: PDFDocument): Promise<Uint8Array> {
  try {
    return await document.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
      objectsPerTick: 50,
    });
  } catch (error) {
    throw new ProcessingError(
      "worker-failed",
      "The compressed PDF could not be written.",
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function validateCompressedOutput(
  bytes: Uint8Array,
  expectedPageCount: number,
  expectedDimensions: Array<{ width: number; height: number }>,
): Promise<void> {
  let output: PDFDocument;
  try {
    output = await loadPdfDocument(bytes);
  } catch (error) {
    throw new ProcessingError(
      "invalid-pdf",
      "The compressed PDF could not be reopened.",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (output.getPageCount() !== expectedPageCount) {
    throw new ProcessingError(
      "no-output",
      "Compression changed the page count unexpectedly.",
    );
  }
  const pages = output.getPages();
  for (let index = 0; index < pages.length; index += 1) {
    const expected = expectedDimensions[index];
    const actual = pages[index].getSize();
    if (
      Math.abs(actual.width - expected.width) > 0.01 ||
      Math.abs(actual.height - expected.height) > 0.01
    ) {
      throw new ProcessingError(
        "no-output",
        `Compression changed the dimensions of page ${index + 1}.`,
      );
    }
  }
}

export async function compressPdf(
  input: PdfBytesInput,
  options: CompressionOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const started = Date.now();
  const settings = COMPRESSION_MODES[options.mode];
  if (!settings) {
    throw new ProcessingError("invalid-options", "Choose a valid compression mode.");
  }
  const document = await loadPdfDocument(input.bytes);
  const count = pageCount(document);
  const expectedDimensions = document.getPages().map((page) => {
    const size = page.getSize();
    return { width: size.width, height: size.height };
  });
  const originalBytes = input.bytes.byteLength;

  onProgress?.({
    phase: "loading",
    percent: 4,
    current: 0,
    total: count,
    message: "Reading the PDF structure.",
  });

  let imagesOptimized = 0;
  let imagesSkipped = 0;
  if (settings.optimizeImages) {
    const candidates: ImageCandidate[] = [];
    for (const [, object] of document.context.enumerateIndirectObjects()) {
      if (object instanceof PDFRawStream) {
        const candidate = isSafeJpegImage(object);
        if (candidate) candidates.push(candidate);
      }
    }

    for (let index = 0; index < candidates.length; index += 1) {
      onProgress?.({
        phase: "processing",
        percent: progressPercent(index + 1, candidates.length),
        current: index + 1,
        total: candidates.length,
        message: `Checking embedded image ${index + 1} of ${candidates.length}.`,
      });
      const replacement = await recompressJpeg(candidates[index], options.mode);
      if (replacement) {
        installCompressedImage(document, candidates[index], replacement);
        imagesOptimized += 1;
      } else {
        imagesSkipped += 1;
      }
    }
  }

  onProgress?.({
    phase: "building",
    percent: 92,
    current: count,
    total: count,
    message: "Writing the optimized PDF structure.",
  });

  const bytes = await saveCompressedDocument(document);
  await validateCompressedOutput(bytes, count, expectedDimensions);

  const outputBytes = bytes.byteLength;
  const bytesSaved = originalBytes - outputBytes;
  const percentReduction =
    originalBytes > 0
      ? Math.round((bytesSaved / originalBytes) * 10000) / 100
      : 0;
  const durationMs = Date.now() - started;

  onProgress?.({
    phase: "finishing",
    percent: 100,
    current: count,
    total: count,
    message:
      outputBytes < originalBytes
        ? `Compressed by ${formatBytes(bytesSaved)}.`
        : "The output is not smaller than the source.",
  });

  return {
    files: [
      {
        name: safeOutputName(input.name, "-compressed"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
    summary: {
      mode: options.mode,
      modeLabel: settings.label,
      originalBytes,
      outputBytes,
      bytesSaved,
      percentReduction,
      outputLarger: outputBytes > originalBytes,
      noReduction: outputBytes >= originalBytes,
      durationMs,
      pageCount: count,
      imagesOptimized,
      imagesSkipped,
      structuralOptimization: true,
      imageOptimization: settings.optimizeImages,
    },
  };
}
