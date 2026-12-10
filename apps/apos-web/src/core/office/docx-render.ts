/**
 * DOCX → PDF renderer (browser-side).
 *
 * The OOXML part is parsed with DOMParser and re-laid out into a pdfmake
 * document definition: headings, styled runs, hyperlinks, bullet and
 * numbered lists, tables with spans, inline images, page setup, headers
 * and footers. This is a content renderer: exact Word pagination, columns,
 * footnotes and fields are approximated and reported honestly.
 */
import { PDFDocument } from "pdf-lib";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { pdfMake, ensurePdfMakeFonts } from "./pdfmake-fonts";
import {
  attr,
  boolAttr,
  child,
  childAll,
  descendant,
  descendants,
  embedImage,
  emuToPt,
  intAttr,
  parseRelationships,
  parseXmlPart,
  relAttr,
  resolvePartPath,
  sanitizePdfText,
  twipsToPt,
  unzipOffice,
  type OfficeZip,
} from "./ooxml";

const DOCX_PART = "word/document.xml";

export interface DocxRenderOptions {
  includeImages: boolean;
  includeTables: boolean;
}

export interface OfficeBuildStats {
  headings: number;
  paragraphs: number;
  lists: number;
  tables: number;
  images: number;
  words: number;
}

export interface OfficeBuildResult {
  definition: Record<string, unknown>;
  stats: OfficeBuildStats;
  warnings: string[];
}

interface RunStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  size?: number;
  color?: string;
  link?: string;
}

interface RunModel extends RunStyle {
  text: string;
}

interface ImageModel {
  dataUrl: string;
  widthPt: number;
  heightPt: number;
}

interface ParagraphModel {
  kind: "paragraph";
  headingLevel?: number;
  title?: boolean;
  listLevel?: number;
  ordered?: boolean;
  alignment?: "left" | "center" | "right" | "justify";
  pageBreakBefore: boolean;
  runs: RunModel[];
  images: ImageModel[];
}

interface CellModel {
  span: number;
  rowSpan: number;
  /** A vertical-merge continuation cell; replaced by a placeholder. */
  continuation: boolean;
  /** Set once this cell has been folded into an opening cell's rowSpan. */
  consumed: boolean;
  /** Zero-based grid column this cell starts at (assigned in parseTable). */
  column: number;
  paragraphs: ParagraphModel[];
}

interface TableModel {
  kind: "table";
  headerRows: number;
  widthsPt: number[];
  rows: CellModel[][];
}

type BodyBlock = ParagraphModel | TableModel;

interface ParseContext {
  zip: OfficeZip;
  relationships: Map<string, string>;
  styles: Map<string, { name: string; headingLevel?: number; title?: boolean }>;
  defaultFontSize: number;
  numbering: Map<number, Map<number, boolean>>; // numId → ilvl → ordered
  warnings: Set<string>;
  stats: OfficeBuildStats;
  removedGlyphs: number;
}

const HEADING_SIZES: Record<number, number> = {
  1: 21,
  2: 17,
  3: 14.5,
  4: 12.5,
  5: 11.5,
  6: 11,
};

/** ---------------------------------------------------------------------------
 * Parsing
 * ------------------------------------------------------------------------- */

function parseStyles(entries: OfficeZip, warnings: Set<string>): {
  styles: ParseContext["styles"];
  defaultFontSize: number;
} {
  const styles: ParseContext["styles"] = new Map();
  let defaultFontSize = 11;
  const document_ = parseXmlPart(entries, "word/styles.xml", { optional: true });
  if (!document_) return { styles, defaultFontSize };
  const defaults = descendant(document_, "rPrDefault");
  const defaultSizeElement = defaults ? descendant(defaults, "sz") : null;
  if (defaultSizeElement) {
    const size = intAttr(defaultSizeElement, "val", 22) / 2;
    if (size > 0) defaultFontSize = size;
  }
  for (const style of childAll(document_, "style")) {
    const styleId = attr(style, "styleId");
    if (!styleId) continue;
    const nameElement = child(style, "name");
    const name = attr(nameElement, "val") ?? styleId;
    const model: { name: string; headingLevel?: number; title?: boolean } = {
      name,
    };
    const headingMatch = /^heading (\d)$/i.exec(name) ?? /^heading(\d)$/i.exec(styleId);
    if (headingMatch) {
      const level = Number(headingMatch[1]);
      if (level >= 1 && level <= 6) model.headingLevel = level;
    }
    if (/^title$/i.test(name) || /^title$/i.test(styleId)) model.title = true;
    if (!model.headingLevel && child(style, "outlineLvl")) {
      const level = intAttr(child(style, "outlineLvl"), "val", 8) + 1;
      if (level >= 1 && level <= 6) model.headingLevel = level;
    }
    styles.set(styleId, model);
  }
  if (styles.size === 0) {
    warnings.add(
      "The document has no style definitions; headings were detected from paragraph styles only.",
    );
  }
  return { styles, defaultFontSize };
}

