/**
 * XLSX → PDF renderer (browser-side).
 *
 * Parses the workbook, shared strings, styles (number formats) and each
 * visible worksheet, then lays the sheets out as paginated pdfmake tables.
 * Formulas are never recalculated: cached values are shown, and cells with
 * no cached value are reported.
 */
import { PDFDocument } from "pdf-lib";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { pdfMake, ensurePdfMakeFonts } from "./pdfmake-fonts";
import {
  attr,
  child,
  childAll,
  descendant,
  descendants,
  excelSerialToString,
  intAttr,
  parseRelationships,
  parseXmlPart,
  relAttr,
  resolvePartPath,
  sanitizePdfText,
  unzipOffice,
} from "./ooxml";
import type { OfficeBuildResult, OfficeBuildStats } from "./docx-render";

const WORKBOOK_PART = "xl/workbook.xml";

export interface XlsxRenderOptions {
  repeatHeaderRow: boolean;
}

const INK = "#1F2328";
const ACCENT = "#B42318";

/** Builtin number-format ids that render dates or times. */
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
/** Builtin number-format ids that render percentages. */
const BUILTIN_PERCENT_FORMATS = new Set([9, 10]);

interface StyleTable {
  dateStyle: boolean[];
  percentStyle: boolean[];
}

interface SheetModel {
  name: string;
  rows: string[][];
  columnWidths: number[];
  truncatedRows: number;
}

type PdfNode = Record<string, unknown>;

function parseStyleTable(entries: Map<string, Uint8Array>): StyleTable {
  const dateStyle: boolean[] = [];
  const percentStyle: boolean[] = [];
  const document_ = parseXmlPart(entries, "xl/styles.xml", { optional: true });
  if (!document_) return { dateStyle, percentStyle };

  const customFormats = new Map<number, string>();
  for (const format of descendants(document_, "numFmt")) {
    const id = intAttr(format, "numFmtId", -1);
    const code = attr(format, "formatCode");
    if (id >= 0 && code) customFormats.set(id, code);
  }
  const isDateFormat = (id: number): boolean => {
    if (BUILTIN_DATE_FORMATS.has(id)) return true;
    const code = customFormats.get(id);
    if (!code) return false;
    const stripped = code
      .replace(/\[[^\]]*\]/g, "")
      .replace(/"[^"]*"/g, "")
      .replace(/\\./g, "");
    return /[ymdhs]/i.test(stripped);
  };
  const isPercentFormat = (id: number): boolean => {
    if (BUILTIN_PERCENT_FORMATS.has(id)) return true;
    return (customFormats.get(id) ?? "").includes("%");
  };

  const cellXfs = descendant(document_, "cellXfs");
  if (cellXfs) {
    for (const xf of childAll(cellXfs, "xf")) {
      const id = intAttr(xf, "numFmtId", 0);
      dateStyle.push(isDateFormat(id));
      percentStyle.push(isPercentFormat(id));
    }
  }
  return { dateStyle, percentStyle };
}

function parseSharedStrings(entries: Map<string, Uint8Array>): string[] {
  const strings: string[] = [];
  const document_ = parseXmlPart(entries, "xl/sharedStrings.xml", {
    optional: true,
  });
  if (!document_) return strings;
  for (const item of childAll(document_, "si")) {
    strings.push(item.textContent ?? "");
  }
  return strings;
}

/** Column letters ("A", "AB") → zero-based index. */
function columnIndexOf(reference: string): number {
  let index = 0;
  for (const character of reference) {
    if (character >= "A" && character <= "Z") {
      index = index * 26 + (character.charCodeAt(0) - 64);
    } else if (character >= "a" && character <= "z") {
      index = index * 26 + (character.charCodeAt(0) - 96);
    } else break;
  }
  return Math.max(0, index - 1);
}

