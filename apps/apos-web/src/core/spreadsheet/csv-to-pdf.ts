import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName } from "@/core/files/file-naming";
import {
  CSV_LIMITS,
  parseCsv,
  type CsvOptions,
  type CsvParseResult,
} from "./csv-parser";

export interface CsvPdfResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  summary: Record<string, unknown>;
  warnings: string[];
}

interface PageSpec {
  width: number;
  height: number;
}

const PAGE_SPECS: Record<"a4" | "letter", PageSpec> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};
const MARGIN = 30;
const CELL_PADDING = 3;
const MIN_ROW_HEIGHT = 14;

function safeText(font: PDFFont, value: string): string {
  let output = "";
  for (const character of value.replace(/\u0000/g, "")) {
    if (character === "\n" || character === "\t") {
      output += " ";
      continue;
    }
    try {
      font.encodeText(character);
      output += character;
    } catch {
      output += "?";
    }
  }
  return output;
}

function wrapText(
  font: PDFFont,
  text: string,
  size: number,
  maxWidth: number,
): string[] {
  if (!text) return [""];
  const lines: string[] = [];
  const paragraphs = text.split(/\n/);
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = "";
      }
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        continue;
      }
      let fragment = "";
      for (const character of word) {
        const next = fragment + character;
        if (font.widthOfTextAtSize(next, size) > maxWidth && fragment) {
          lines.push(fragment);
          fragment = character;
        } else {
          fragment = next;
        }
      }
      if (fragment) current = fragment;
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [""];
}

function delimiterLabel(delimiter: CsvParseResult["delimiter"]): string {
  if (delimiter === "\t") return "tab";
  if (delimiter === ";") return "semicolon";
  return "comma";
}

