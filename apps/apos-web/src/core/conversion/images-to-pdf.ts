import { PDFDocument } from "pdf-lib";
import { ConversionError } from "./conversion-errors";
import { CONVERSION_LIMITS } from "./conversion-limits";
import { sanitizeBaseName } from "@/core/files/file-naming";

export type ImagePageSize = "a4" | "letter" | "legal" | "fit";
export type ImageOrientation = "portrait" | "landscape";
export type ImageFit = "contain" | "cover";
export type ImageEncoding = "jpeg" | "png";

export interface ImageInput {
  file: File;
  name: string;
  rotation: number;
}

export interface ImagesToPdfOptions {
  pageSize: ImagePageSize;
  orientation: ImageOrientation;
  fit: ImageFit;
  margin: number;
  encoding: ImageEncoding;
  quality: number;
  baseName: string;
}

export interface ImagesToPdfResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  warnings: string[];
}

export interface ImageValidation {
  format: "png" | "jpeg" | "webp";
  mimeType: string;
  width: number;
  height: number;
}

const STANDARD_SIZES: Record<"a4" | "letter" | "legal", [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function hasSignature(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

function isWebp(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  );
}

async function decodeBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to the HTMLImageElement path for browsers that cannot
      // decode this image through createImageBitmap.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function validateImageFile(file: File): Promise<ImageValidation> {
  if (!file.name || file.size === 0) {
    throw new ConversionError("empty-file", `“${file.name}” is empty.`);
  }
  if (file.size > CONVERSION_LIMITS.imageMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `“${file.name}” exceeds the 25 MB image limit.`,
    );
  }
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  let format: ImageValidation["format"];
  if (hasSignature(head, PNG_SIGNATURE) || extension === "png") {
    format = "png";
  } else if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    format = "jpeg";
  } else if (isWebp(head)) {
    format = "webp";
  } else {
    throw new ConversionError(
      "unsupported-image",
      `“${file.name}” is not a supported PNG, JPEG or WebP image.`,
      "TIFF, HEIC and SVG are not decoded by this browser engine.",
    );
  }
  if (format === "png" && !hasSignature(head, PNG_SIGNATURE)) {
    throw new ConversionError(
      "invalid-image",
      `“${file.name}” has a .png name but does not contain a PNG signature.`,
    );
  }
  if (!["png", "jpg", "jpeg", "webp"].includes(extension)) {
    throw new ConversionError(
      "unsupported-image",
      `“${file.name}” must use a .png, .jpg, .jpeg or .webp extension.`,
    );
  }
  try {
    const image = await decodeBitmap(file);
    const width = image.width;
    const height = image.height;
    if ("close" in image) image.close();
    if (!width || !height) throw new Error("empty image");
    return {
      format,
      mimeType: format === "png" ? "image/png" : format === "jpeg" ? "image/jpeg" : "image/webp",
      width,
      height,
    };
  } catch (error) {
    throw new ConversionError(
      "invalid-image",
      `“${file.name}” could not be decoded by this browser.`,
      error instanceof Error ? error.message : String(error),
    );
  }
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
        else reject(new ConversionError("render-failed", "The image could not be encoded."));
      },
      mimeType,
      quality,
    );
  });
}

