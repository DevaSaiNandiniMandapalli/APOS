import { PROCESSING_LIMITS } from "../engine/processing-limits";
import { ProcessingError } from "../engine/processing-errors";

export interface RedactRegion {
  id: string;
  pageNumber: number;
  /** Normalized from the left edge, 0..1. */
  x: number;
  /** Normalized from the top edge, 0..1. */
  y: number;
  /** Normalized width, 0..1. */
  width: number;
  /** Normalized height, 0..1. */
  height: number;
}

export interface RedactOptions {
  regions: RedactRegion[];
  /** Remove all document metadata from the rebuilt output. */
  sanitizeMetadata: boolean;
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const REDACTABLE_PAGE_MESSAGE =
  "Redaction requires at least one marked region.";

export function normalizedRect(
  x: number,
  y: number,
  width: number,
  height: number,
): NormalizedRect {
  const left = Math.max(0, Math.min(1, x));
  const top = Math.max(0, Math.min(1, y));
  return {
    x: left,
    y: top,
    width: Math.max(0, Math.min(1 - left, width)),
    height: Math.max(0, Math.min(1 - top, height)),
  };
}

export function regionFromPoints(
  start: { x: number; y: number },
  end: { x: number; y: number },
): NormalizedRect {
  return normalizedRect(
    Math.min(start.x, end.x),
    Math.min(start.y, end.y),
    Math.abs(end.x - start.x),
    Math.abs(end.y - start.y),
  );
}

/**
 * Convert browser client rectangles from a native text selection into
 * normalized page regions. Rects outside the page are clipped away.
 */
export function selectionRectsToRegions(
  rects: RectLike[],
  page: RectLike,
): NormalizedRect[] {
  if (page.width <= 0 || page.height <= 0) return [];
  const regions: NormalizedRect[] = [];
  for (const rect of rects) {
    const left = Math.max(rect.left, page.left);
    const top = Math.max(rect.top, page.top);
    const right = Math.min(rect.left + rect.width, page.left + page.width);
    const bottom = Math.min(rect.top + rect.height, page.top + page.height);
    const width = right - left;
    const height = bottom - top;
    if (width < 1 || height < 1) continue;
    regions.push({
      x: (left - page.left) / page.width,
      y: (top - page.top) / page.height,
      width: width / page.width,
      height: height / page.height,
    });
  }
  return regions;
}

export function validateRedactRegions(
  regions: RedactRegion[],
  pageCount: number,
): string[] {
  const errors: string[] = [];
  if (regions.length === 0) {
    errors.push(REDACTABLE_PAGE_MESSAGE);
  }
  if (regions.length > PROCESSING_LIMITS.maxRedactRegions) {
    errors.push(
      `At most ${PROCESSING_LIMITS.maxRedactRegions} redaction regions are allowed per job.`,
    );
  }
  for (const region of regions) {
    if (
      !Number.isInteger(region.pageNumber) ||
      region.pageNumber < 1 ||
      region.pageNumber > pageCount
    ) {
      errors.push(`A region references page ${region.pageNumber}, which is outside this PDF.`);
      continue;
    }
    if (
      !Number.isFinite(region.x) ||
      !Number.isFinite(region.y) ||
      !Number.isFinite(region.width) ||
      !Number.isFinite(region.height) ||
      region.width <= 0 ||
      region.height <= 0 ||
      region.x < 0 ||
      region.y < 0 ||
      region.x + region.width > 1.001 ||
      region.y + region.height > 1.001
    ) {
      errors.push(`A redaction region on page ${region.pageNumber} has invalid normalized bounds.`);
    }
  }
  return errors;
}

export function renderScaleForPage(
  widthPt: number,
  heightPt: number,
): number {
  if (widthPt <= 0 || heightPt <= 0) {
    throw new ProcessingError("invalid-pdf", "A PDF page has invalid dimensions.");
  }
  const target = PROCESSING_LIMITS.redactRenderDpi / 72;
  const maxPixels = PROCESSING_LIMITS.maxRedactPagePixels;
  const pixels = widthPt * heightPt * target * target;
  if (pixels <= maxPixels) return target;
  return target * Math.sqrt(maxPixels / pixels);
}

export function redactionPagesLabel(regions: RedactRegion[]): string {
  const pages = [...new Set(regions.map((region) => region.pageNumber))].sort(
    (a, b) => a - b,
  );
  return pages.length === 1
    ? `page ${pages[0]}`
    : `pages ${pages.join(", ")}`;
}
