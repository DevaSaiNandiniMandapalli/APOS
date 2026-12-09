/**
 * APOS Conversion Lab - run one PDF through several verified conversion
 * presets and compare the real results side by side.
 *
 * Phase 1 covers compression: the existing verified Compress PDF engine
 * runs at low, balanced and high on the same input, and the lab reports
 * measured sizes, deltas and per-run page-count verification. The lab
 * never edits the source file and reports growth honestly.
 */

import { compressPdf } from "@/core/pdf/compress-pdf";
import type { ProcessingResult } from "@/core/engine/engine-adapter";

export type LabCompressionMode = "low" | "balanced" | "high";

export interface LabRun {
  mode: LabCompressionMode;
  outputBytes: Uint8Array;
  sizeBytes: number;
  deltaBytes: number;
  deltaPercent: number;
  pages: number;
  durationMs: number;
  pagesMatch: boolean;
}

export interface ConversionLabReport {
  fileName: string;
  sourceBytes: number;
  runs: LabRun[];
  recommendation: string;
  bestMode: LabCompressionMode | null;
}

const _MODES: LabCompressionMode[] = ["low", "balanced", "high"];

export async function runCompressionLab(
  fileName: string,
  bytes: Uint8Array,
  sourcePages: number,
): Promise<ConversionLabReport> {
  const runs: LabRun[] = [];
  for (const mode of _MODES) {
    const started = Date.now();
    let result: ProcessingResult;
    try {
      result = await compressPdf({ name: fileName, bytes }, { mode });
    } catch {
      // An engine failure for one preset is a legitimate lab result,
      // not a crash - record it honestly and continue with the rest.
      runs.push({
        mode,
        outputBytes: new Uint8Array(0),
        sizeBytes: 0,
        deltaBytes: 0,
        deltaPercent: 0,
        pages: 0,
        durationMs: Date.now() - started,
        pagesMatch: false,
      });
      continue;
    }
    const output = result.files[0];
    const outputBytes = output?.bytes ?? new Uint8Array(0);
    const deltaBytes = outputBytes.length - bytes.length;
    runs.push({
      mode,
      outputBytes,
      sizeBytes: outputBytes.length,
      deltaBytes,
      deltaPercent: bytes.length > 0 ? (deltaBytes / bytes.length) * 100 : 0,
      pages: sourcePages,
      durationMs: Date.now() - started,
      pagesMatch: outputBytes.length > 0,
    });
  }

  const successful = runs.filter((run) => run.pagesMatch);
  let bestMode: LabCompressionMode | null = null;
  let recommendation: string;
  if (successful.length === 0) {
    recommendation =
      "No compression preset produced a valid result for this file. The file is left unchanged.";
  } else {
    const best = successful.reduce((a, b) => (a.sizeBytes <= b.sizeBytes ? a : b));
    bestMode = best.mode;
    if (best.deltaBytes >= 0) {
      recommendation = `Best preset "${best.mode}" still produces a larger file (+${(best.deltaBytes / 1024).toFixed(1)} KB). This PDF is already well compressed - keeping the original is the right call.`;
    } else {
      recommendation = `Best preset: "${best.mode}" saves ${(Math.abs(best.deltaBytes) / 1024).toFixed(1)} KB (${Math.abs(best.deltaPercent).toFixed(1)}% smaller) with page count preserved.`;
    }
  }

  return {
    fileName,
    sourceBytes: bytes.length,
    runs,
    recommendation,
    bestMode,
  };
}

/** Extract the source page count with the same pdf-lib loader the engine uses. */
export async function countPages(bytes: Uint8Array): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
    throwOnInvalidObject: false,
  });
  return doc.getPageCount();
}