function parseNumbering(entries: OfficeZip): ParseContext["numbering"] {
  const numbering: ParseContext["numbering"] = new Map();
  const document_ = parseXmlPart(entries, "word/numbering.xml", {
    optional: true,
  });
  if (!document_) return numbering;
  const abstractFormats = new Map<string, Map<number, boolean>>();
  for (const abstract of childAll(document_, "abstractNum")) {
    const abstractId = attr(abstract, "abstractNumId");
    if (!abstractId) continue;
    const levels = new Map<number, boolean>();
    for (const level of childAll(abstract, "lvl")) {
      const ilvl = intAttr(level, "ilvl", 0);
      const format = attr(child(level, "numFmt"), "val") ?? "bullet";
      levels.set(ilvl, format !== "bullet" && format !== "none");
    }
    abstractFormats.set(abstractId, levels);
  }
  for (const num of childAll(document_, "num")) {
    const numId = attr(num, "numId");
    const abstractReference = child(num, "abstractNumId");
    if (!numId || !abstractReference) continue;
    const abstractId = attr(abstractReference, "val");
    if (!abstractId) continue;
    const formats = abstractFormats.get(abstractId);
    if (formats) numbering.set(Number(numId), formats);
  }
  return numbering;
}

function parseRunProperties(runElement: Element, base: RunStyle): RunStyle {
  const properties = child(runElement, "rPr");
  if (!properties) return base;
  const model = { ...base };
  const boldElement = child(properties, "b");
  if (boldElement) model.bold = boolAttr(boldElement, "val", true);
  const italicElement = child(properties, "i");
  if (italicElement) model.italic = boolAttr(italicElement, "val", true);
  const underlineElement = child(properties, "u");
  if (underlineElement) {
    model.underline = (attr(underlineElement, "val") ?? "single") !== "none";
  }
  const sizeElement = child(properties, "sz");
  if (sizeElement) {
    const size = intAttr(sizeElement, "val", 0) / 2;
    if (size > 0) model.size = size;
  }
  const colorElement = child(properties, "color");
  if (colorElement) {
    const value = attr(colorElement, "val");
    if (value && /^[0-9A-Fa-f]{6}$/.test(value) && value.toLowerCase() !== "auto") {
      model.color = `#${value}`;
    }
  }
  return model;
}

function imageElementToModel(
  element: Element,
  context: ParseContext,
): ImageModel | null {
  const blip = descendant(element, "blip");
  const embedId = relAttr(blip, "embed");
  if (!blip || !embedId) return null;
  const target = context.relationships.get(embedId);
  if (!target) {
    context.warnings.add("An embedded image reference could not be resolved and was skipped.");
    return null;
  }
  const part = resolvePartPath(DOCX_PART, target);
  const bytes = context.zip.get(part);
  if (!bytes) {
    context.warnings.add("An embedded image part was missing from the document and was skipped.");
    return null;
  }
  const image = embedImage(bytes);
  if (!image) {
    context.warnings.add(
      "An embedded image uses a format the browser cannot decode (for example WMF or EMF) and was skipped.",
    );
    return null;
  }
  // Display size: wp:extent (EMU) wins; fall back to pixel size at 96 DPI.
  const extent = descendant(element, "extent");
  let widthPt = extent ? emuToPt(intAttr(extent, "cx", 0)) : 0;
  let heightPt = extent ? emuToPt(intAttr(extent, "cy", 0)) : 0;
  if (widthPt <= 0 || heightPt <= 0) {
    widthPt = image.pixelWidth * 0.75;
    heightPt = image.pixelHeight * 0.75;
  }
  if (widthPt <= 0 || heightPt <= 0) return null;
  return { dataUrl: image.dataUrl, widthPt, heightPt };
}

