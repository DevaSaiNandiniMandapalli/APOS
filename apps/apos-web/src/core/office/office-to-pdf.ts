/**
 * Office → PDF orchestrator (browser-side).
 *
 * Detects the OOXML family from the ZIP content types, validates the file
 * signature before parsing, and routes to the matching renderer. Legacy
 * binary formats (DOC/XLS/PPT) are rejected with a clear message instead
 * of a generic failure.
 */
import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { unzipSync } from "fflate";
import {
  renderDocxToPdf,
  type DocxRenderOptions,
} from "./docx-render";
import {
  renderXlsxToPdf,
  type XlsxRenderOptions,
} from "./xlsx-render";
import { renderPptxToPdf } from "./pptx-render";
import type { OfficeProgress, OfficeResult, OfficeTarget } from "./office-types";

export type OfficeSourceKind = "docx" | "xlsx" | "pptx";

/** OLE2 compound-document signature of legacy DOC/XLS/PPT files. */
const OLE2_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0];

/**
 * Detect the Office family from the file bytes. ZIP entries are inspected
 * directly (content types and structural parts) — raw byte scans are not
 * reliable because ZIP entries are usually deflated. Returns "legacy" for
 * binary Office formats and null for anything that is not an Office
 * document at all.
 */
export function detectOfficeKind(data: Uint8Array): OfficeSourceKind | "legacy" | null {
  if (data.length < 8) return null;
  if (OLE2_SIGNATURE.every((byte, index) => data[index] === byte)) {
    return "legacy";
  }
  if (data[0] !== 0x50 || data[1] !== 0x4b) return null; // "PK"
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(data);
  } catch {
    return null;
  }
  const contentTypeBytes = entries["[Content_Types].xml"];
  const contentTypes = contentTypeBytes
    ? new TextDecoder("utf-8", { fatal: false }).decode(contentTypeBytes)
    : "";
  const hasPart = (suffix: string): boolean =>
    Object.keys(entries).some((path) => path.endsWith(suffix));
  if (contentTypes.includes("wordprocessingml") || hasPart("word/document.xml")) {
    return "docx";
  }
  if (contentTypes.includes("spreadsheetml") || hasPart("xl/workbook.xml")) {
    return "xlsx";
  }
  if (contentTypes.includes("presentationml") || hasPart("ppt/presentation.xml")) {
    return "pptx";
  }
  return null;
}

const KIND_FOR_TARGET: Record<OfficeTarget, OfficeSourceKind> = {
  "word-to-pdf": "docx",
  "excel-to-pdf": "xlsx",
  "powerpoint-to-pdf": "pptx",
};

const TARGET_LABELS: Record<OfficeTarget, string> = {
  "word-to-pdf": "Word",
  "excel-to-pdf": "Excel",
  "powerpoint-to-pdf": "PowerPoint",
};

export interface RenderOfficeToPdfOptions {
  includeImages?: boolean;
  includeTables?: boolean;
  repeatHeaderRow?: boolean;
}

export async function renderOfficeToPdf(
  file: File,
  target: OfficeTarget,
  options: RenderOfficeToPdfOptions,
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: OfficeProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<OfficeResult> {
  if (file.size > CONVERSION_LIMITS.officeMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The limit is 50 MB.`,
    );
  }
  const head = new Uint8Array(await file.arrayBuffer());
  const kind = detectOfficeKind(head);
  if (kind === "legacy") {
    throw new ConversionError(
      "unsupported-format",
      `This is a legacy binary Office file. Save it as ${
        target === "word-to-pdf" ? ".docx" : target === "excel-to-pdf" ? ".xlsx" : ".pptx"
      } first, or export the PDF directly from Office.`,
    );
  }
  if (kind !== KIND_FOR_TARGET[target]) {
    throw new ConversionError(
      "unsupported-format",
      `This file is not a ${TARGET_LABELS[target]} document${
        kind ? ` (it looks like ${kind.toUpperCase()})` : ""
      }.`,
    );
  }

  const started = performance.now();
  const progressBridge = (progress: {
    phase: "preparing" | "processing" | "finalizing";
    percent: number;
    message: string;
  }): void => {
    onProgress?.(progress);
  };

  let result: OfficeResult;
  if (target === "word-to-pdf") {
    const docxOptions: DocxRenderOptions = {
      includeImages: options.includeImages ?? true,
      includeTables: options.includeTables ?? true,
    };
    const rendered = await renderDocxToPdf(file, docxOptions, {
      onProgress: progressBridge,
      signal,
    });
    result = {
      target,
      mode: "browser",
      output: {
        name: rendered.name,
        mimeType: "application/pdf",
        size: rendered.bytes.byteLength,
        blob: new Blob([rendered.bytes as unknown as BlobPart], {
          type: "application/pdf",
        }),
        objectUrl: URL.createObjectURL(
          new Blob([rendered.bytes as unknown as BlobPart], {
            type: "application/pdf",
          }),
        ),
      },
      warnings: rendered.warnings.map((message) => ({
        code: "office-render-warning",
        message,
      })),
      summary: rendered.summary,
      durationMs: Math.round(performance.now() - started),
    };
  } else if (target === "excel-to-pdf") {
    const xlsxOptions: XlsxRenderOptions = {
      repeatHeaderRow: options.repeatHeaderRow ?? true,
    };
    const rendered = await renderXlsxToPdf(file, xlsxOptions, {
      onProgress: progressBridge,
      signal,
    });
    result = {
      target,
      mode: "browser",
      output: {
        name: rendered.name,
        mimeType: "application/pdf",
        size: rendered.bytes.byteLength,
        blob: new Blob([rendered.bytes as unknown as BlobPart], {
          type: "application/pdf",
        }),
        objectUrl: URL.createObjectURL(
          new Blob([rendered.bytes as unknown as BlobPart], {
            type: "application/pdf",
          }),
        ),
      },
      warnings: rendered.warnings.map((message) => ({
        code: "office-render-warning",
        message,
      })),
      summary: rendered.summary,
      durationMs: Math.round(performance.now() - started),
    };
  } else {
    const rendered = await renderPptxToPdf(file, {
      onProgress: progressBridge,
      signal,
    });
    result = {
      target,
      mode: "browser",
      output: {
        name: rendered.name,
        mimeType: "application/pdf",
        size: rendered.bytes.byteLength,
        blob: new Blob([rendered.bytes as unknown as BlobPart], {
          type: "application/pdf",
        }),
        objectUrl: URL.createObjectURL(
          new Blob([rendered.bytes as unknown as BlobPart], {
            type: "application/pdf",
          }),
        ),
      },
      warnings: rendered.warnings.map((message) => ({
        code: "office-render-warning",
        message,
      })),
      summary: rendered.summary,
      durationMs: Math.round(performance.now() - started),
    };
  }
  return result;
}
