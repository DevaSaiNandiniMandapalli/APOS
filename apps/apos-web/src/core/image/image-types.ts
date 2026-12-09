/** Browser-local image types and limits for Image Studio. */

export type ImageInputFormat = "png" | "jpeg" | "webp" | "gif" | "bmp";
export type ImageOutputFormat = "png" | "jpeg" | "webp";

export interface ImageInfo {
  format: ImageInputFormat;
  mimeType: string;
  width: number;
  height: number;
  size: number;
}

export interface ImageOutput {
  bytes: Uint8Array;
  name: string;
  mimeType: string;
  width: number;
  height: number;
  format: ImageOutputFormat;
  sourceName: string;
  sourceBytes: number;
}

export type ImageOperation = "convert" | "compress" | "resize";

export interface ImageOptions {
  operation: ImageOperation;
  outputFormat: ImageOutputFormat;
  quality: number;
  maxDimensionPercent: number;
  resizeMode: "dimensions" | "percentage";
  width: number;
  height: number;
  percentage: number;
  maintainAspect: boolean;
}

export const IMAGE_LIMITS = {
  maxBytes: 25 * 1024 * 1024,
  maxPixels: 40_000_000,
  maxDimension: 6000,
  maxOutputDimension: 6000,
  maxBatchFiles: 20,
  maxBatchBytes: 150 * 1024 * 1024,
} as const;

export const IMAGE_FORMAT_LABELS: Record<ImageInputFormat, string> = {
  png: "PNG",
  jpeg: "JPEG",
  webp: "WebP",
  gif: "GIF",
  bmp: "BMP",
};

export const IMAGE_MIME: Record<ImageOutputFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export const IMAGE_EXTENSION: Record<ImageOutputFormat, string> = {
  png: "png",
  jpeg: "jpg",
  webp: "webp",
};