/**
 * Parse a paragraph element. Textbox content found inside the paragraph's
 * drawings is appended as additional paragraphs (Word shapes carry real
 * text that must not be dropped).
 */
function parseParagraph(
  element: Element,
  context: ParseContext,
  extras: ParagraphModel[],
): ParagraphModel {
  const paragraph: ParagraphModel = {
    kind: "paragraph",
    pageBreakBefore: false,
    runs: [],
    images: [],
  };
  paragraph.runs = [];
  context.stats.paragraphs += 1;

  const properties = child(element, "pPr");
  if (properties) {
    const styleReference = child(properties, "pStyle");
    const styleId = attr(styleReference, "val");
    if (styleId) {
      const style = context.styles.get(styleId);
      if (style?.headingLevel) {
        paragraph.headingLevel = style.headingLevel;
        context.stats.headings += 1;
      } else if (style?.title) {
        paragraph.title = true;
        context.stats.headings += 1;
      }
    }
    const numbering = child(properties, "numPr");
    if (numbering) {
      const numId = intAttr(child(numbering, "numId"), "val", 0);
      const level = intAttr(child(numbering, "ilvl"), "val", 0);
      const formats = context.numbering.get(numId);
      if (formats) {
        paragraph.listLevel = level;
        paragraph.ordered = formats.get(level) ?? false;
        context.stats.lists += 1;
      }
    }
    const justification = attr(child(properties, "jc"), "val");
    if (justification === "center") paragraph.alignment = "center";
    else if (justification === "right" || justification === "end") {
      paragraph.alignment = "right";
    } else if (justification === "both" || justification === "justify") {
      paragraph.alignment = "justify";
    }
    const pageBreakElement = child(properties, "pageBreakBefore");
    if (pageBreakElement && boolAttr(pageBreakElement, "val", true)) {
      paragraph.pageBreakBefore = true;
    }
  }

  const collectRuns = (container: Element, style: RunStyle, link?: string): void => {
    const push = (text: string): void => {
      if (!text) return;
      const { text: safe, removed } = sanitizePdfText(text);
      context.removedGlyphs += removed;
      if (!safe) return;
      paragraph.runs.push({ ...style, text: safe });
    };
    for (const node of Array.from(container.children)) {
      const local = node.localName;
      if (local === "r") {
        const runStyle = parseRunProperties(node, style);
        if (link) runStyle.link = link;
        for (const part of Array.from(node.children)) {
          const partLocal = part.localName;
          if (partLocal === "t") {
            push(part.textContent ?? "");
          } else if (partLocal === "tab") {
            push("    ");
          } else if (partLocal === "br") {
            if ((attr(part, "type") ?? "textWrapping") === "page") {
              paragraph.pageBreakBefore = true;
            } else {
              push("\n");
            }
          } else if (partLocal === "noBreakHyphen") {
            push("-");
          } else if (partLocal === "drawing" || partLocal === "pict" || partLocal === "object") {
            const image = imageElementToModel(part, context);
            if (image) {
              paragraph.images.push(image);
              context.stats.images += 1;
            }
            for (const textbox of descendants(part, "txbxContent")) {
              for (const inner of childAll(textbox, "p")) {
                extras.push(parseParagraph(inner, context, extras));
              }
            }
          }
          // w:instrText, w:fldChar, bookmarks etc. carry no visible body text.
        }
      } else if (local === "hyperlink") {
        const target = context.relationships.get(relAttr(node, "id") ?? "");
        collectRuns(node, style, target);
      } else if (local === "AlternateContent") {
        const choice = child(node, "Choice");
        if (choice) collectRuns(choice, style, link);
        // Fallback duplicates Choice content; skipping avoids double text.
      } else if (local === "smartTag" || local === "sdt" || local === "sdtContent") {
        collectRuns(node, style, link);
      }
    }
  };
  collectRuns(element, {
    bold: false,
    italic: false,
    underline: false,
    size: context.defaultFontSize,
  } satisfies RunStyle);
  return paragraph;
}