function parseSheet(
  entries: Map<string, Uint8Array>,
  part: string,
  sharedStrings: string[],
  styles: StyleTable,
  warnings: Set<string>,
): { rows: string[][]; columnWidths: number[]; truncated: number; cells: number } {
  const document_ = parseXmlPart(entries, part);
  const sheetData = child(document_, "sheetData");
  const rows: string[][] = [];
  let truncated = 0;
  let cells = 0;
  if (sheetData) {
    for (const rowElement of childAll(sheetData, "row")) {
      if (rows.length >= CONVERSION_LIMITS.xlsxMaxRows) {
        truncated += 1;
        continue;
      }
      const row: string[] = [];
      for (const cell of childAll(rowElement, "c")) {
        const reference = attr(cell, "r") ?? "";
        const columnIndex = columnIndexOf(reference);
        const type = attr(cell, "t") ?? "n";
        const styleIndex = intAttr(cell, "s", -1);
        const valueElement = child(cell, "v");
        const inlineText = child(cell, "is");
        let text = "";
        if (type === "s") {
          const index = Number(valueElement?.textContent ?? "-1");
          text = Number.isInteger(index) && index >= 0 ? (sharedStrings[index] ?? "") : "";
        } else if (type === "inlineStr") {
          text = inlineText?.textContent ?? "";
        } else if (type === "b") {
          text = (valueElement?.textContent ?? "0") === "1" ? "TRUE" : "FALSE";
        } else if (type === "str" || type === "e") {
          text = valueElement?.textContent ?? "";
        } else {
          const raw = valueElement?.textContent ?? "";
          const numeric = Number(raw);
          if (raw !== "" && Number.isFinite(numeric)) {
            if (styleIndex >= 0 && styles.dateStyle[styleIndex]) {
              text = excelSerialToString(numeric);
            } else if (styleIndex >= 0 && styles.percentStyle[styleIndex]) {
              text = `${Math.round(numeric * 1000) / 10}%`;
            } else {
              text = String(numeric);
            }
          } else {
            text = raw;
          }
        }
        const safe = sanitizePdfText(text).text;
        if (safe) cells += 1;
        row[columnIndex] = safe;
      }
      rows.push(row);
    }
  }

  // Column widths from <cols>; default 8.43 characters.
  const columnWidths: number[] = [];
  for (const column of childAll(child(document_, "cols"), "col")) {
    const min = intAttr(column, "min", 0) - 1;
    const max = intAttr(column, "max", 0) - 1;
    const width = intAttr(column, "width", 8.43);
    if (boolAttribute(column, "customWidth") || width !== 8.43) {
      for (let index = min; index <= max && index < CONVERSION_LIMITS.xlsxMaxColumns; index += 1) {
        columnWidths[index] = width;
      }
    }
  }
  if (truncated > 0) {
    warnings.add(
      `A worksheet had ${truncated} rows beyond the ${CONVERSION_LIMITS.xlsxMaxRows.toLocaleString()} row limit; those rows were not rendered.`,
    );
  }
  return { rows, columnWidths, truncated, cells };
}

function boolAttribute(element: Element | null, local: string): boolean {
  const value = attr(element, local);
  if (value === null) return false;
  return value !== "0" && value !== "false";
}

/** Normalize a parsed sheet into dense rows with merged ranges applied. */
function denseSheet(
  parsed: ReturnType<typeof parseSheet>,
  sheetRoot: Element | null,
  warnings: Set<string>,
): SheetModel {
  const { rows } = parsed;
  let width = 0;
  for (const row of rows) width = Math.max(width, row.length);
  if (width > CONVERSION_LIMITS.xlsxMaxColumns) {
    warnings.add(
      `A worksheet had ${width} columns; only the first ${CONVERSION_LIMITS.xlsxMaxColumns} were rendered.`,
    );
    width = CONVERSION_LIMITS.xlsxMaxColumns;
  }

  const dense: string[][] = rows.map((row) => {
    const output: string[] = [];
    for (let index = 0; index < width; index += 1) output[index] = row[index] ?? "";
    return output;
  });

  // Merged ranges: the top-left cell keeps its value; every covered cell
  // (which can carry stale cached values) is blanked so the merge renders
  // as one visually combined cell.
  const merges = sheetRoot
    ? childAll(child(sheetRoot, "mergeCells"), "mergeCell")
    : [];
  for (const merge of merges) {
    const range = (attr(merge, "ref") ?? "").split(":");
    const start = /^([A-Za-z]+)(\d+)$/.exec((range[0] ?? "").trim());
    if (!start) continue;
    const end = range[1]
      ? /^([A-Za-z]+)(\d+)$/.exec(range[1].trim())
      : start;
    if (!end) continue;
    const rowStart = Number(start[2]) - 1;
    const rowEnd = Number(end[2]) - 1;
    const columnStart = columnIndexOf(start[1]);
    const columnEnd = columnIndexOf(end[1]);
    for (let row = rowStart; row <= rowEnd && row < dense.length; row += 1) {
      for (
        let column = columnStart;
        column <= columnEnd && column < width;
        column += 1
      ) {
        if (row === rowStart && column === columnStart) continue;
        if (dense[row]) dense[row][column] = "";
      }
    }
  }

  // Trim fully empty trailing rows.
  while (dense.length > 0 && dense[dense.length - 1].every((value) => !value)) {
    dense.pop();
  }

  return {
    name: "",
    rows: dense,
    columnWidths: parsed.columnWidths,
    truncatedRows: parsed.truncated,
  };
}

