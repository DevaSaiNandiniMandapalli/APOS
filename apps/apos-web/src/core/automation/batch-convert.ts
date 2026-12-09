import { zip } from "fflate";
import { PDFDocument } from "pdf-lib";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { createPdfFromImages } from "@/core/conversion/images-to-pdf";
import { renderMarkdownToPdf } from "@/core/conversion/markdown-to-pdf";
import { renderTextToPdf } from "@/core/conversion/text-to-pdf";
import { sanitizeBaseName, uniqueName } from "@/core/files/file-naming";
import { detectImageFormat } from "@/core/image/image-engine";
import { renderOfficeOnLocalService } from "@/core/office/office-client";

export type BatchKind =
  | "image"
  | "markdown"
  | "text"
  | "docx"
  | "xlsx"
  | "pptx"
  | "pdf"
  | "unsupported";

export interface BatchItem {
  id: string;
  file: File;
  name: string;
  size: number;
  kind: BatchKind;
  mode: "browser" | "local-service" | "skipped";
  reason?: string;
}

export interface BatchOutput {
  name: string;
  bytes: Uint8Array;
  mimeType: "application/pdf";
  pages: number;
  mode: "browser" | "local-service";
  warnings: string[];
  sourceName: string;
  sourceId: string;
}

export interface BatchRunResult {
  outputs: BatchOutput[];
  failures: Array<{ id: string; name: string; message: string }>;
  skipped: Array<{ id: string; name: string; reason: string }>;
  archive?: { name: string; bytes: Uint8Array; size: number };
}

export const BATCH_LIMITS = {
  maxFiles: 20,
  maxTotalBytes: 200 * 1024 * 1024,
} as const;

function hasZipSignature(head: Uint8Array): boolean {
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}

function hasPdfSignature(head: Uint8Array): boolean {
  return String.fromCharCode(...head.slice(0, 5)) === "%PDF-";
}

export async function classifyBatchFile(file: File): Promise<BatchItem> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const base = {
    id: crypto.randomUUID(),
    file,
    name: file.name,
    size: file.size,
  };
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(extension)) {
    try {
      await detectImageFormat(file);
      return { ...base, kind: "image", mode: "browser" };
    } catch (cause) {
      return {
        ...base,
        kind: "unsupported",
        mode: "skipped",
        reason: cause instanceof Error ? cause.message : "Invalid image.",
      };
    }
  }
  if (extension === "pdf") {
    if (!hasPdfSignature(head)) {
      return { ...base, kind: "unsupported", mode: "skipped", reason: "Missing PDF signature." };
    }
    return { ...base, kind: "pdf", mode: "skipped", reason: "Already a PDF; no conversion needed." };
  }
  if (["docx", "xlsx", "pptx"].includes(extension)) {
    if (!hasZipSignature(head)) {
      return { ...base, kind: "unsupported", mode: "skipped", reason: `Invalid ${extension.toUpperCase()} container.` };
    }
    return { ...base, kind: extension as "docx" | "xlsx" | "pptx", mode: "local-service" };
  }
  if (extension === "md" || extension === "markdown") {
    return { ...base, kind: "markdown", mode: "browser" };
  }
  if (extension === "txt") {
    return { ...base, kind: "text", mode: "browser" };
  }
  return {
    ...base,
    kind: "unsupported",
    mode: "skipped",
    reason: "Supported formats: PDF, PNG, JPEG, WebP, GIF, BMP, DOCX, XLSX, PPTX, MD, TXT.",
  };
}

async function validatePdfBytes(bytes: Uint8Array): Promise<number> {
  const document = await PDFDocument.load(bytes);
  const pages = document.getPageCount();
  if (pages === 0) throw new ConversionError("output-invalid", "The converted PDF has no pages.");
  return pages;
}