function parseCell(
  element: Element,
  context: ParseContext,
): CellModel {
  const properties = child(element, "tcPr");
  const span = Math.max(1, intAttr(child(properties, "gridSpan"), "val", 1));
  // <w:vMerge w:val="restart"/> opens a vertical merge; <w:vMerge/>
  // (no value) and w:val="continue" continue it.
  const mergeElement = child(properties, "vMerge");
  const isRestart = mergeElement ? attr(mergeElement, "val") === "restart" : false;
  const continuation = Boolean(mergeElement) && !isRestart;
  const model: CellModel = {
    span,
    rowSpan: 1,
    continuation,
    consumed: false,
    column: 0,
    paragraphs: [],
  };
  for (const paragraphElement of childAll(element, "p")) {
    const extras: ParagraphModel[] = [];
    const paragraph = parseParagraph(paragraphElement, context, extras);
    model.paragraphs.push(paragraph, ...extras);
  }
  if (model.paragraphs.length === 0) {
    model.paragraphs.push({
      kind: "paragraph",
      pageBreakBefore: false,
      runs: [],
      images: [],
    });
  }
  return model;
}

function parseTable(
  element: Element,
  context: ParseContext,
): TableModel {
  context.stats.tables += 1;
  const grid = child(element, "tblGrid");
  const widthsPt = grid
    ? childAll(grid, "gridCol").map((column) =>
        twipsToPt(intAttr(column, "w", 0)),
      )
    : [];
  const rawRows: CellModel[][] = childAll(element, "tr").map((row) =>
    childAll(row, "tc").map((cell) => parseCell(cell, context)),
  );
  // Assign every cell its starting grid column so short rows, spans and
  // merges can later be laid out into a fixed-width pdfmake grid.
  for (const row of rawRows) {
    let cursor = 0;
    for (const cell of row) {
      cell.column = cursor;
      cursor += cell.span;
    }
  }

  // Resolve vertical merges. For every cell that opens a merge, count the
  // consecutive continuation cells directly below it in the same grid
  // column; the continuation cells are then replaced by placeholders and
  // the opening cell receives a rowSpan (pdfmake semantics).
  for (let rowIndex = 0; rowIndex < rawRows.length; rowIndex += 1) {
    let columnIndex = 0;
    for (const cell of rawRows[rowIndex]) {
      if (!cell.consumed && !cell.continuation && cell.rowSpan >= 1) {
        let span = 1;
        for (let below = rowIndex + 1; below < rawRows.length; below += 1) {
          let position = 0;
          let continuationCell: CellModel | null = null;
          for (const scan of rawRows[below]) {
            if (position === columnIndex) {
              continuationCell = scan;
              break;
            }
            position += scan.span;
          }
          if (!continuationCell || !continuationCell.continuation) break;
          continuationCell.continuation = false;
          continuationCell.consumed = true; // becomes a grid placeholder
          span += 1;
        }
        cell.rowSpan = span;
      }
      columnIndex += cell.span;
    }
  }
  const rows = rawRows;

  const headerRows = childAll(element, "tr").filter((row) =>
    child(child(row, "trPr"), "tblHeader"),
  ).length;

  return { kind: "table", headerRows, widthsPt, rows };
}

function parseDocumentBody(
  entries: OfficeZip,
  context: ParseContext,
): { blocks: BodyBlock[]; sectPr: Element | null } {
  const document_ = parseXmlPart(entries, DOCX_PART);
  const body = child(document_, "body");
  if (!body) {
    throw new ConversionError(
      "office-render-failed",
      "The DOCX body could not be found.",
    );
  }
  const blocks: BodyBlock[] = [];
  for (const element of Array.from(body.children)) {
    const local = element.localName;
    if (local === "p") {
      const extras: ParagraphModel[] = [];
      const paragraph = parseParagraph(element, context, extras);
      blocks.push(paragraph, ...extras);
    } else if (local === "tbl") {
      blocks.push(parseTable(element, context));
    }
    // sectPr handled separately; bookmark/proofErr elements carry no content.
  }
  return { blocks, sectPr: child(body, "sectPr") };
}

