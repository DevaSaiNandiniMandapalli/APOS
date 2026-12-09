/** Pure PDF-space to viewport-space coordinate helpers. */

export function applyPdfMatrix(
  matrix: number[],
  x: number,
  y: number,
): { x: number; y: number } {
  return {
    x: matrix[0] * x + matrix[2] * y + matrix[4],
    y: matrix[1] * x + matrix[3] * y + matrix[5],
  };
}

export function normalizeViewportRect(
  matrix: number[],
  rect: number[],
): { x0: number; y0: number; x1: number; y1: number } | null {
  if (rect.length < 4) return null;
  const a = applyPdfMatrix(matrix, Number(rect[0]), Number(rect[1]));
  const b = applyPdfMatrix(matrix, Number(rect[2]), Number(rect[3]));
  if (
    !Number.isFinite(a.x) ||
    !Number.isFinite(a.y) ||
    !Number.isFinite(b.x) ||
    !Number.isFinite(b.y)
  ) {
    return null;
  }
  return {
    x0: Math.min(a.x, b.x),
    y0: Math.min(a.y, b.y),
    x1: Math.max(a.x, b.x),
    y1: Math.max(a.y, b.y),
  };
}
