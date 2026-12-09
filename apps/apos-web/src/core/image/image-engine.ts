import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName } from "@/core/files/file-naming";
import {
  IMAGE_EXTENSION,
  IMAGE_LIMITS,
  IMAGE_MIME,
  type ImageInfo,
  type ImageInputFormat,
  type ImageOperation,
  type ImageOptions,
  type ImageOutput,
  type ImageOutputFormat,
} from "./image-types";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function hasBytes(head: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => head[index] === value);
}

function startsWithAscii(head: Uint8Array, value: string): boolean {
  if (head.length < value.length) return false;
  return value
    .split("")
    .every((character, index) => head[index] === character.charCodeAt(0));
}

export async function detectImageFormat(file: File): Promise<ImageInputFormat> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  let format: ImageInputFormat | null = null;
  if (hasBytes(head, PNG_SIGNATURE)) format = "png";
  else if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) format = "jpeg";
  else if (
    startsWithAscii(head, "RIFF") &&
    startsWithAscii(head.slice(8), "WEBP")
  )
    format = "webp";
  else if (startsWithAscii(head, "GIF87a") || startsWithAscii(head, "GIF89a"))
    format = "gif";
  else if (startsWithAscii(head, "BM")) format = "bmp";

  if (!format) {
    throw new ConversionError(
      "unsupported-image",
      `"${file.name}" is not a supported PNG, JPEG, WebP, GIF or BMP image.`,
      "TIFF, HEIC and SVG are not decoded by the browser image engine.",
    );
  }
  const expectedExtensions: Record<ImageInputFormat, string[]> = {
    png: ["png"],
    jpeg: ["jpg", "jpeg"],
    webp: ["webp"],
    gif: ["gif"],
    bmp: ["bmp"],
  };
  if (!expectedExtensions[format].includes(extension)) {
    throw new ConversionError(
      "invalid-image",
      `"${file.name}" contains ${format.toUpperCase()} data but does not use a matching file extension.`,
    );
  }
  return format;
}

export async function inspectImage(file: File): Promise<ImageInfo> {
  if (!file.name || file.size === 0) {
    throw new ConversionError("empty-file", `"${file.name || "image"}" is empty.`);
  }
  if (file.size > IMAGE_LIMITS.maxBytes) {
    throw new ConversionError(
      "file-too-large",
      `"${file.name}" exceeds the 25 MB image limit.`,
    );
  }
  const format = await detectImageFormat(file);
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await decodeBitmap(file);
  } catch (cause) {
    throw new ConversionError(
      "invalid-image",
      `"${file.name}" could not be decoded by this browser.`,
      cause instanceof Error ? cause.message : String(cause),
    );
  }
  const width = bitmap.width;
  const height = bitmap.height;
  if ("close" in bitmap) bitmap.close();
  if (!width || !height) {
    throw new ConversionError("invalid-image", `"${file.name}" has no pixels.`);
  }
  if (
    width > IMAGE_LIMITS.maxDimension ||
    height > IMAGE_LIMITS.maxDimension ||
    width * height > IMAGE_LIMITS.maxPixels
  ) {
    throw new ConversionError(
      "image-too-large",
      `"${file.name}" is ${width} × ${height}. The limit is ${IMAGE_LIMITS.maxDimension} pixels per side and ${IMAGE_LIMITS.maxPixels.toLocaleString()} decoded pixels.`,
    );
  }
  return {
    format,
    mimeType: format === "jpeg" ? "image/jpeg" : `image/${format}`,
    width,
    height,
    size: file.size,
  };
}

async function decodeBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to the HTMLImageElement path.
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