/** ---------------------------------------------------------------------------
 * pdfmake definition building
 * ------------------------------------------------------------------------- */

type PdfNode = Record<string, unknown>;

interface BuildContext {
  contentWidth: number;
  warnings: Set<string>;
  removedGlyphs: number;
}

const ACCENT = "#B42318";
const INK = "#1F2328";

function runsToNodes(
  runs: RunModel[],
  context: BuildContext,
  baseSize: number,
): PdfNode[] {
  const nodes: PdfNode[] = [];
  let buffer = "";
  let bufferStyle: RunModel | null = null;
  const flush = () => {
    if (!buffer || !bufferStyle) {
      buffer = "";
      bufferStyle = null;
      return;
    }
    const node: PdfNode = { text: buffer };
    if (bufferStyle.bold) node.bold = true;
    if (bufferStyle.italic) node.italics = true;
    if (bufferStyle.underline) node.decoration = "underline";
    if (bufferStyle.size && bufferStyle.size !== baseSize) {
      node.fontSize = bufferStyle.size;
    }
    if (bufferStyle.color) node.color = bufferStyle.color;
    if (bufferStyle.link) {
      node.link = bufferStyle.link;
      node.color = bufferStyle.color ?? ACCENT;
      node.decoration = "underline";
    }
    nodes.push(node);
    buffer = "";
    bufferStyle = null;
  };
  const sameStyle = (first: RunModel, second: RunModel): boolean =>
    first.bold === second.bold &&
    first.italic === second.italic &&
    first.underline === second.underline &&
    first.size === second.size &&
    first.color === second.color &&
    first.link === second.link;
  for (const run of runs) {
    if (bufferStyle && !sameStyle(bufferStyle, run)) flush();
    buffer += run.text;
    bufferStyle = { ...run };
  }
  flush();
  void context;
  return nodes;
}

function paragraphToNode(
  model: ParagraphModel,
  context: BuildContext,
  defaultFontSize: number,
  insideCell: boolean,
): PdfNode {
  const baseSize = model.runs[0]?.size ?? defaultFontSize;
  const textNode = (size: number): PdfNode => ({
    text: runsToNodes(model.runs, context, size),
  });
  let node: PdfNode;
  if (model.title) {
    node = {
      ...textNode(baseSize),
      fontSize: 24,
      bold: true,
      color: INK,
      alignment: model.alignment ?? "left",
      margin: [0, 2, 0, 10],
      keepWithNext: true,
    };
  } else if (model.headingLevel) {
    const level = model.headingLevel;
    node = {
      ...textNode(baseSize),
      fontSize: HEADING_SIZES[level] ?? 12,
      bold: true,
      color: level <= 2 ? INK : "#33373D",
      alignment: model.alignment ?? "left",
      lineHeight: 1.15,
      margin: [0, level === 1 ? 12 : 9, 0, insideCell ? 2 : level === 1 ? 6 : 4],
      keepWithNext: true,
    };
  } else {
    const content: PdfNode[] = [...runsToNodes(model.runs, context, baseSize)];
    for (const image of model.images) {
      content.push(imageNode(image, context));
    }
    node = {
      ...(content.length === 1 ? { text: content[0] } : { text: content }),
      fontSize: baseSize,
      lineHeight: 1.32,
      alignment:
        model.alignment === "justify" ? "justify" : (model.alignment ?? "left"),
      margin: [0, 0, 0, insideCell ? 2 : 7],
    };
  }
  if ((model.title || model.headingLevel) && model.images.length > 0) {
    // Headings carrying images: stack the images after the heading text.
    node = {
      stack: [node, ...model.images.map((image) => imageNode(image, context))],
    };
  }
  return node;
}

function imageNode(image: ImageModel, context: BuildContext): PdfNode {
  let width = image.widthPt;
  let height = image.heightPt;
  if (width > context.contentWidth) {
    height = (height * context.contentWidth) / width;
    width = context.contentWidth;
  }
  return {
    image: image.dataUrl,
    width: Math.max(1, Math.round(width * 100) / 100),
    height: Math.max(1, Math.round(height * 100) / 100),
    margin: [0, 4, 0, 6],
  };
}

