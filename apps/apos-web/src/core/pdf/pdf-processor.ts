import { PDFDocument, degrees } from "pdf-lib";
import { zipSync } from "fflate";
import { loadPdfDocument, savePdfDocument } from "./pdf-loader";
import { ProcessingError, toProcessingError } from "../engine/processing-errors";
import {
  PROCESSING_LIMITS,
  formatBytes,
} from "../engine/processing-limits";
import type {
  ProcessedArchive,
  ProcessedFile,
  ProcessingResult,
  ProgressListener,
} from "../engine/engine-adapter";
import { progressPercent } from "../engine/processing-progress";
import { safeOutputName, uniqueName } from "../files/file-naming";
import {
  everyNPages,
  formatRanges,
  parseBoundaries,
  parseRangeList,
} from "./page-ranges";

export interface PdfBytesInput {
  name: string;
  bytes: Uint8Array;
  size?: number;
}

export type SplitOptions =
  | { mode: "every-page" }
  | { mode: "ranges"; ranges: string }
  | { mode: "every-n"; pagesPerFile: number }
  | { mode: "boundaries"; boundaries: string };

export interface RotateOptions {
  /** 0-based page index → additional rotation (0/90/180/270). */
  rotations: Record<number, number>;
}

export interface ExtractOptions {
  /** 0-based page indices in output order. */
  pages: number[];
}

function checkedRotation(value: number): number {
  const normalized = ((value % 360) + 360) % 360;
  if (![0, 90, 180, 270].includes(normalized)) {
    throw new ProcessingError(
      "invalid-pdf",
      "Rotation must be a multiple of 90°.",
      `Received ${value}`,
    );
  }
  return normalized;
}

function assertPageCount(pageCount: number, label = "document"): void {
  if (pageCount === 0) {
    throw new ProcessingError("no-pages", `The ${label} has no pages.`);
  }
  if (pageCount > PROCESSING_LIMITS.maxPagesPerFile) {
    throw new ProcessingError(
      "page-limit",
      `The ${label} has ${pageCount} pages. The limit is ${PROCESSING_LIMITS.maxPagesPerFile}.`,
    );
  }
}

function copyFiles(files: ProcessedFile[]): ProcessedFile[] {
  return files.map((file) => ({ ...file }));
}

function makeArchive(files: ProcessedFile[], name: string): ProcessedArchive {
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) entries[file.name] = file.bytes;
  return {
    name,
    bytes: zipSync(entries, { level: 6 }),
    mimeType: "application/zip",
  };
}

export async function mergePdfs(
  inputs: PdfBytesInput[],
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  if (inputs.length < 2) {
    throw new ProcessingError("no-pages", "Select at least two PDFs to merge.");
  }
  if (inputs.length > PROCESSING_LIMITS.maxMergeFiles) {
    throw new ProcessingError(
      "too-many-files",
      `Merge accepts at most ${PROCESSING_LIMITS.maxMergeFiles} files.`,
    );
  }
  const totalBytes = inputs.reduce(
    (sum, input) => sum + (input.size ?? input.bytes.byteLength),
    0,
  );
  if (totalBytes > PROCESSING_LIMITS.maxTotalBytes) {
    throw new ProcessingError(
      "total-too-large",
      `The selected files total ${formatBytes(totalBytes)}. The limit is ${formatBytes(PROCESSING_LIMITS.maxTotalBytes)}.`,
    );
  }

  const output = await PDFDocument.create();
  let copiedPages = 0;

  try {
    for (let index = 0; index < inputs.length; index += 1) {
      const input = inputs[index];
      onProgress?.({
        phase: "loading",
        percent: progressPercent(index, inputs.length),
        current: index,
        total: inputs.length,
        message: `Reading ${input.name}…`,
      });
      // `bytes` may be a view into a larger ArrayBuffer. pdf-lib accepts it.
      const source = await loadPdfDocument(input.bytes);
      assertPageCount(source.getPageCount(), input.name);
      const pages = await output.copyPages(source, source.getPageIndices());
      for (const page of pages) output.addPage(page);
      copiedPages += pages.length;
      if (copiedPages > PROCESSING_LIMITS.maxTotalPages) {
        throw new ProcessingError(
          "page-limit",
          `The merged document would exceed ${PROCESSING_LIMITS.maxTotalPages} pages.`,
        );
      }
      onProgress?.({
        phase: "processing",
        percent: progressPercent(index + 1, inputs.length),
        current: index + 1,
        total: inputs.length,
        message: `Added ${input.name}`,
      });
    }

    onProgress?.({
      phase: "building",
      percent: 92,
      current: inputs.length,
      total: inputs.length,
      message: "Writing merged PDF…",
    });
    const bytes = await savePdfDocument(output);
    const name = safeOutputName(inputs[0].name, "-merged");
    return { files: [{ name, bytes, mimeType: "application/pdf" }] };
  } catch (error) {
    throw toProcessingError(error, "invalid-pdf");
  }
}

