import { escapeXml } from "./pdf-text-layout";
import {
  contentTypesXml,
  packageOoxml,
  relationshipsXml,
  rootRelsXml,
} from "./ooxml";
import type { LayoutDocument, LayoutPage } from "./pdf-text-layout";

export interface XlsxBuildResult {
  bytes: Uint8Array;
  sheets: number;
  rows: number;
  cells: number;
  numericCells: number;
}

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MAX_SHEETS = 50;
const NUMERIC = /^[+-]?\d[\d,\s]*(?:\.\d+)?$/;

/**
 * Build a genuine .xlsx from the extracted layout: each source page becomes
 * a worksheet; text items are clustered into columns by x-position and rows
 * by line. Cells that look like plain numbers become real numeric cells.
 */
export function buildXlsx(document: LayoutDocument): XlsxBuildResult {
  const pages = document.pages.slice(0, MAX_SHEETS);
  const sheets = pages.length;
  let rows = 0;
  let cells = 0;
  let numericCells = 0;

  const sheetXml: string[] = pages.map((page) => {
    const table = pageToRows(page);
    rows += table.rows.length;
    const rowXml = table.rows
      .map((row, rowIndex) => {
        const cellXml = row.map((value, columnIndex) => {
          cells += 1;
          const ref = cellReference(rowIndex, columnIndex);
          const numeric = parseNumeric(value);
          if (numeric !== null) {
            numericCells += 1;
            return `<c r="${ref}"><v>${numeric}</v></c>`;
          }
          if (value.length === 0) return "";
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
        });
        return `<row r="${rowIndex + 1}">${cellXml.join("")}</row>`;
      })
      .join("");
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetData>${rowXml}</sheetData></worksheet>`
    );
  });

  if (sheets === 0) {
    sheetXml.push(emptySheet());
  }

  const sheetOverrides = sheetXml
    .map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");

  const sheetEntries = sheetXml
    .map(
      (_, index) =>
        `<sheet name="${sheetName(index)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join("");

  const workbookRels = relationshipsXml(
    sheetXml.map((_, index) => [`rId${index + 1}`, "worksheet", `worksheets/sheet${index + 1}.xml`]),
  );

  const files: Record<string, string> = {
    "[Content_Types].xml": contentTypesXml([
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
      sheetOverrides,
    ]),
    "_rels/.rels": rootRelsXml("xl/workbook.xml"),
    "xl/workbook.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${sheetEntries}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": workbookRels,
  };
  sheetXml.forEach((xml, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = xml;
  });

  return { bytes: packageOoxml(files), sheets, rows, cells, numericCells };
}

interface PageTable {
  rows: string[][];
}

/** Cluster a page's lines into column-aligned rows. */
function pageToRows(page: LayoutPage): PageTable {
  if (page.lines.length === 0) return { rows: [] };

  // Column boundaries: cluster item x-starts with a tolerance derived from
  // the median item size.
  const sizes = page.lines
    .flatMap((line) => line.items.map((item) => item.size))
    .sort((a, b) => a - b);
  const tolerance = Math.max(
    8,
    (sizes[Math.floor(sizes.length / 2)] || 10) * 1.8,
  );
  const anchors: number[] = [];
  for (const line of page.lines) {
    for (const item of line.items) {
      const anchor = anchors.find((value) => Math.abs(value - item.x) <= tolerance);
      if (anchor === undefined) anchors.push(item.x);
    }
  }
  anchors.sort((a, b) => a - b);
  if (anchors.length > 40) {
    // Guard against noisy pages: merge nearest anchors down to 40 columns.
    const step = anchors.length / 40;
    const merged: number[] = [];
    for (let index = 0; index < 40; index += 1) {
      merged.push(anchors[Math.floor(index * step)]);
    }
    anchors.length = 0;
    anchors.push(...merged);
  }

  const columnOf = (x: number): number => {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    anchors.forEach((anchor, index) => {
      const distance = Math.abs(anchor - x);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  };

  const rows: string[][] = [];
  for (const line of page.lines) {
    const row: string[] = new Array(anchors.length).fill("");
    for (const item of line.items) {
      const column = columnOf(item.x);
      row[column] = row[column] ? `${row[column]} ${item.text}` : item.text;
    }
    if (row.some((value) => value.length > 0)) rows.push(row);
  }
  return { rows };
}

function parseNumeric(value: string): number | null {
  const clean = value.replace(/\s/g, "");
  if (!NUMERIC.test(clean)) return null;
  const parsed = Number.parseFloat(clean.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function sheetName(index: number): string {
  return `Page ${index + 1}`;
}

function emptySheet(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>`
  );
}

function cellReference(rowIndex: number, columnIndex: number): string {
  let column = columnIndex + 1;
  let letters = "";
  while (column > 0) {
    const remainder = (column - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    column = Math.floor((column - 1) / 26);
  }
  return `${letters}${rowIndex + 1}`;
}

export { XLSX_CONTENT_TYPE };