function cellToNode(
  cell: CellModel,
  context: BuildContext,
  defaultFontSize: number,
): PdfNode {
  const stack = cell.paragraphs.map((paragraph) =>
    paragraphToNode(paragraph, context, defaultFontSize, true),
  );
  return { stack, fontSize: defaultFontSize * 0.92 };
}

function tableToNode(
  model: TableModel,
  context: BuildContext,
  defaultFontSize: number,
): PdfNode {
  // pdfmake's table model requires every row to be a full-width array with
  // one entry per grid column: markSpans overwrites the colSpan-1 entries
  // after a spanning cell and markVSpans overwrites the cell below a
  // rowSpan cell in place. Real cells are therefore placed at their exact
  // grid column and every other position stays a replaceable placeholder.
  const gridColumns = Math.max(
    1,
    model.widthsPt.length,
    ...model.rows.map((row) =>
      row.reduce((max, cell) => Math.max(max, cell.column + cell.span), 0),
    ),
  );
  const body: PdfNode[][] = model.rows.map((row) => {
    const cells: PdfNode[] = [];
    for (let index = 0; index < gridColumns; index += 1) {
      cells.push({ text: "" });
    }
    for (const cell of row) {
      if (cell.consumed) continue; // vertical-merge placeholder stays
      const node = cellToNode(cell, context, defaultFontSize);
      if (cell.span > 1) node.colSpan = cell.span;
      if (cell.rowSpan > 1) node.rowSpan = cell.rowSpan;
      cells[Math.min(cell.column, gridColumns - 1)] = node;
    }
    return cells;
  });
  let widths: number[] | "auto" = "auto";
  if (model.widthsPt.length >= gridColumns) {
    // pdfmake column widths are *content* widths: the default table layout
    // adds paddingLeft/right (4pt each) and a 1pt vertical border per column
    // boundary on top (_offsets). Fixed-width columns are never shrunk to
    // fit, so the sum must stay within contentWidth minus those offsets
    // (9pt per column + 1pt for the final border with the default layout).
    const offsetsTotal = 9 * gridColumns + 1;
    const target = Math.max(40, context.contentWidth - offsetsTotal);
    widths = model.widthsPt
      .slice(0, gridColumns)
      .map((width) => Math.max(8, width));
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (total > target) {
      widths = widths.map((width) => (width * target) / total);
    }
  }
  return {
    table: {
      body,
      widths,
      headerRows: model.headerRows > 0 ? model.headerRows : undefined,
      dontBreakRows: true,
    },
    margin: [0, 2, 0, 8],
  };
}

/**
 * Build the pdfmake content array, grouping consecutive list paragraphs
 * into real nested lists.
 */
function buildContent(
  blocks: BodyBlock[],
  context: BuildContext,
  defaultFontSize: number,
  includeTables: boolean,
  pendingBreak: { value: boolean },
): PdfNode[] {
  const content: PdfNode[] = [];
  const applyBreak = (node: PdfNode): PdfNode => {
    if (pendingBreak.value) {
      node.pageBreak = "before";
      pendingBreak.value = false;
    }
    return node;
  };

  let listStack: Array<{ ordered: boolean; items: PdfNode[]; level: number }> = [];
  const flushLists = (toLevel = -1): void => {
    while (listStack.length > toLevel + 1) {
      const entry = listStack.pop();
      if (!entry) break;
      const listNode: PdfNode = entry.ordered
        ? { ol: entry.items, markerColor: ACCENT }
        : { ul: entry.items, markerColor: ACCENT };
      listNode.margin = [0, 0, 0, 6];
      const parent = listStack[listStack.length - 1];
      if (parent) parent.items.push(listNode);
      else {
        content.push(applyBreak(listNode));
      }
    }
  };

  for (const block of blocks) {
    if (block.kind === "table") {
      flushLists();
      if (includeTables) {
        content.push(applyBreak(tableToNode(block, context, defaultFontSize)));
      }
      continue;
    }
    const paragraph = block;
    if (paragraph.pageBreakBefore) pendingBreak.value = true;
    if (paragraph.listLevel !== undefined && paragraph.listLevel >= 0) {
      const level = Math.min(paragraph.listLevel, 4);
      flushLists(level - 1);
      while (listStack.length <= level) {
        const current = level;
        listStack.push({
          ordered: paragraph.ordered ?? false,
          items: [],
          level: current,
        });
      }
      const entry = listStack[level];
      const itemContent: PdfNode[] = runsToNodes(paragraph.runs, context, defaultFontSize);
      for (const image of paragraph.images) itemContent.push(imageNode(image, context));
      entry.items.push(
        itemContent.length === 1 ? itemContent[0] : { stack: itemContent },
      );
      continue;
    }
    flushLists();
    content.push(applyBreak(paragraphToNode(paragraph, context, defaultFontSize, false)));
  }
  flushLists();
  return content;
}