async function convertItem(
  item: BatchItem,
  signal?: AbortSignal,
): Promise<BatchOutput> {
  if (signal?.aborted) throw new ConversionError("cancelled", "Batch conversion was cancelled.");
  const base = sanitizeBaseName(item.name.replace(/\.[^.]+$/, ""));
  if (item.kind === "image") {
    const result = await createPdfFromImages(
      [{ file: item.file, name: item.name, rotation: 0 }],
      {
        pageSize: "a4",
        orientation: "portrait",
        fit: "contain",
        margin: 24,
        encoding: "jpeg",
        quality: 0.9,
        baseName: base,
      },
      { signal },
    );
    return {
      name: `${base}-image.pdf`,
      bytes: result.bytes,
      mimeType: "application/pdf",
      pages: await validatePdfBytes(result.bytes),
      mode: "browser",
      warnings: result.warnings,
      sourceName: item.name,
      sourceId: item.id,
    };
  }
  if (item.kind === "text") {
    const result = await renderTextToPdf(await item.file.text(), base);
    return {
      name: result.name,
      bytes: result.bytes,
      mimeType: "application/pdf",
      pages: result.pageCount,
      mode: "browser",
      warnings: [],
      sourceName: item.name,
      sourceId: item.id,
    };
  }
  if (item.kind === "markdown") {
    const result = await renderMarkdownToPdf(
      await item.file.text(),
      {
        pageSize: "A4",
        orientation: "portrait",
        margin: 36,
        header: "",
        footer: "Generated locally by APOS",
        pageNumbers: true,
      },
      { baseName: base, signal },
    );
    return {
      name: result.name,
      bytes: result.bytes,
      mimeType: "application/pdf",
      pages: result.pageCount,
      mode: "browser",
      warnings: result.warnings,
      sourceName: item.name,
      sourceId: item.id,
    };
  }
  if (item.kind === "docx" || item.kind === "xlsx" || item.kind === "pptx") {
    const target =
      item.kind === "docx"
        ? "word-to-pdf"
        : item.kind === "xlsx"
          ? "excel-to-pdf"
          : "powerpoint-to-pdf";
    const result = await renderOfficeOnLocalService(target, item.file, {}, { signal });
    const bytes = new Uint8Array(await result.output.blob.arrayBuffer());
    return {
      name: result.output.name,
      bytes,
      mimeType: "application/pdf",
      pages: await validatePdfBytes(bytes),
      mode: "local-service",
      warnings: result.warnings.map((warning) => warning.message),
      sourceName: item.name,
      sourceId: item.id,
    };
  }
  throw new ConversionError("skipped-file", item.reason ?? "This file cannot be converted.");
}

export async function archiveOutputs(outputs: BatchOutput[]): Promise<{ name: string; bytes: Uint8Array; size: number }> {
  const entries: Record<string, Uint8Array> = {};
  for (const output of outputs) entries[output.name] = output.bytes;
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => {
      if (error) {
        reject(new ConversionError("archive-failed", "The batch ZIP could not be created.", error.message));
        return;
      }
      resolve({ name: "apos-batch-converted.zip", bytes: data, size: data.byteLength });
    });
  });
}

export async function runBatchConversion(
  items: BatchItem[],
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: {
      index: number;
      total: number;
      percent: number;
      name: string;
      phase: "preparing" | "processing" | "finalizing";
    }) => void;
    signal?: AbortSignal;
  } = {},
): Promise<BatchRunResult> {
  if (items.length === 0) {
    throw new ConversionError("no-files", "Add files to the batch queue.");
  }
  if (items.length > BATCH_LIMITS.maxFiles) {
    throw new ConversionError(
      "too-many-files",
      `Batch Convert accepts at most ${BATCH_LIMITS.maxFiles} files.`,
    );
  }
  const totalBytes = items.reduce((sum, item) => sum + item.size, 0);
  if (totalBytes > BATCH_LIMITS.maxTotalBytes) {
    throw new ConversionError(
      "total-too-large",
      "The batch exceeds the 200 MB total limit.",
    );
  }
  const outputs: BatchOutput[] = [];
  const failures: BatchRunResult["failures"] = [];
  const skipped: BatchRunResult["skipped"] = [];
  const usedNames = new Set<string>();
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Batch conversion was cancelled.");
    }
    if (item.mode === "skipped" || item.kind === "pdf") {
      skipped.push({ id: item.id, name: item.name, reason: item.reason ?? "Skipped." });
      continue;
    }
    onProgress?.({
      index,
      total: items.length,
      percent: Math.round((index / items.length) * 90) + 5,
      name: item.name,
      phase: "processing",
    });
    try {
      const output = await convertItem(item, signal);
      output.name = uniqueName(output.name, usedNames);
      outputs.push(output);
    } catch (cause) {
      if (signal?.aborted) throw new ConversionError("cancelled", "Batch conversion was cancelled.");
      failures.push({
        id: item.id,
        name: item.name,
        message: cause instanceof Error ? cause.message : String(cause),
      });
    }
  }
  let archive: BatchRunResult["archive"];
  if (outputs.length > 1) {
    onProgress?.({
      index: items.length,
      total: items.length,
      percent: 96,
      name: "ZIP",
      phase: "finalizing",
    });
    archive = await archiveOutputs(outputs);
  }
  return { outputs, failures, skipped, archive };
}
