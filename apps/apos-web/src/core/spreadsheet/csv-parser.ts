import { ConversionError } from "@/core/conversion/conversion-errors";

export type CsvDelimiter = "auto" | "comma" | "tab" | "semicolon";

export interface CsvOptions {
  delimiter: CsvDelimiter;
  firstRowHeader: boolean;
  orientation: "portrait" | "landscape";
}

export interface CsvParseResult {
  rows: string[][];
  delimiter: "," | "\t" | ";";
  columns: number;
  formulaLikeCells: number;
  warnings: string[];
}

export const CSV_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxRows: 20_000,
  maxColumns: 100,
  maxPages: 200,
} as const;

function detectDelimiter(text: string): "," | "\t" | ";" {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  let inQuotes = false;
  const counts: Record<"," | "\t" | ";", number> = { ",": 0, "\t": 0, ";": 0 };
  for (const character of firstLine) {
    if (character === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && (character === "," || character === "\t" || character === ";")) {
      counts[character] += 1;
    }
  }
  if (counts["\t"] >= counts[","] && counts["\t"] >= counts[";"]) return "\t";
  if (counts[";"] > counts[","]) return ";";
  return ",";
}

export function parseCsv(
  source: string,
  options: Pick<CsvOptions, "delimiter">,
): CsvParseResult {
  if (!source.trim()) {
    throw new ConversionError("empty-csv", "The CSV file has no rows.");
  }
  const delimiter =
    options.delimiter === "comma"
      ? ","
      : options.delimiter === "tab"
        ? "\t"
        : options.delimiter === "semicolon"
          ? ";"
          : detectDelimiter(source);
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let rowNumber = 1;
  let formulaLikeCells = 0;
  let maxColumns = 0;
  let columnWarning = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    if (row.some((cell) => cell.length > 0)) {
      if (row.length > CSV_LIMITS.maxColumns) {
        columnWarning = true;
        row = row.slice(0, CSV_LIMITS.maxColumns);
      }
      for (const cell of row) {
        if (/^[=+\-@]/.test(cell.trim())) formulaLikeCells += 1;
      }
      rows.push(row);
      maxColumns = Math.max(maxColumns, row.length);
      if (rows.length > CSV_LIMITS.maxRows) {
        throw new ConversionError(
          "csv-too-large",
          `The CSV exceeds ${CSV_LIMITS.maxRows.toLocaleString()} rows.`,
        );
      }
    }
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"' && field.length === 0) {
      inQuotes = true;
    } else if (character === delimiter) {
      pushField();
    } else if (character === "\n") {
      pushRow();
      rowNumber += 1;
    } else {
      field += character;
    }
  }
  if (inQuotes) {
    throw new ConversionError(
      "csv-parse-failed",
      `The CSV has an unclosed quoted field near row ${rowNumber}.`,
    );
  }
  if (field.length > 0 || row.length > 0) {
    pushRow();
  }
  if (rows.length === 0) {
    throw new ConversionError("empty-csv", "The CSV file has no data rows.");
  }
  return {
    rows,
    delimiter,
    columns: maxColumns,
    formulaLikeCells,
    warnings: columnWarning
      ? [`Rows with more than ${CSV_LIMITS.maxColumns} columns were truncated.`]
      : [],
  };
}
