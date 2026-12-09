import type { PDFPage } from "pdf-lib";

/**
 * Geometry helpers for APOS editor overlays.
 *
 * PDF pages use a bottom-left origin in unrotated user space. The editing UI
 * uses a top-left origin in the page's displayed orientation (after /Rotate).
 * These helpers are the single conversion boundary between the two.
 */

export type PageRotation = 0 | 90 | 180 | 270;

export interface DisplayRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfPoint {
  x: number;
  y: number;
}

export interface PageGeometry {
  /** Visible crop box origin in PDF user space. */
  cropX: number;
  cropY: number;
  /** Unrotated crop box dimensions in PDF points. */
  width: number;
  height: number;
  /** Displayed dimensions after page rotation. */
  displayWidth: number;
  displayHeight: number;
  rotation: PageRotation;
  mediaWidth: number;
  mediaHeight: number;
}

export function normalizeRotation(value: number): PageRotation {
  const normalized = ((Math.round(value / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

export function geometryForPage(page: PDFPage): PageGeometry {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const rotation = normalizeRotation(page.getRotation().angle);
  const displayWidth = rotation % 180 === 0 ? crop.width : crop.height;
  const displayHeight = rotation % 180 === 0 ? crop.height : crop.width;
  return {
    cropX: crop.x,
    cropY: crop.y,
    width: crop.width,
    height: crop.height,
    displayWidth,
    displayHeight,
    rotation,
    mediaWidth: media.width,
    mediaHeight: media.height,
  };
}

/** Map a displayed top-left point into unrotated PDF user space. */
export function displayPointToPdf(
  point: PdfPoint,
  geometry: PageGeometry,
): PdfPoint {
  const { cropX, cropY, width, height, rotation } = geometry;
  switch (rotation) {
    case 90:
      return { x: cropX + point.y, y: cropY + point.x };
    case 180:
      return { x: cropX + width - point.x, y: cropY + height - point.y };
    case 270:
      return { x: cropX + height - point.y, y: cropY + width - point.x };
    default:
      return { x: cropX + point.x, y: cropY + height - point.y };
  }
}

/** Map a displayed top-left rectangle into a PDF bottom-left rectangle. */
export function displayRectToPdf(
  rect: DisplayRect,
  geometry: PageGeometry,
): DisplayRect {
  const corners = [
    displayPointToPdf({ x: rect.x, y: rect.y }, geometry),
    displayPointToPdf(
      { x: rect.x + rect.width, y: rect.y + rect.height },
      geometry,
    ),
  ];
  const x = Math.min(corners[0].x, corners[1].x);
  const y = Math.min(corners[0].y, corners[1].y);
  return {
    x,
    y,
    width: Math.abs(corners[1].x - corners[0].x),
    height: Math.abs(corners[1].y - corners[0].y),
  };
}

/** Rotate a displayed top-left point clockwise around a centre. */
export function rotateDisplayPoint(
  point: PdfPoint,
  centre: PdfPoint,
  degreesAngle: number,
): PdfPoint {
  const radians = (degreesAngle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const dx = point.x - centre.x;
  const dy = point.y - centre.y;
  return {
    x: centre.x + dx * cos - dy * sin,
    y: centre.y + dx * sin + dy * cos,
  };
}

/**
 * pdf-lib rotates counter-clockwise in PDF user space. The viewer applies the
 * page /Rotate clockwise. To make text appear at `displayRotation` (clockwise),
 * draw it at this counter-clockwise angle.
 */
export function pdfTextRotation(
  displayRotation: number,
  pageRotation: PageRotation,
): number {
  return ((pageRotation - displayRotation) % 360 + 360) % 360;
}

export interface DisplayInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Convert insets expressed on the *displayed* page into a new CropBox in
 * unrotated PDF space. The original CropBox/MediaBox origin is preserved.
 */
export function cropBoxFromDisplayInsets(
  geometry: PageGeometry,
  insets: DisplayInsets,
): { x: number; y: number; width: number; height: number } {
  const { cropX, cropY, width, height, rotation } = geometry;
  const { top, bottom, left, right } = insets;
  let x = cropX;
  let y = cropY;
  let newWidth = width - left - right;
  let newHeight = height - top - bottom;

  switch (rotation) {
    case 90:
      x = cropX + top;
      y = cropY + left;
      newWidth = width - top - bottom;
      newHeight = height - left - right;
      break;
    case 180:
      x = cropX + right;
      y = cropY + top;
      newWidth = width - left - right;
      newHeight = height - top - bottom;
      break;
    case 270:
      x = cropX + bottom;
      y = cropY + right;
      newWidth = width - top - bottom;
      newHeight = height - left - right;
      break;
    default:
      x = cropX + left;
      y = cropY + bottom;
      break;
  }

  return { x, y, width: Math.max(0, newWidth), height: Math.max(0, newHeight) };
}

export function isRectInsidePage(
  rect: DisplayRect,
  geometry: PageGeometry,
  tolerance = 0.5,
): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.x >= -tolerance &&
    rect.y >= -tolerance &&
    rect.x + rect.width <= geometry.displayWidth + tolerance &&
    rect.y + rect.height <= geometry.displayHeight + tolerance
  );
}

export function clampRectToPage(
  rect: DisplayRect,
  geometry: PageGeometry,
): DisplayRect {
  const width = Math.min(Math.max(1, rect.width), geometry.displayWidth);
  const height = Math.min(Math.max(1, rect.height), geometry.displayHeight);
  return {
    x: Math.min(Math.max(0, rect.x), Math.max(0, geometry.displayWidth - width)),
    y: Math.min(
      Math.max(0, rect.y),
      Math.max(0, geometry.displayHeight - height),
    ),
    width,
    height,
  };
}