async function prepareImage(
  file: File,
  rotation: number,
  options: ImagesToPdfOptions,
  coverAspect: number | null,
): Promise<{ bytes: Uint8Array; width: number; height: number; mimeType: string }> {
  const source = await decodeBitmap(file);
  const sourceWidth = source.width;
  const sourceHeight = source.height;
  const normalized = ((rotation % 360) + 360) % 360;
  if (![0, 90, 180, 270].includes(normalized)) {
    if ("close" in source) source.close();
    throw new ConversionError("invalid-rotation", "Image rotation must be 0°, 90°, 180° or 270°.");
  }

  const rotatedWidth = normalized % 180 === 0 ? sourceWidth : sourceHeight;
  const rotatedHeight = normalized % 180 === 0 ? sourceHeight : sourceWidth;
  const rotatedCanvas = document.createElement("canvas");
  rotatedCanvas.width = rotatedWidth;
  rotatedCanvas.height = rotatedHeight;
  const rotatedContext = rotatedCanvas.getContext("2d");
  if (!rotatedContext) {
    if ("close" in source) source.close();
    throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
  }
  rotatedContext.save();
  rotatedContext.translate(rotatedWidth / 2, rotatedHeight / 2);
  rotatedContext.rotate((normalized * Math.PI) / 180);
  rotatedContext.drawImage(source, -sourceWidth / 2, -sourceHeight / 2);
  rotatedContext.restore();
  if ("close" in source) source.close();

  let finalCanvas = rotatedCanvas;
  if (coverAspect !== null) {
    const rotatedAspect = rotatedWidth / rotatedHeight;
    let cropWidth = rotatedWidth;
    let cropHeight = rotatedHeight;
    if (rotatedAspect > coverAspect) {
      cropWidth = rotatedHeight * coverAspect;
    } else {
      cropHeight = rotatedWidth / coverAspect;
    }
    const cropX = (rotatedWidth - cropWidth) / 2;
    const cropY = (rotatedHeight - cropHeight) / 2;
    const cropCanvas = document.createElement("canvas");
    const scaleDown = Math.min(
      1,
      CONVERSION_LIMITS.imageMaxDimension / Math.max(cropWidth, cropHeight),
    );
    cropCanvas.width = Math.max(1, Math.round(cropWidth * scaleDown));
    cropCanvas.height = Math.max(1, Math.round(cropHeight * scaleDown));
    const cropContext = cropCanvas.getContext("2d");
    if (!cropContext) {
      throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
    }
    cropContext.fillStyle = "#ffffff";
    cropContext.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
    cropContext.drawImage(
      rotatedCanvas,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      cropCanvas.width,
      cropCanvas.height,
    );
    finalCanvas = cropCanvas;
  } else {
    const scaleDown = Math.min(
      1,
      CONVERSION_LIMITS.imageMaxDimension /
        Math.max(finalCanvas.width, finalCanvas.height),
    );
    if (scaleDown < 1) {
      const scaled = document.createElement("canvas");
      scaled.width = Math.max(1, Math.round(finalCanvas.width * scaleDown));
      scaled.height = Math.max(1, Math.round(finalCanvas.height * scaleDown));
      const context = scaled.getContext("2d");
      if (!context) {
        throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, scaled.width, scaled.height);
      context.drawImage(finalCanvas, 0, 0, scaled.width, scaled.height);
      finalCanvas = scaled;
    }
  }

  if (options.encoding === "jpeg" && finalCanvas === rotatedCanvas) {
    const flattened = document.createElement("canvas");
    flattened.width = finalCanvas.width;
    flattened.height = finalCanvas.height;
    const context = flattened.getContext("2d");
    if (!context) {
      throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, flattened.width, flattened.height);
    context.drawImage(finalCanvas, 0, 0);
    finalCanvas = flattened;
  }

  const mimeType = options.encoding === "jpeg" ? "image/jpeg" : "image/png";
  const blob = await canvasToBlob(
    finalCanvas,
    mimeType,
    options.encoding === "jpeg" ? options.quality : undefined,
  );
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    width: finalCanvas.width,
    height: finalCanvas.height,
    mimeType,
  };
}

function pageDimensions(
  imageWidth: number,
  imageHeight: number,
  options: ImagesToPdfOptions,
): [number, number] {
  let width: number;
  let height: number;
  if (options.pageSize === "fit") {
    width = (imageWidth * 72) / 96 + options.margin * 2;
    height = (imageHeight * 72) / 96 + options.margin * 2;
  } else {
    const [baseWidth, baseHeight] = STANDARD_SIZES[options.pageSize];
    const landscape = options.orientation === "landscape";
    width = landscape ? baseHeight : baseWidth;
    height = landscape ? baseWidth : baseHeight;
  }
  const wantsLandscape = options.orientation === "landscape";
  if (wantsLandscape && width < height) [width, height] = [height, width];
  if (!wantsLandscape && width > height) [width, height] = [height, width];
  return [width, height];
}

