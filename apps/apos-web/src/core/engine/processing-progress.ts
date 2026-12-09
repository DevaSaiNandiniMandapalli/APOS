export type ProcessingPhase =
  | "validating"
  | "loading"
  | "processing"
  | "building"
  | "finishing";

export interface ProcessingProgress {
  phase: ProcessingPhase;
  /** 0–100. Always computed, never estimated from a fake timer. */
  percent: number;
  current: number;
  total: number;
  message: string;
}

export function progressPercent(current: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / total) * 100)));
}
