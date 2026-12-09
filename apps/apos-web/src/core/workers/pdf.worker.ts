/// <reference lib="webworker" />
import type {
  WorkerRequest,
  WorkerResponse,
} from "../engine/worker-types";
import {
  extractPages,
  mergePdfs,
  rotatePdf,
  splitPdf,
} from "../pdf/pdf-processor";
import {
  addPageNumbers,
  addTextOverlays,
  addWatermark,
  cropPdf,
  nupPdf,
  reorderPdfPages,
} from "../pdf/pdf-editor-processor";
import {
  addBlankPages,
  deletePages,
  duplicatePages,
} from "../pdf/page-ops";
import { compressPdf } from "../pdf/compress-pdf";
import { createPdfForm, editPdfForm, fillPdfForm } from "../pdf/forms";
import { toProcessingError } from "../engine/processing-errors";
import type { ProcessingResult } from "../engine/engine-adapter";

const scope = self as unknown as DedicatedWorkerGlobalScope;

function filesFromRequest(request: WorkerRequest) {
  return request.files.map((file) => ({
    name: file.name,
    bytes: new Uint8Array(file.bytes),
    size: file.size,
  }));
}

async function run(request: WorkerRequest): Promise<ProcessingResult> {
  const files = filesFromRequest(request);
  switch (request.operation) {
    case "merge":
      return mergePdfs(files, (progress) => {
        scope.postMessage({
          type: "progress",
          id: request.id,
          progress,
        } satisfies WorkerResponse);
      });
    case "split":
      return splitPdf(
        files[0],
        request.options as Parameters<typeof splitPdf>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "rotate":
      return rotatePdf(
        files[0],
        request.options as Parameters<typeof rotatePdf>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "extract":
      return extractPages(
        files[0],
        request.options as Parameters<typeof extractPages>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "text-overlay":
      return addTextOverlays(
        files[0],
        (request.options as { overlays: Parameters<typeof addTextOverlays>[1] })
          .overlays,
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "watermark":
      return addWatermark(
        files[0],
        request.options as Parameters<typeof addWatermark>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "add-page-numbers":
      return addPageNumbers(
        files[0],
        request.options as Parameters<typeof addPageNumbers>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "reorder":
      return reorderPdfPages(
        files[0],
        request.options as Parameters<typeof reorderPdfPages>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "nup":
      return nupPdf(
        files[0],
        request.options as Parameters<typeof nupPdf>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "crop":
      return cropPdf(
        files[0],
        request.options as Parameters<typeof cropPdf>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "delete-pages":
      return deletePages(
        files[0],
        request.options as Parameters<typeof deletePages>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "duplicate-pages":
      return duplicatePages(
        files[0],
        request.options as Parameters<typeof duplicatePages>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "add-blank-pages":
      return addBlankPages(
        files[0],
        request.options as Parameters<typeof addBlankPages>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "compress-pdf":
      return compressPdf(
        files[0],
        request.options as Parameters<typeof compressPdf>[1],
        (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            progress,
          } satisfies WorkerResponse);
        },
      );
    case "fill-form":
      return fillPdfForm(
        files[0],
        (request.options as { values: Parameters<typeof fillPdfForm>[1] }).values,
      );
    case "create-form":
      return createPdfForm(
        files[0] ?? null,
        (request.options as { fields: Parameters<typeof createPdfForm>[1] }).fields,
      );
    case "edit-form":
      return editPdfForm(
        files[0],
        (request.options as { edits: Parameters<typeof editPdfForm>[1] }).edits,
      );
  }
}

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const result = await run(request);
    scope.postMessage({
      type: "result",
      id: request.id,
      result,
    } satisfies WorkerResponse);
  } catch (error) {
    const processingError = toProcessingError(error);
    scope.postMessage({
      type: "error",
      id: request.id,
      error: {
        code: processingError.code,
        message: processingError.message,
        detail: processingError.detail,
      },
    } satisfies WorkerResponse);
  }
};