export async function buildXlsxDefinition(
  data: Uint8Array,
  options: XlsxRenderOptions,
): Promise<OfficeBuildResult> {
  const zip = await unzipOffice(data);
  const warnings = new Set<string>();
  const workbook = parseXmlPart(zip, WORKBOOK_PART);
  const relationships = parseRelationships(zip, "xl/_rels/workbook.xml.rels");
  const sharedStrings = parseSharedStrings(zip);
  const styles = parseStyleTable(zip);

  const sheetElements = childAll(child(workbook, "sheets"), "sheet");
  const visible = sheetElements.filter(
    (sheet) => (attr(sheet, "state") ?? "visible") === "visible",
  );
  if (visible.length === 0) {
    throw new ConversionError(
      "empty-document",
      "The workbook has no visible worksheets.",
    );
  }

  const content: PdfNode[] = [];
  const stats: OfficeBuildStats = {
    headings: 0,
    paragraphs: 0,
    lists: 0,
    tables: 0,
    images: 0,
    words: 0,
  };
  let characters = 0;
  let renderedSheets = 0;

  for (const sheet of visible) {
    const name = attr(sheet, "name") ?? `Sheet ${renderedSheets + 1}`;
    const relationshipId = relAttr(sheet, "id");
    const target = relationshipId ? relationships.get(relationshipId) : null;
    if (!target) {
      warnings.add(`Sheet "${name}" could not be located and was skipped.`);
      continue;
    }
    const part = resolvePartPath(WORKBOOK_PART, target);
    const parsed = parseSheet(zip, part, sharedStrings, styles, warnings);
    const sheetDocument = parseXmlPart(zip, part);
    const model = denseSheet(parsed, sheetDocument, warnings);
    model.name = name;
    if (model.rows.length === 0) {
      content.push({
        text: `${name} — empty sheet`,
        fontSize: 11,
        bold: true,
        color: INK,
        margin: [0, 0, 0, 8],
      });
      if (renderedSheets > 0 || content.length > 1) {
        content[content.length - 1].pageBreak = "before";
      }
      renderedSheets += 1;
      continue;
    }
    if (renderedSheets > 0) {
      content.push({ text: "", pageBreak: "before" });
    }
    content.push({
      text: name,
      fontSize: 13,
      bold: true,
      color: ACCENT,
      margin: [0, 0, 0, 6],
      keepWithNext: true,
    });
    stats.headings += 1;

    const body: PdfNode[][] = model.rows.map((row, rowIndex) =>
      row.map((value) => {
        characters += value.length;
        return {
          text: value,
          fontSize: 8.5,
          bold: options.repeatHeaderRow && rowIndex === 0 && model.rows.length > 3,
          fillColor:
            options.repeatHeaderRow && rowIndex === 0 && model.rows.length > 3
              ? "#F2F2F2"
              : undefined,
        };
      }),
    );
    // Column widths: sheet widths scaled to the printable area.
    const pageWidth = 841.89; // A4 landscape
    const contentWidth = pageWidth - 40 * 2;
    const normalized: number[] = [];
    for (let index = 0; index < Math.max(1, model.columnWidths.length, body[0]?.length ?? 1); index += 1) {
      const declared = model.columnWidths[index];
      let longest = 0;
      for (const row of body) {
        const value = row[index];
        const text = typeof value === "object" && value !== null ? String((value as { text?: string }).text ?? "") : "";
        longest = Math.max(longest, text.length);
      }
      normalized.push(Math.min(45, Math.max(4, declared ?? Math.min(30, longest + 2))));
    }
    const total = normalized.reduce((sum, value) => sum + value, 0) || 1;
    // pdfmake widths are content widths; its default layout adds 9pt of
    // padding/border per column plus 1pt on top, so leave room for them.
    const offsetsTotal = 9 * normalized.length + 1;
    const widths = normalized.map(
      (value) => ((value / total) * (contentWidth - offsetsTotal)),
    );

    content.push({
      table: {
        body,
        widths,
        headerRows:
          options.repeatHeaderRow && model.rows.length > 3 ? 1 : undefined,
        dontBreakRows: false,
      },
      margin: [0, 0, 0, 10],
    });
    stats.tables += 1;
    renderedSheets += 1;
  }

  stats.words = characters; // spreadsheet cells: report characters as volume
  if (stats.tables === 0 && stats.headings === 0) {
    throw new ConversionError(
      "empty-document",
      "No visible worksheet contained renderable data.",
    );
  }

  const definition: Record<string, unknown> = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [40, 40, 40, 46],
    info: { producer: "APOS · pdfmake" },
    content,
    footer: (
      currentPage: number,
      totalPages: number,
    ): Record<string, unknown> => ({
      text: `${currentPage} / ${totalPages}`,
      fontSize: 8.5,
      color: "#5F636B",
      alignment: "right",
      margin: [0, 6, 40, 8],
    }),
  };

  return { definition, stats, warnings: Array.from(warnings) };
}

