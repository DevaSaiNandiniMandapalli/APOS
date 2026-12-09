import { ProcessingError } from "../engine/processing-errors";
import { PROCESSING_LIMITS } from "../engine/processing-limits";

function parsePageNumber(raw: string, pageCount: number): number {
  if (!/^\d+$/.test(raw)) {
    throw new ProcessingError(
      "invalid-page-range",
      `“${raw}” is not a valid page number.`,
      "Use numbers like 1, 3-5, or 8.",
    );
  }
  const value = Number(raw);
  if (value < 1 || value > pageCount) {
    throw new ProcessingError(
      "invalid-page-range",
      `Page ${value} is outside this PDF (1–${pageCount}).`,
    );
  }
  return value;
}

/** Comma-separated ranges → one ordered 1-based page list per output. */
export function parseRangeList(
  spec: string,
  pageCount: number,
): number[][] {
  const chunks = spec
    .split(",")
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  if (chunks.length === 0) {
    throw new ProcessingError(
      "invalid-page-range",
      "Enter at least one page range.",
    );
  }
  if (chunks.length > PROCESSING_LIMITS.maxSplitOutputs) {
    throw new ProcessingError(
      "too-many-files",
      `Split supports at most ${PROCESSING_LIMITS.maxSplitOutputs} output ranges.`,
    );
  }

  return chunks.map((chunk) => {
    const parts = chunk.split("-").map((part) => part.trim());
    if (parts.length === 1) {
      return [parsePageNumber(parts[0], pageCount)];
    }
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new ProcessingError(
        "invalid-page-range",
        `“${chunk}” is not a valid page range.`,
      );
    }
    const start = parsePageNumber(parts[0], pageCount);
    const end = parsePageNumber(parts[1], pageCount);
    if (start > end) {
      throw new ProcessingError(
        "invalid-page-range",
        `Range “${chunk}” runs backwards.`,
      );
    }
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  });
}

/** Page boundaries ("2,5") → ranges [1-2, 3-5, 6-end]. */
export function parseBoundaries(
  spec: string,
  pageCount: number,
): number[][] {
  const boundaries = spec
    .split(",")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => parsePageNumber(chunk, pageCount))
    .sort((a, b) => a - b);

  if (boundaries.length === 0) {
    throw new ProcessingError(
      "invalid-page-range",
      "Enter at least one page boundary.",
    );
  }
  const unique = [...new Set(boundaries)];
  if (unique[unique.length - 1] >= pageCount) {
    throw new ProcessingError(
      "invalid-page-range",
      `A boundary must be between 1 and ${pageCount - 1} for this PDF.`,
    );
  }
  if (unique.length + 1 > PROCESSING_LIMITS.maxSplitOutputs) {
    throw new ProcessingError(
      "too-many-files",
      `Split supports at most ${PROCESSING_LIMITS.maxSplitOutputs} outputs.`,
    );
  }

  const ranges: number[][] = [];
  let start = 1;
  for (const boundary of unique) {
    ranges.push(
      Array.from(
        { length: boundary - start + 1 },
        (_, index) => start + index,
      ),
    );
    start = boundary + 1;
  }
  ranges.push(
    Array.from({ length: pageCount - start + 1 }, (_, index) => start + index),
  );
  return ranges;
}

export function everyNPages(
  pageCount: number,
  pagesPerFile: number,
): number[][] {
  if (!Number.isInteger(pagesPerFile) || pagesPerFile < 1) {
    throw new ProcessingError(
      "invalid-page-range",
      "Pages per file must be a whole number of at least 1.",
    );
  }
  if (Math.ceil(pageCount / pagesPerFile) > PROCESSING_LIMITS.maxSplitOutputs) {
    throw new ProcessingError(
      "too-many-files",
      `This would create more than ${PROCESSING_LIMITS.maxSplitOutputs} files.`,
    );
  }
  const ranges: number[][] = [];
  for (let start = 0; start < pageCount; start += pagesPerFile) {
    ranges.push(
      Array.from(
        { length: Math.min(pagesPerFile, pageCount - start) },
        (_, index) => start + index + 1,
      ),
    );
  }
  return ranges;
}

export function flattenRanges(ranges: number[][]): number[] {
  return [...new Set(ranges.flat())];
}

export function formatRanges(ranges: number[][]): string[] {
  return ranges.map((range) => {
    if (range.length === 1) return `${range[0]}`;
    return `${range[0]}–${range[range.length - 1]}`;
  });
}
