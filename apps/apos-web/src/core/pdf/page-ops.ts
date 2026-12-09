import { PDFDocument } from "pdf-lib";
import { loadPdfDocument, savePdfDocument } from "./pdf-loader";
import { ProcessingError } from "../engine/processing-errors";
import {
  PROCESSING_LIMITS,
  formatBytes,
} from "../engine/processing-limits";
import { progressPercent } from "../engine/processing-progress";
import { safeOutputName } from "../files/file-naming";
import type {
  ProcessingResult,
  ProgressListener,
} from "../engine/engine-adapter";
import type { PdfBytesInput } from "./pdf-processor";

export interface DeletePagesOptions {
  /** 0-based page indices to remove. */
  pages: number[];
}

export type DuplicatePlacement =
  | { mode: "after-each" }
  | { mode: "at-end" }
  | { mode: "before"; pageIndex: number }
  | { mode: "after"; pageIndex: number };

export interface DuplicatePagesOptions {
  /** 0-based page indices to duplicate. */
  pages: number[];
  /** Extra copies per selected page, 1-20. */
  copies: number;
  placement: DuplicatePlacement;
}

export type BlankPageSize = "A4" | "A3" | "LETTER" | "LEGAL";
export type BlankPageOrientation = "portrait" | "landscape";
export type BlankPagePosition =
  | { mode: "start" }
  | { mode: "end" }
  | { mode: "before"; pageIndex: number }
  | { mode: "after"; pageIndex: number };

export interface AddBlankPagesOptions {
  count: number;
  position: BlankPagePosition;
  size: BlankPageSize;
  orientation: BlankPageOrientation;
}

export const BLANK_PAGE_SIZES: Record<
  BlankPageSize,
  readonly [number, number]
> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  LETTER: [612, 792],
  LEGAL: [612, 1008],
};

export const DUPLICATE_PLACEMENT_LABELS: Record<
  DuplicatePlacement["mode"],
  string
> = {
  "after-each": "After each selected page",
  "at-end": "At the end",
  before: "Before a chosen page",
  after: "After a chosen page",
};

function copyDocumentMetadata(source: PDFDocument, output: PDFDocument): void {
  const title = source.getTitle();
  const author = source.getAuthor();
  const subject = source.getSubject();
  const keywords = source.getKeywords();
  const creator = source.getCreator();
  const producer = source.getProducer();
  const created = source.getCreationDate();
  const modified = source.getModificationDate();
  if (title) output.setTitle(title);
  if (author) output.setAuthor(author);
  if (subject) output.setSubject(subject);
  if (keywords) {
    output.setKeywords(
      keywords
        .split(",")
        .map((keyword) => keyword.trim())
        .filter(Boolean),
    );
  }
  if (creator) output.setCreator(creator);
  if (producer) output.setProducer(producer);
  if (created) output.setCreationDate(created);
  if (modified) output.setModificationDate(modified);
}

function assertSourcePageCount(pageCount: number, name: string): void {
  if (pageCount === 0) {
    throw new ProcessingError("no-pages", "This PDF has no pages.");
  }
  if (pageCount > PROCESSING_LIMITS.maxPagesPerFile) {
    throw new ProcessingError(
      "page-limit",
      `This PDF has ${pageCount} pages. The limit is ${PROCESSING_LIMITS.maxPagesPerFile}.`,
      name,
    );
  }
}

function assertOutputPageCount(pageCount: number): void {
  if (pageCount === 0) {
    throw new ProcessingError(
      "no-pages",
      "The result would have no pages. Keep at least one page.",
    );
  }
  if (pageCount > PROCESSING_LIMITS.maxPageOpsOutput) {
    throw new ProcessingError(
      "page-limit",
      `This operation would produce ${pageCount} pages. The limit is ${PROCESSING_LIMITS.maxPageOpsOutput}.`,
    );
  }
}

function assertPageIndex(index: number, pageCount: number): number {
  if (!Number.isInteger(index) || index < 0 || index >= pageCount) {
    throw new ProcessingError(
      "invalid-page-range",
      `Page ${index + 1} is outside this PDF.`,
    );
  }
  return index;
}