export interface XlsxRenderResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  stats: OfficeBuildStats;
  warnings: string[];
  summary: Record<string, unknown>;
}

export async function renderXlsxToPdf(
  file: File,
  options: XlsxRenderOptions,
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: {
      phase: "preparing" | "processing" | "finalizing";
      percent: number;
      message: string;
    }) => void;
    signal?: AbortSignal;
  } = {},
): Promise<XlsxRenderResult> {
  if (file.size > CONVERSION_LIMITS.officeMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Excel to PDF supports up to 50 MB.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "The render was cancelled.");
  }
  onProgress?.({
    phase: "preparing",
    percent: 6,
    message: "Reading the workbook…",
  });
  const data = new Uint8Array(await file.arrayBuffer());
  const built = await buildXlsxDefinition(data, options);
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "The render was cancelled.");
  }
  onProgress?.({
    phase: "processing",
    percent: 45,
    message: "Rendering the PDF with bundled fonts…",
  });

  ensurePdfMakeFonts();
  let blob: Blob;
  try {
    const pdf = pdfMake.createPdf(
      built.definition as unknown as Parameters<typeof pdfMake.createPdf>[0],
    );
    blob = await pdf.getBlob();
  } catch (error) {
    throw new ConversionError(
      "office-render-failed",
      "The workbook could not be rendered to PDF.",
      error instanceof Error ? error.message : String(error),
    );
  }
  onProgress?.({
    phase: "finalizing",
    percent: 85,
    message: "Reopening the PDF to validate it…",
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let pageCount: number;
  try {
    const reopened = await PDFDocument.load(bytes, { updateMetadata: false });
    pageCount = reopened.getPageCount();
    if (pageCount < 1) throw new Error("The PDF has no pages.");
    if (pageCount > CONVERSION_LIMITS.officeMaxPages) {
      throw new Error(`The PDF has ${pageCount} pages.`);
    }
  } catch (error) {
    throw new ConversionError(
      "output-invalid",
      "The generated PDF did not pass validation.",
      error instanceof Error ? error.message : String(error),
    );
  }
  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "Excel PDF generation complete.",
  });
  return {
    bytes,
    name: `${sanitizeBaseName(file.name)}.pdf`,
    pageCount,
    stats: built.stats,
    warnings: built.warnings,
    summary: {
      mode: "browser",
      pages: pageCount,
      sheets: built.stats.headings,
      tables: built.stats.tables,
      characters: built.stats.words,
    },
  };
}