function outputDimensions(
  width: number,
  height: number,
  options: ImageOptions,
): { width: number; height: number } {
  if (options.operation === "convert") return { width, height };
  if (options.operation === "compress") {
    const percent = Math.max(10, Math.min(100, options.maxDimensionPercent));
    if (percent === 100) return { width, height };
    return {
      width: Math.max(1, Math.round((width * percent) / 100)),
      height: Math.max(1, Math.round((height * percent) / 100)),
    };
  }
  if (options.resizeMode === "percentage") {
    const percent = Math.max(1, Math.min(400, options.percentage));
    return {
      width: Math.max(1, Math.round((width * percent) / 100)),
      height: Math.max(1, Math.round((height * percent) / 100)),
    };
  }
  let targetWidth = Math.max(1, Math.min(IMAGE_LIMITS.maxOutputDimension, Math.round(options.width)));
  let targetHeight = Math.max(1, Math.min(IMAGE_LIMITS.maxOutputDimension, Math.round(options.height)));
  if (options.maintainAspect) {
    const aspect = width / height;
    if (targetWidth / targetHeight > aspect) {
      targetWidth = Math.max(1, Math.round(targetHeight * aspect));
    } else {
      targetHeight = Math.max(1, Math.round(targetWidth / aspect));
    }
  }
  return { width: targetWidth, height: targetHeight };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ImageOutputFormat,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(
            new ConversionError(
              "encode-failed",
              "The browser could not encode the processed image.",
            ),
          );
          return;
        }
        if (blob.type !== IMAGE_MIME[format]) {
          reject(
            new ConversionError(
              "format-unsupported",
              `This browser cannot encode ${format.toUpperCase()} images.`,
            ),
          );
          return;
        }
        resolve(blob);
      },
      IMAGE_MIME[format],
      format === "png" ? undefined : quality,
    );
  });
}

export async function processImage(
  file: File,
  options: ImageOptions,
  signal?: AbortSignal,
): Promise<{ output: ImageOutput; warnings: string[] }> {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "Image processing was cancelled.");
  }
  const info = await inspectImage(file);
  const warnings: string[] = [];
  if (info.format === "gif") {
    warnings.push("Animated GIFs are processed from their first decoded frame.");
  }
  if (
    options.outputFormat === "jpeg" &&
    ["png", "webp", "gif", "bmp"].includes(info.format)
  ) {
    warnings.push("JPEG has no alpha channel; transparency was flattened onto white.");
  }
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await decodeBitmap(file);
  } catch (cause) {
    throw new ConversionError(
      "invalid-image",
      `"${file.name}" could not be decoded by this browser.`,
      cause instanceof Error ? cause.message : String(cause),
    );
  }
  const target = outputDimensions(bitmap.width, bitmap.height, options);
  if (
    target.width > IMAGE_LIMITS.maxOutputDimension ||
    target.height > IMAGE_LIMITS.maxOutputDimension ||
    target.width * target.height > IMAGE_LIMITS.maxPixels
  ) {
    if ("close" in bitmap) bitmap.close();
    throw new ConversionError(
      "image-too-large",
      `The requested output is ${target.width} × ${target.height}, above the ${IMAGE_LIMITS.maxOutputDimension} px / ${IMAGE_LIMITS.maxPixels.toLocaleString()} pixel limit.`,
    );
  }
  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d");
  if (!context) {
    if ("close" in bitmap) bitmap.close();
    throw new ConversionError("render-failed", "Canvas rendering is unavailable.");
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  if (options.outputFormat === "jpeg") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if ("close" in bitmap) bitmap.close();
  if (signal?.aborted) {
    canvas.width = 0;
    canvas.height = 0;
    throw new ConversionError("cancelled", "Image processing was cancelled.");
  }
  const quality = Math.max(0.1, Math.min(1, options.quality));
  let blob: Blob;
  try {
    blob = await canvasToBlob(canvas, options.outputFormat, quality);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const base = sanitizeBaseName(file.name.replace(/\.[^.]+$/, ""));
  const suffix =
    options.operation === "convert"
      ? "converted"
      : options.operation === "compress"
        ? "compressed"
        : "resized";
  return {
    output: {
      bytes,
      name: `${base}-${suffix}.${IMAGE_EXTENSION[options.outputFormat]}`,
      mimeType: IMAGE_MIME[options.outputFormat],
      width: target.width,
      height: target.height,
      format: options.outputFormat,
      sourceName: file.name,
      sourceBytes: file.size,
    },
    warnings,
  };
}

export function defaultOutputFormat(format: ImageInputFormat): ImageOutputFormat {
  if (format === "jpeg" || format === "png" || format === "webp") return format;
  return "png";
}

export function operationLabel(operation: ImageOperation): string {
  if (operation === "convert") return "conversion";
  if (operation === "compress") return "compression";
  return "resize";
}