export async function createPdfFromImages(
  images: ImageInput[],
  options: ImagesToPdfOptions,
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
): Promise<ImagesToPdfResult> {
  if (images.length === 0) {
    throw new ConversionError("no-images", "Add at least one image.");
  }
  if (images.length > CONVERSION_LIMITS.imagesToPdfMaxFiles) {
    throw new ConversionError(
      "too-many-files",
      `Images to PDF accepts at most ${CONVERSION_LIMITS.imagesToPdfMaxFiles} images.`,
    );
  }
  const totalBytes = images.reduce((sum, image) => sum + image.file.size, 0);
  if (totalBytes > CONVERSION_LIMITS.imagesTotalBytes) {
    throw new ConversionError(
      "total-too-large",
      "The selected images exceed the 150 MB total limit.",
    );
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle("APOS images");
  pdf.setProducer("APOS Browser PDF Engine");
  pdf.setCreator("APOS");
  const warnings = new Set<string>();

  for (let index = 0; index < images.length; index += 1) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Image conversion was cancelled.");
    }
    const input = images[index];
    onProgress?.({
      phase: "processing",
      percent: 4 + Math.round((index / images.length) * 86),
      message: `Preparing image ${index + 1} of ${images.length}: ${input.name}`,
    });

    const validation = await validateImageFile(input.file);
    if (validation.format === "webp") {
      warnings.add(
        "WebP images are decoded and re-encoded for PDF embedding; the original image file is unchanged.",
      );
    }
    const normalizedRotation = ((input.rotation % 360) + 360) % 360;
    const rotatedWidth =
      normalizedRotation % 180 === 0 ? validation.width : validation.height;
    const rotatedHeight =
      normalizedRotation % 180 === 0 ? validation.height : validation.width;
    const provisional = pageDimensions(rotatedWidth, rotatedHeight, options);
    const margin = Math.min(
      options.margin,
      Math.min(provisional[0], provisional[1]) / 4,
    );
    const availableWidth = Math.max(1, provisional[0] - margin * 2);
    const availableHeight = Math.max(1, provisional[1] - margin * 2);
    const coverAspect =
      options.fit === "cover" ? availableWidth / availableHeight : null;
    const prepared = await prepareImage(
      input.file,
      input.rotation,
      options,
      coverAspect,
    );
    if (prepared.width > CONVERSION_LIMITS.imageMaxDimension || prepared.height > CONVERSION_LIMITS.imageMaxDimension) {
      warnings.add(
        "One or more images were resized to keep browser memory bounded.",
      );
    }

    const [pageWidth, pageHeight] = provisional;
    const page = pdf.addPage([pageWidth, pageHeight]);
    const embedded =
      prepared.mimeType === "image/jpeg"
        ? await pdf.embedJpg(prepared.bytes)
        : await pdf.embedPng(prepared.bytes);
    if (options.fit === "cover") {
      page.drawImage(embedded, {
        x: margin,
        y: margin,
        width: availableWidth,
        height: availableHeight,
      });
    } else {
      const ratio = Math.min(
        availableWidth / prepared.width,
        availableHeight / prepared.height,
      );
      const drawWidth = prepared.width * ratio;
      const drawHeight = prepared.height * ratio;
      page.drawImage(embedded, {
        x: (pageWidth - drawWidth) / 2,
        y: (pageHeight - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      });
    }
  }

  onProgress?.({
    phase: "finalizing",
    percent: 94,
    message: "Writing and validating the PDF…",
  });
  const bytes = await pdf.save();
  try {
    const reopened = await PDFDocument.load(bytes);
    if (reopened.getPageCount() !== images.length) {
      throw new Error("Page count mismatch");
    }
  } catch (error) {
    throw new ConversionError(
      "output-invalid",
      "The generated PDF did not pass validation.",
      error instanceof Error ? error.message : String(error),
    );
  }

  warnings.add(
    "Images are re-encoded into the PDF to apply rotation and quality settings; the original image files are unchanged.",
  );
  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "Images to PDF conversion complete.",
  });
  return {
    bytes,
    name: `${sanitizeBaseName(options.baseName)}-images.pdf`,
    pageCount: images.length,
    warnings: [...warnings],
  };
}