export async function renderCsvToPdf(
  source: string,
  options: CsvOptions,
  {
    baseName,
    fileName,
    onProgress,
    signal,
  }: {
    baseName: string;
    fileName: string;
    onProgress?: (progress: {
      phase: "preparing" | "processing" | "finalizing";
      percent: number;
      message: string;
    }) => void;
    signal?: AbortSignal;
  },
): Promise<CsvPdfResult> {
  if (source.length > CSV_LIMITS.maxBytes) {
    throw new ConversionError(
      "file-too-large",
      `The CSV exceeds the ${CSV_LIMITS.maxBytes / (1024 * 1024)} MB limit.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "CSV rendering was cancelled.");
  }
  onProgress?.({
    phase: "preparing",
    percent: 4,
    message: "Parsing CSV rows and detecting the delimiter.",
  });
  const parsed = parseCsv(source, options);
  if (parsed.rows.length === 0) {
    throw new ConversionError("empty-csv", "The CSV has no data rows.");
  }
  if (parsed.columns > CSV_LIMITS.maxColumns) {
    throw new ConversionError(
      "csv-too-wide",
      `The CSV has ${parsed.columns} columns; the limit is ${CSV_LIMITS.maxColumns}.`,
    );
  }

  onProgress?.({
    phase: "processing",
    percent: 18,
    message: "Laying out the table.",
  });
  const document = await PDFDocument.create();
  document.setTitle(sanitizeBaseName(baseName));
  document.setProducer("APOS CSV Table Renderer");
  document.setCreator("APOS");
  const font = await document.embedFont(StandardFonts.Helvetica);
  const boldFont = await document.embedFont(StandardFonts.HelveticaBold);
  const basePage = PAGE_SPECS.a4;
  const pageWidth = options.orientation === "landscape" ? basePage.height : basePage.width;
  const pageHeight = options.orientation === "landscape" ? basePage.width : basePage.height;
  const contentWidth = pageWidth - MARGIN * 2;
  const columns = parsed.columns;
  const fontScale = columns > 10 ? 6.8 : columns > 7 ? 7.5 : 8.2;
  const lineHeight = fontScale * 1.3;
  const columnWidth = contentWidth / Math.max(1, columns);
  const wrapped = parsed.rows.map((row) =>
    Array.from({ length: columns }, (_, index) =>
      wrapText(
        font,
        safeText(font, row[index] ?? ""),
        fontScale,
        Math.max(8, columnWidth - CELL_PADDING * 2),
      ),
    ),
  );
  const maxRowLines = 24;
  const warnings = [...parsed.warnings];
  let truncatedCells = 0;

  let page = document.addPage([pageWidth, pageHeight]);
  let pageCount = 1;
  let cursorY = pageHeight - MARGIN;
  const headerRow = options.firstRowHeader ? wrapped[0] : null;
  const bodyRows = options.firstRowHeader ? wrapped.slice(1) : wrapped;
  const headerLines = headerRow
    ? Math.max(1, ...headerRow.map((cell) => Math.min(cell.length, maxRowLines)))
    : 0;
  const headerHeight = headerRow
    ? Math.max(MIN_ROW_HEIGHT, headerLines * lineHeight + CELL_PADDING * 2)
    : 0;

  const drawFooter = (pageNumber: number) => {
    page.drawText(`CSV table · Page ${pageNumber}`, {
      x: MARGIN,
      y: 14,
      size: 6.5,
      font,
      color: rgb(0.45, 0.45, 0.45),
    });
  };

  const drawHeader = (target: PDFPage, y: number): number => {
    if (!headerRow) return y;
    target.drawRectangle({
      x: MARGIN,
      y: y - headerHeight,
      width: contentWidth,
      height: headerHeight,
      color: rgb(0.93, 0.93, 0.93),
    });
    target.drawLine({
      start: { x: MARGIN, y: y - headerHeight },
      end: { x: MARGIN + contentWidth, y: y - headerHeight },
      thickness: 0.5,
      color: rgb(0.65, 0.65, 0.65),
    });
    for (let column = 0; column < columns; column += 1) {
      const lines = (headerRow[column] ?? [""]).slice(0, maxRowLines);
      let textY = y - CELL_PADDING - fontScale;
      for (const line of lines) {
        target.drawText(line || " ", {
          x: MARGIN + column * columnWidth + CELL_PADDING,
          y: textY,
          size: fontScale,
          font: boldFont,
          color: rgb(0.08, 0.08, 0.08),
        });
        textY -= lineHeight;
      }
      if (column > 0) {
        target.drawLine({
          start: { x: MARGIN + column * columnWidth, y: y - headerHeight },
          end: { x: MARGIN + column * columnWidth, y },
          thickness: 0.35,
          color: rgb(0.72, 0.72, 0.72),
        });
      }
    }
    return y - headerHeight;
  };

  if (headerRow) cursorY = drawHeader(page, cursorY);

  for (let rowIndex = 0; rowIndex < bodyRows.length; rowIndex += 1) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "CSV rendering was cancelled.");
    }
    const row = bodyRows[rowIndex];
    let rowLines = Math.max(1, ...row.map((cell) => Math.min(cell.length, maxRowLines)));
    for (const cell of row) {
      if (cell.length > maxRowLines) truncatedCells += 1;
    }
    let rowHeight = Math.max(MIN_ROW_HEIGHT, rowLines * lineHeight + CELL_PADDING * 2);
    const usableHeight = pageHeight - MARGIN - 24 - (headerRow ? headerHeight : 0);
    if (rowHeight > usableHeight) {
      rowLines = Math.max(1, Math.floor((usableHeight - CELL_PADDING * 2) / lineHeight));
      rowHeight = usableHeight;
      truncatedCells += 1;
    }
    if (cursorY - rowHeight < MARGIN + 24) {
      drawFooter(pageCount);
      if (pageCount >= CSV_LIMITS.maxPages) {
        throw new ConversionError(
          "csv-too-many-pages",
          `The CSV would exceed ${CSV_LIMITS.maxPages} PDF pages.`,
        );
      }
      page = document.addPage([pageWidth, pageHeight]);
      pageCount += 1;
      cursorY = pageHeight - MARGIN;
      if (headerRow) cursorY = drawHeader(page, cursorY);
    }
    page.drawRectangle({
      x: MARGIN,
      y: cursorY - rowHeight,
      width: contentWidth,
      height: rowHeight,
      color: rowIndex % 2 === 0 ? rgb(1, 1, 1) : rgb(0.985, 0.985, 0.985),
    });
    page.drawLine({
      start: { x: MARGIN, y: cursorY - rowHeight },
      end: { x: MARGIN + contentWidth, y: cursorY - rowHeight },
      thickness: 0.3,
      color: rgb(0.8, 0.8, 0.8),
    });
    for (let column = 0; column < columns; column += 1) {
      const lines = (row[column] ?? [""]).slice(0, rowLines);
      let textY = cursorY - CELL_PADDING - fontScale;
      for (const line of lines) {
        page.drawText(line || " ", {
          x: MARGIN + column * columnWidth + CELL_PADDING,
          y: textY,
          size: fontScale,
          font,
          color: rgb(0.1, 0.1, 0.1),
        });
        textY -= lineHeight;
      }
      if (column > 0) {
        page.drawLine({
          start: { x: MARGIN + column * columnWidth, y: cursorY - rowHeight },
          end: { x: MARGIN + column * columnWidth, y: cursorY },
          thickness: 0.3,
          color: rgb(0.8, 0.8, 0.8),
        });
      }
    }
    cursorY -= rowHeight;
    if (rowIndex % 200 === 0) {
      onProgress?.({
        phase: "processing",
        percent: 20 + Math.round(((rowIndex + 1) / Math.max(1, bodyRows.length)) * 68),
        message: `Laying out row ${rowIndex + 1} of ${bodyRows.length}.`,
      });
      await new Promise((resolve) => {
        globalThis.setTimeout(resolve, 0);
      });
    }
  }
  drawFooter(pageCount);

  onProgress?.({
    phase: "finalizing",
    percent: 94,
    message: "Validating the generated PDF.",
  });
  const bytes = await document.save();
  const reopened = await PDFDocument.load(bytes);
  if (reopened.getPageCount() !== pageCount) {
    throw new ConversionError(
      "output-invalid",
      "The generated CSV PDF failed page-count validation.",
    );
  }
  for (const warning of parsed.warnings) {
    if (!warnings.includes(warning)) warnings.push(warning);
  }
  if (parsed.formulaLikeCells > 0) {
    warnings.push(
      `${parsed.formulaLikeCells} cell(s) begin with a formula-like character; they were rendered as literal text and were not evaluated.`,
    );
  }
  if (truncatedCells > 0) {
    warnings.push(
      `${truncatedCells} cell(s) were truncated because their content exceeded the renderable row height.`,
    );
  }
  warnings.push(
    "CSV to PDF renders a table; it does not create an editable spreadsheet or calculate formulas.",
  );
  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "CSV PDF is ready.",
  });
  return {
    bytes,
    name: `${sanitizeBaseName(baseName)}-table.pdf`,
    pageCount,
    summary: {
      pages: pageCount,
      rows: parsed.rows.length,
      columns,
      delimiter: delimiterLabel(parsed.delimiter),
      firstRowHeader: options.firstRowHeader,
      orientation: options.orientation,
      formulaLikeCells: parsed.formulaLikeCells,
      fileName,
      outputBytes: bytes.byteLength,
    },
    warnings,
  };
}