export function validatePageSelection(
  pages: number[],
  pageCount: number,
  label = "selected",
): number[] {
  if (pages.length === 0) {
    throw new ProcessingError("no-pages", `Select at least one page to ${label}.`);
  }
  if (new Set(pages).size !== pages.length) {
    throw new ProcessingError(
      "invalid-page-range",
      "Each page can be selected only once.",
    );
  }
  for (const page of pages) {
    assertPageIndex(page, pageCount);
  }
  return [...pages].sort((left, right) => left - right);
}

export function validateDuplicateCount(copies: number): number {
  if (
    !Number.isInteger(copies) ||
    copies < 1 ||
    copies > PROCESSING_LIMITS.maxDuplicateCopies
  ) {
    throw new ProcessingError(
      "invalid-options",
      `Choose between 1 and ${PROCESSING_LIMITS.maxDuplicateCopies} copies per selected page.`,
    );
  }
  return copies;
}

export function validateBlankPageCount(count: number): number {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > PROCESSING_LIMITS.maxBlankPages
  ) {
    throw new ProcessingError(
      "invalid-options",
      `Choose between 1 and ${PROCESSING_LIMITS.maxBlankPages} blank pages.`,
    );
  }
  return count;
}

export function validateBlankPageSize(
  size: BlankPageSize,
  orientation: BlankPageOrientation,
): [number, number] {
  if (!(size in BLANK_PAGE_SIZES)) {
    throw new ProcessingError("invalid-options", "Choose a supported page size.");
  }
  if (orientation !== "portrait" && orientation !== "landscape") {
    throw new ProcessingError("invalid-options", "Choose portrait or landscape.");
  }
  const [width, height] = BLANK_PAGE_SIZES[size];
  return orientation === "landscape" ? [height, width] : [width, height];
}

function insertionIndex(
  position: BlankPagePosition,
  pageCount: number,
): number {
  if (position.mode === "start") return 0;
  if (position.mode === "end") return pageCount;
  const index = assertPageIndex(position.pageIndex, pageCount);
  return position.mode === "before" ? index : index + 1;
}

export function buildDuplicateOrder(
  pageCount: number,
  options: DuplicatePagesOptions,
): number[] {
  assertSourcePageCount(pageCount, "document");
  const selected = validatePageSelection(
    options.pages,
    pageCount,
    "duplicate",
  );
  const copies = validateDuplicateCount(options.copies);
  const selectedSet = new Set(selected);

  const order: number[] = [];

  if (options.placement.mode === "after-each") {
    for (let page = 0; page < pageCount; page += 1) {
      order.push(page);
      if (selectedSet.has(page)) {
        for (let copy = 0; copy < copies; copy += 1) order.push(page);
      }
    }
  } else if (options.placement.mode === "at-end") {
    for (let page = 0; page < pageCount; page += 1) order.push(page);
    for (let copy = 0; copy < copies; copy += 1) {
      for (const page of selected) order.push(page);
    }
  } else {
    const target = assertPageIndex(options.placement.pageIndex, pageCount);
    for (let page = 0; page < pageCount; page += 1) {
      if (options.placement.mode === "before" && page === target) {
        for (let copy = 0; copy < copies; copy += 1) {
          for (const selectedPage of selected) order.push(selectedPage);
        }
      }
      order.push(page);
      if (options.placement.mode === "after" && page === target) {
        for (let copy = 0; copy < copies; copy += 1) {
          for (const selectedPage of selected) order.push(selectedPage);
        }
      }
    }
  }

  assertOutputPageCount(order.length);
  return order;
}

async function assertOutputPdf(
  bytes: Uint8Array,
  expectedPages: number,
): Promise<void> {
  let output;
  try {
    output = await loadPdfDocument(bytes);
  } catch (cause) {
    throw new ProcessingError(
      "invalid-pdf",
      "The generated PDF could not be reopened.",
      cause instanceof Error ? cause.message : String(cause),
    );
  }
  if (output.getPageCount() !== expectedPages) {
    throw new ProcessingError(
      "no-output",
      "The generated PDF did not contain the expected number of pages.",
    );
  }
}