/** ---------------------------------------------------------------------------
 * Page setup, headers and footers
 * ------------------------------------------------------------------------- */

function headerFooterText(
  entries: OfficeZip,
  context: ParseContext,
  reference: Element | null,
): string {
  if (!reference) return "";
  const target = context.relationships.get(relAttr(reference, "id") ?? "");
  if (!target) return "";
  const part = resolvePartPath(DOCX_PART, target);
  const document_ = parseXmlPart(entries, part, { optional: true });
  if (!document_) return "";
  const lines: string[] = [];
  for (const paragraph of childAll(document_, "p")) {
    const text = (paragraph.textContent ?? "").trim();
    if (text) lines.push(text);
  }
  return lines.join("\n");
}

function sectionHasPageField(entries: OfficeZip, context: ParseContext, reference: Element | null): boolean {
  if (!reference) return false;
  const target = context.relationships.get(relAttr(reference, "id") ?? "");
  if (!target) return false;
  const part = resolvePartPath(DOCX_PART, target);
  const bytes = entries.get(part);
  if (!bytes) return false;
  return /PAGE\b/.test(new TextDecoder("utf-8").decode(bytes).slice(0, 100_000));
}

export async function buildDocxDefinition(
  data: Uint8Array,
  options: DocxRenderOptions,
): Promise<OfficeBuildResult> {
  const zip = await unzipOffice(data);
  const warnings = new Set<string>();
  const { styles, defaultFontSize } = parseStyles(zip, warnings);
  const context: ParseContext = {
    zip,
    relationships: parseRelationships(zip, "word/_rels/document.xml.rels"),
    styles,
    defaultFontSize,
    numbering: parseNumbering(zip),
    warnings,
    stats: { headings: 0, paragraphs: 0, lists: 0, tables: 0, images: 0, words: 0 },
    removedGlyphs: 0,
  };

  const { blocks, sectPr } = parseDocumentBody(zip, context);
  if (context.stats.paragraphs === 0 && context.stats.tables === 0) {
    throw new ConversionError(
      "empty-document",
      "The DOCX contains no renderable text content.",
    );
  }

  // Page geometry from the final section properties (twips → pt).
  const pageSizeElement = sectPr ? child(sectPr, "pgSz") : null;
  const marginElement = sectPr ? child(sectPr, "pgMar") : null;
  const pageWidth = pageSizeElement
    ? twipsToPt(intAttr(pageSizeElement, "w", 11906))
    : 595.28;
  const pageHeight = pageSizeElement
    ? twipsToPt(intAttr(pageSizeElement, "h", 16838))
    : 841.89;
  const marginLeft = marginElement ? twipsToPt(intAttr(marginElement, "left", 1440)) : 72;
  const marginRight = marginElement ? twipsToPt(intAttr(marginElement, "right", 1440)) : 72;
  const marginTop = marginElement ? twipsToPt(intAttr(marginElement, "top", 1440)) : 72;
  const marginBottom = marginElement ? twipsToPt(intAttr(marginElement, "bottom", 1440)) : 72;
  const contentWidth = Math.max(120, pageWidth - marginLeft - marginRight);

  const buildContext: BuildContext = {
    contentWidth,
    warnings,
    removedGlyphs: 0,
  };
  const pendingBreak = { value: false };
  const content = buildContent(blocks, buildContext, defaultFontSize, options.includeTables, pendingBreak);

  if (context.removedGlyphs > 0) {
    warnings.add(
      `${context.removedGlyphs} emoji or symbol characters were removed because the bundled PDF fonts cannot draw them.`,
    );
  }
  const headerReference = sectPr
    ? childAll(sectPr, "headerReference").find(
        (reference) => (attr(reference, "type") ?? "default") === "default",
      ) ?? null
    : null;
  const footerReference = sectPr
    ? childAll(sectPr, "footerReference").find(
        (reference) => (attr(reference, "type") ?? "default") === "default",
      ) ?? null
    : null;
  const headerText = headerFooterText(zip, context, headerReference);
  const footerText = headerFooterText(zip, context, footerReference);
  const pageNumbers = sectionHasPageField(zip, context, footerReference);

  const stats: OfficeBuildStats = {
    ...context.stats,
    words: countWords(blocks),
  };

  const definition: Record<string, unknown> = {
    pageSize: {
      width: Math.round(pageWidth * 100) / 100,
      height: Math.round(pageHeight * 100) / 100,
    },
    pageMargins: [marginLeft, marginTop, marginRight, marginBottom],
    info: { producer: "APOS · pdfmake" },
    content,
  };
  if (headerText || footerText || pageNumbers) {
    if (headerText) {
      definition.header = {
        text: headerText,
        fontSize: 8.5,
        color: "#5F636B",
        alignment: "center",
        margin: [0, 8, 0, 0],
      };
    }
    if (footerText || pageNumbers) {
      definition.footer = (
        currentPage: number,
        totalPages: number,
      ): Record<string, unknown> => ({
        columns: [
          {
            text: footerText,
            fontSize: 8.5,
            color: "#5F636B",
            alignment: "left",
          },
          pageNumbers
            ? {
                text: `${currentPage} / ${totalPages}`,
                fontSize: 8.5,
                color: "#5F636B",
                alignment: "right",
              }
            : { text: "" },
        ],
        margin: [marginLeft, 6, marginRight, 8],
      });
    }
  }

  const warningList = Array.from(warnings);
  return { definition, stats, warnings: warningList };
}

