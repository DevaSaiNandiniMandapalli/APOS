import { PDFDocument } from "pdf-lib";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { ProcessingError } from "@/core/engine/processing-errors";
import {
  addPageNumbers,
  addWatermark,
  cropPdf,
} from "@/core/pdf/pdf-editor-processor";
import { rotatePdf } from "@/core/pdf/pdf-processor";

export type WorkflowStep =
  | { id: string; type: "rotate"; rotation: 90 | 180 | 270 }
  | {
      id: string;
      type: "watermark";
      text: string;
      opacity: number;
      fontSize: number;
      rotation: 0 | 45 | 90;
    }
  | {
      id: string;
      type: "page-numbers";
      position: "bottom-center" | "bottom-right" | "top-center";
      startNumber: number;
      prefix: string;
    }
  | {
      id: string;
      type: "crop";
      top: number;
      bottom: number;
      left: number;
      right: number;
    };

export interface WorkflowResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  stepResults: Array<{ id: string; type: string; pages: number }>;
  warnings: string[];
}

export const WORKFLOW_LIMITS = {
  maxSteps: 8,
  maxBytes: 100 * 1024 * 1024,
} as const;

function normalizeError(error: unknown): ConversionError {
  if (error instanceof ConversionError) return error;
  if (error instanceof ProcessingError) {
    return new ConversionError(error.code, error.message, error.detail);
  }
  if (error instanceof Error) {
    return new ConversionError("workflow-failed", error.message);
  }
  return new ConversionError("workflow-failed", String(error));
}

async function pageCount(bytes: Uint8Array): Promise<number> {
  const document = await PDFDocument.load(bytes);
  const count = document.getPageCount();
  if (!count) throw new ConversionError("no-pages", "The PDF has no pages.");
  return count;
}

export async function runWorkflow(
  file: File,
  steps: WorkflowStep[],
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: {
      stepIndex: number;
      totalSteps: number;
      percent: number;
      message: string;
    }) => void;
    signal?: AbortSignal;
  } = {},
): Promise<WorkflowResult> {
  if (file.size > WORKFLOW_LIMITS.maxBytes) {
    throw new ConversionError(
      "file-too-large",
      "Workflow Builder accepts PDFs up to 100 MB.",
    );
  }
  if (steps.length === 0) {
    throw new ConversionError("no-steps", "Add at least one workflow step.");
  }
  if (steps.length > WORKFLOW_LIMITS.maxSteps) {
    throw new ConversionError(
      "too-many-steps",
      `Workflow Builder supports at most ${WORKFLOW_LIMITS.maxSteps} steps.`,
    );
  }
  let bytes = new Uint8Array(await file.arrayBuffer());
  let count = await pageCount(bytes);
  const allPages = Array.from({ length: count }, (_, index) => index);
  const stepResults: WorkflowResult["stepResults"] = [];
  const warnings: string[] = [];
  for (let index = 0; index < steps.length; index += 1) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Workflow execution was cancelled.");
    }
    const step = steps[index];
    onProgress?.({
      stepIndex: index,
      totalSteps: steps.length,
      percent: Math.round((index / steps.length) * 90) + 5,
      message: `Step ${index + 1} of ${steps.length}: ${step.type}`,
    });
    try {
      let result;
      if (step.type === "rotate") {
        const rotations: Record<number, number> = {};
        for (const page of allPages) rotations[page] = step.rotation;
        result = await rotatePdf({ name: file.name, bytes }, { rotations });
      } else if (step.type === "watermark") {
        if (!step.text.trim()) {
          throw new ConversionError("invalid-options", "Enter watermark text.");
        }
        result = await addWatermark(
          { name: file.name, bytes },
          {
            kind: "text",
            pages: allPages,
            text: step.text,
            font: "helvetica",
            fontSize: step.fontSize,
            color: "#cc0000",
            opacity: step.opacity,
            rotation: step.rotation,
            position: "center",
            margin: 24,
            tiled: false,
            tileSpacing: 200,
            align: "center",
          },
        );
      } else if (step.type === "page-numbers") {
        result = await addPageNumbers(
          { name: file.name, bytes },
          {
            pages: allPages,
            startNumber: step.startNumber,
            offset: 0,
            prefix: step.prefix,
            suffix: "",
            format: "current-total",
            customFormat: "",
            font: "helvetica",
            fontSize: 9,
            color: "#333333",
            opacity: 1,
            align: "center",
            position: step.position,
            margin: 24,
            totalPages: count,
          },
        );
      } else {
        if ([step.top, step.bottom, step.left, step.right].some((value) => value < 0)) {
          throw new ConversionError("invalid-options", "Crop margins cannot be negative.");
        }
        result = await cropPdf(
          { name: file.name, bytes },
          {
            pages: allPages,
            top: step.top,
            bottom: step.bottom,
            left: step.left,
            right: step.right,
          },
        );
      }
      if (!result.files[0] || result.files[0].bytes.byteLength === 0) {
        throw new ConversionError("output-invalid", "The workflow step produced no PDF.");
      }
      bytes = Uint8Array.from(result.files[0].bytes);
      count = await pageCount(bytes);
      stepResults.push({ id: step.id, type: step.type, pages: count });
    } catch (cause) {
      const error = normalizeError(cause);
      throw new ConversionError(
        "workflow-step-failed",
        `Step ${index + 1} (${step.type}) failed: ${error.message}`,
        error.detail,
      );
    }
  }
  warnings.push(
    "Workflow Builder uses a fixed PDF step allowlist. It does not execute user scripts, shell commands or external actions.",
  );
  return {
    bytes,
    name: `${sanitizeBaseName(file.name)}-workflow.pdf`,
    pageCount: count,
    stepResults,
    warnings,
  };
}
