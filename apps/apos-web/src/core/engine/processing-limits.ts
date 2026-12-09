/**
 * APOS local processing limits.
 *
 * These are product limits, not claims about engine capability. They exist to
 * keep browser memory bounded and to fail clearly instead of crashing a tab.
 */
export const PROCESSING_LIMITS = {
  maxFileBytes: 100 * 1024 * 1024, // 100 MB per PDF
  maxTotalBytes: 250 * 1024 * 1024, // 250 MB per operation
  maxMergeFiles: 20,
  maxSplitOutputs: 100,
  maxPagesPerFile: 2000,
  maxTotalPages: 5000,
  maxExtractPages: 500,
  maxEditorPages: 500,
  maxPageOpsOutput: 500,
  maxDuplicateCopies: 20,
  maxBlankPages: 50,
  maxNupPages: 500,
  maxOverlays: 200,
  maxWatermarkTiles: 400,
  maxThumbnails: 80,
  maxRedactPages: 100,
  maxRedactRegions: 500,
  redactRenderDpi: 200,
  maxRedactPagePixels: 16_000_000,
  maxFilenameLength: 120,
  workerTimeoutMs: 120_000,
} as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatPageSize(
  width: number,
  height: number,
): string {
  return `${Math.round(width)} × ${Math.round(height)} pt`;
}

export function formatRotation(angle: number): string {
  const normalized = ((angle % 360) + 360) % 360;
  return `${normalized}°`;
}