export async function splitPdf(
  input: PdfBytesInput,
  options: SplitOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const source = await loadPdfDocument(input.bytes);
  const pageCount = source.getPageCount();
  assertPageCount(pageCount, input.name);

  let ranges: number[][];
  switch (options.mode) {
    case "every-page":
      ranges = everyNPages(pageCount, 1);
      break;
    case "ranges":
      ranges = parseRangeList(options.ranges, pageCount);
      break;
    case "every-n":
      ranges = everyNPages(pageCount, options.pagesPerFile);
      break;
    case "boundaries":
      ranges = parseBoundaries(options.boundaries, pageCount);
      break;
  }

  if (ranges.length === 0) {
    throw new ProcessingError("no-output", "No split outputs were generated.");
  }

  const used = new Set<string>();
  const files: ProcessedFile[] = [];
  const base = input.name.replace(/\.pdf$/i, "");

  for (let index = 0; index < ranges.length; index += 1) {
    const range = ranges[index];
    const output = await PDFDocument.create();
    const zeroBased = range.map((page) => page - 1);
    const pages = await output.copyPages(source, zeroBased);
    for (const page of pages) output.addPage(page);
    const bytes = await savePdfDocument(output);
    const suffix =
      options.mode === "every-page"
        ? `-page-${String(range[0]).padStart(2, "0")}`
        : `-part-${String(index + 1).padStart(2, "0")}`;
    const name = uniqueName(`${base}${suffix}.pdf`, used);
    files.push({ name, bytes, mimeType: "application/pdf" });
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, ranges.length),
      current: index + 1,
      total: ranges.length,
      message: `Created ${name} (${formatRanges([range])[0]})`,
    });
  }

  onProgress?.({
    phase: "finishing",
    percent: 96,
    current: ranges.length,
    total: ranges.length,
    message: "Building ZIP archive…",
  });
  const archive = makeArchive(
    copyFiles(files),
    safeOutputName(input.name, "-split", "zip"),
  );
  return { files, archive };
}

export async function rotatePdf(
  input: PdfBytesInput,
  options: RotateOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const document = await loadPdfDocument(input.bytes);
  const pages = document.getPages();
  assertPageCount(pages.length, input.name);

  const rotations = new Map<number, number>();
  for (const [key, value] of Object.entries(options.rotations)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
      throw new ProcessingError(
        "invalid-page-range",
        `Rotation references invalid page ${index + 1}.`,
      );
    }
    const normalized = checkedRotation(value);
    if (normalized !== 0) rotations.set(index, normalized);
  }

  if (rotations.size === 0) {
    throw new ProcessingError(
      "no-pages",
      "Rotate at least one page before generating the PDF.",
    );
  }

  pages.forEach((page, index) => {
    const delta = rotations.get(index);
    if (!delta) return;
    const next = (page.getRotation().angle + delta + 360) % 360;
    page.setRotation(degrees(next));
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, pages.length),
      current: index + 1,
      total: pages.length,
      message: `Rotated page ${index + 1}`,
    });
  });

  onProgress?.({
    phase: "building",
    percent: 94,
    current: pages.length,
    total: pages.length,
    message: "Writing rotated PDF…",
  });
  const bytes = await savePdfDocument(document);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-rotated"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export async function extractPages(
  input: PdfBytesInput,
  options: ExtractOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const source = await loadPdfDocument(input.bytes);
  const pageCount = source.getPageCount();
  assertPageCount(pageCount, input.name);
  if (options.pages.length === 0) {
    throw new ProcessingError(
      "no-pages",
      "Select at least one page to extract.",
    );
  }
  if (options.pages.length > PROCESSING_LIMITS.maxExtractPages) {
    throw new ProcessingError(
      "page-limit",
      `Extract accepts at most ${PROCESSING_LIMITS.maxExtractPages} pages.`,
    );
  }
  if (new Set(options.pages).size !== options.pages.length) {
    throw new ProcessingError(
      "invalid-page-range",
      "Each page can be extracted only once. Remove duplicate selections.",
    );
  }
  for (const page of options.pages) {
    if (!Number.isInteger(page) || page < 0 || page >= pageCount) {
      throw new ProcessingError(
        "invalid-page-range",
        `Page ${page + 1} is outside this PDF.`,
      );
    }
  }

  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, options.pages);
  pages.forEach((page, index) => {
    output.addPage(page);
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, pages.length),
      current: index + 1,
      total: pages.length,
      message: `Extracted page ${options.pages[index] + 1}`,
    });
  });
  onProgress?.({
    phase: "building",
    percent: 94,
    current: pages.length,
    total: pages.length,
    message: "Writing extracted PDF…",
  });
  const bytes = await savePdfDocument(output);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-extracted"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}