function countWords(blocks: BodyBlock[]): number {
  let words = 0;
  const visit = (paragraphs: ParagraphModel[]): void => {
    for (const paragraph of paragraphs) {
      const text = paragraph.runs.map((run) => run.text).join("");
      words += text.split(/\s+/).filter(Boolean).length;
    }
  };
  for (const block of blocks) {
    if (block.kind === "paragraph") visit([block]);
    else {
      for (const row of block.rows) {
        for (const cell of row) visit(cell.paragraphs);
      }
    }
  }
  return words;
}

/** ---------------------------------------------------------------------------
 * Top-level render entry
 * ------------------------------------------------------------------------- */

export interface DocxRenderResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  stats: OfficeBuildStats;
  warnings: string[];
  summary: Record<string, unknown>;
}

export async function renderDocxToPdf(
  file: File,
  options: DocxRenderOptions,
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
): Promise<DocxRenderResult> {
  if (file.size > CONVERSION_LIMITS.officeMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Word to PDF supports up to 50 MB.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "The render was cancelled.");
  }
  onProgress?.({
    phase: "preparing",
    percent: 6,
    message: "Reading the DOCX container…",
  });
  const data = new Uint8Array(await file.arrayBuffer());
  const built = await buildDocxDefinition(data, options);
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
      "The DOCX could not be rendered to PDF.",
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
    message: "Word PDF generation complete.",
  });
  const name = `${sanitizeBaseName(file.name)}.pdf`;
  return {
    bytes,
    name,
    pageCount,
    stats: built.stats,
    warnings: built.warnings,
    summary: {
      mode: "browser",
      pages: pageCount,
      headings: built.stats.headings,
      paragraphs: built.stats.paragraphs,
      lists: built.stats.lists,
      tables: options.includeTables ? built.stats.tables : 0,
      tablesSkipped: options.includeTables ? 0 : built.stats.tables,
      images: options.includeImages ? built.stats.images : 0,
      imagesSkipped: options.includeImages ? 0 : built.stats.images,
      words: built.stats.words,
    },
  };
}