export async function deletePages(
  input: PdfBytesInput,
  options: DeletePagesOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const source = await loadPdfDocument(input.bytes);
  const pageCount = source.getPageCount();
  assertSourcePageCount(pageCount, input.name);
  const selected = validatePageSelection(options.pages, pageCount, "delete");
  if (selected.length >= pageCount) {
    throw new ProcessingError(
      "no-pages",
      "Keep at least one page. Deleting every page is not allowed.",
    );
  }
  const remaining = Array.from({ length: pageCount }, (_, index) => index).filter(
    (index) => !selected.includes(index),
  );
  assertOutputPageCount(remaining.length);

  const output = await PDFDocument.create();
  copyDocumentMetadata(source, output);
  const copied = await output.copyPages(source, remaining);
  copied.forEach((page, index) => {
    output.addPage(page);
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, copied.length),
      current: index + 1,
      total: copied.length,
      message: `Keeping page ${remaining[index] + 1}.`,
    });
  });
  onProgress?.({
    phase: "building",
    percent: 94,
    current: copied.length,
    total: copied.length,
    message: "Writing the page-reduced PDF.",
  });
  const bytes = await savePdfDocument(output);
  await assertOutputPdf(bytes, remaining.length);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-pages-deleted"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export async function duplicatePages(
  input: PdfBytesInput,
  options: DuplicatePagesOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const source = await loadPdfDocument(input.bytes);
  const pageCount = source.getPageCount();
  const order = buildDuplicateOrder(pageCount, options);
  onProgress?.({
    phase: "processing",
    percent: 2,
    current: 0,
    total: order.length,
    message: "Preparing duplicated pages.",
  });
  const output = await PDFDocument.create();
  copyDocumentMetadata(source, output);
  const copied = await output.copyPages(source, order);
  copied.forEach((page, index) => {
    output.addPage(page);
    onProgress?.({
      phase: "processing",
      percent: progressPercent(index + 1, copied.length),
      current: index + 1,
      total: copied.length,
      message: `Building output page ${index + 1}.`,
    });
  });
  onProgress?.({
    phase: "building",
    percent: 94,
    current: copied.length,
    total: copied.length,
    message: "Writing the duplicated PDF.",
  });
  const bytes = await savePdfDocument(output);
  await assertOutputPdf(bytes, order.length);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-pages-duplicated"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export async function addBlankPages(
  input: PdfBytesInput,
  options: AddBlankPagesOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const source = await loadPdfDocument(input.bytes);
  const pageCount = source.getPageCount();
  assertSourcePageCount(pageCount, input.name);
  const count = validateBlankPageCount(options.count);
  const [width, height] = validateBlankPageSize(
    options.size,
    options.orientation,
  );
  const index = insertionIndex(options.position, pageCount);
  const outputCount = pageCount + count;
  assertOutputPageCount(outputCount);

  const output = await PDFDocument.create();
  copyDocumentMetadata(source, output);
  const copied = await output.copyPages(
    source,
    Array.from({ length: pageCount }, (_, pageIndex) => pageIndex),
  );
  copied.forEach((page) => output.addPage(page));

  for (let blank = 0; blank < count; blank += 1) {
    output.insertPage(index + blank, [width, height]);
    onProgress?.({
      phase: "processing",
      percent: progressPercent(blank + 1, count),
      current: blank + 1,
      total: count,
      message: `Adding blank page ${blank + 1}.`,
    });
  }

  onProgress?.({
    phase: "building",
    percent: 94,
    current: count,
    total: count,
    message: "Writing the PDF with blank pages.",
  });
  const bytes = await savePdfDocument(output);
  await assertOutputPdf(bytes, outputCount);
  return {
    files: [
      {
        name: safeOutputName(input.name, "-blank-pages"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
  };
}

export function pageOpsSummary(
  pageCount: number,
  outputCount: number,
): string {
  const delta = outputCount - pageCount;
  return `${pageCount} -> ${outputCount} pages (${delta >= 0 ? "+" : ""}${delta})`;
}

export { formatBytes };
