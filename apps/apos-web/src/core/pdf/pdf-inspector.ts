import { loadPdfDocument } from "./pdf-loader";
import { pdfVersionFromBytes } from "../files/file-types";
import {
  PROCESSING_LIMITS,
  formatBytes,
  formatPageSize,
} from "../engine/processing-limits";
import { ProcessingError } from "../engine/processing-errors";

export type MetadataState = "value" | "empty" | "unavailable";

export interface MetadataField {
  key: string;
  label: string;
  state: MetadataState;
  value: string | null;
}

export interface PdfPageDimension {
  index: number;
  width: number;
  height: number;
  rotation: number;
}

export interface PdfInspection {
  name: string;
  size: number;
  formattedSize: string;
  pageCount: number;
  pdfVersion: string;
  dimensions: string[];
  pages: PdfPageDimension[];
  metadata: MetadataField[];
}

function metadataField(
  key: string,
  label: string,
  value: string | undefined | null,
): MetadataField {
  if (value === undefined || value === null) {
    return { key, label, state: "unavailable", value: null };
  }
  if (value.trim() === "") {
    return { key, label, state: "empty", value: null };
  }
  return { key, label, state: "value", value };
}

function dateField(
  key: string,
  label: string,
  read: () => Date | undefined,
): MetadataField {
  try {
    const date = read();
    if (!date) return metadataField(key, label, undefined);
    if (Number.isNaN(date.getTime())) return metadataField(key, label, "");
    return {
      key,
      label,
      state: "value",
      value: date.toISOString(),
    };
  } catch {
    return { key, label, state: "unavailable", value: null };
  }
}

export async function inspectPdfBytes(
  bytes: Uint8Array,
  name: string,
  size = bytes.byteLength,
): Promise<PdfInspection> {
  const document = await loadPdfDocument(bytes);
  const pageCount = document.getPageCount();
  if (pageCount === 0) {
    throw new ProcessingError("no-pages", "This PDF has no pages.");
  }
  if (pageCount > PROCESSING_LIMITS.maxPagesPerFile) {
    throw new ProcessingError(
      "page-limit",
      `This PDF has ${pageCount} pages. The limit is ${PROCESSING_LIMITS.maxPagesPerFile} pages per file.`,
    );
  }

  const pages = document.getPages().map((page, index) => {
    const { width, height } = page.getSize();
    return {
      index,
      width,
      height,
      rotation: page.getRotation().angle,
    };
  });
  const sizeSet = new Set(
    pages.map((page) => formatPageSize(page.width, page.height)),
  );

  const metadata: MetadataField[] = [
    metadataField("title", "Title", document.getTitle()),
    metadataField("author", "Author", document.getAuthor()),
    metadataField("subject", "Subject", document.getSubject()),
    metadataField("creator", "Creator", document.getCreator()),
    metadataField("producer", "Producer", document.getProducer()),
    dateField("creationDate", "Creation date", () =>
      document.getCreationDate(),
    ),
    dateField("modificationDate", "Modification date", () =>
      document.getModificationDate(),
    ),
  ];

  return {
    name,
    size,
    formattedSize: formatBytes(size),
    pageCount,
    pdfVersion: pdfVersionFromBytes(bytes),
    dimensions: [...sizeSet],
    pages,
    metadata,
  };
}
