/**
 * PPTX → PDF renderer (browser-side).
 *
 * Each slide becomes one PDF page at the deck's native aspect ratio.
 * Shapes are placed at their slide coordinates with pdfmake absolute
 * positioning: text boxes (with run styling), pictures, and tables.
 * Animations, transitions, SmartArt, charts, media and speaker notes are
 * not rendered; charts are reported as warnings instead of silently
 * disappearing.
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
  embedImage,
  emuToPt,
  intAttr,
  parseRelationships,
  parseXmlPart,
  relAttr,
  resolvePartPath,
  sanitizePdfText,
  unzipOffice,
  type OfficeZip,
} from "./ooxml";
import type { OfficeBuildResult, OfficeBuildStats } from "./docx-render";

const PRESENTATION_PART = "ppt/presentation.xml";

/** Default Office theme colour map for schemeClr references. */
const SCHEME_COLORS: Record<string, string> = {
  tx1: "#000000",
  dk1: "#000000",
  bg1: "#FFFFFF",
  lt1: "#FFFFFF",
  dk2: "#44546A",
  lt2: "#E7E6E6",
  accent1: "#4472C4",
  accent2: "#ED7D31",
  accent3: "#A5A5A5",
  accent4: "#FFC000",
  accent5: "#5B9BD5",
  accent6: "#70AD47",
  hlink: "#0563C1",
  folHlink: "#954F72",
  phClr: "#000000",
};

interface TextRunStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  size?: number;
  color?: string;
}

interface TextRun extends TextRunStyle {
  text: string;
}

interface TextParagraph {
  runs: TextRun[];
  align: "left" | "center" | "right" | "justify";
  level: number;
  bullet?: string;
}

interface ShapeModel {
  kind: "text" | "image" | "table";
  x: number;
  y: number;
  width: number;
  height: number;
  paragraphs: TextParagraph[];
  dataUrl?: string;
  table?: { widths: number[]; rows: PdfNode[][] };
  onDarkFill: boolean;
  isTitle: boolean;
}

interface SlideModel {
  shapes: ShapeModel[];
}

interface GroupTransform {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
}

const NO_GROUP: GroupTransform = { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1 };

type PdfNode = Record<string, unknown>;

/**
 * pdfmake column widths are *content* widths: its default table layout adds
 * 4pt padding on each side plus a 1pt vertical border per column boundary on
 * top, and fixed-width columns are never shrunk to fit the page. Scale the
 * PowerPoint grid widths so the drawn table stays inside the shape width.
 */
function fitTableWidths(widths: number[], availableWidth: number): number[] {
  const offsetsTotal = 9 * widths.length + 1;
  const target = Math.max(40, availableWidth - offsetsTotal);
  const scaled = widths.map((width) => Math.max(8, width));
  const total = scaled.reduce((sum, width) => sum + width, 0);
  if (total > target) {
    return scaled.map((width) => (width * target) / total);
  }
  return scaled;
}

function resolveColor(element: Element | null | undefined): string | undefined {
  if (!element) return undefined;
  const srgb = descendant(element, "srgbClr");
  const srgbValue = attr(srgb, "val");
  if (srgbValue && /^[0-9A-Fa-f]{6}$/.test(srgbValue)) return `#${srgbValue}`;
  const scheme = descendant(element, "schemeClr");
  const schemeValue = attr(scheme, "val");
  if (schemeValue) return SCHEME_COLORS[schemeValue.toLowerCase()];
  return undefined;
}

function luminance(color: string): number {
  const value = color.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function parseParagraphs(txBody: Element | null): TextParagraph[] {
  if (!txBody) return [];
  const paragraphs: TextParagraph[] = [];
  for (const pElement of childAll(txBody, "p")) {
    const paragraph: TextParagraph = { runs: [], align: "left", level: 0 };
    const properties = child(pElement, "pPr");
    if (properties) {
      const align = attr(properties, "algn");
      if (align === "ctr") paragraph.align = "center";
      else if (align === "r") paragraph.align = "right";
      else if (align === "just" || align === "justLow") paragraph.align = "justify";
      paragraph.level = Math.min(4, intAttr(properties, "lvl", 0));
      const bulletChar = attr(child(properties, "buChar"), "char");
      if (bulletChar) paragraph.bullet = bulletChar;
    }
    const collect = (container: Element, style: TextRunStyle): void => {
      for (const node of Array.from(container.children)) {
        const local = node.localName;
        if (local === "r") {
          const runProperties = child(node, "rPr");
          const run: TextRunStyle = { ...style };
          if (runProperties) {
            const size = intAttr(runProperties, "sz", 0);
            if (size > 0) run.size = size / 100;
            if (boolValue(runProperties, "b")) run.bold = true;
            if (boolValue(runProperties, "i")) run.italic = true;
            if (boolValue(runProperties, "u")) run.underline = true;
            const color = resolveColor(child(runProperties, "solidFill"));
            if (color) run.color = color;
          }
          const text = child(node, "t");
          const safe = sanitizePdfText(text?.textContent ?? "").text;
          if (safe) paragraph.runs.push({ ...run, text: safe });
        } else if (local === "br") {
          paragraph.runs.push({ ...style, text: "\n" });
        } else if (local === "fld") {
          const text = child(node, "t");
          const safe = sanitizePdfText(text?.textContent ?? "").text;
          if (safe) paragraph.runs.push({ ...style, text: safe });
        }
      }
    };
    collect(pElement, { bold: false, italic: false, underline: false });    if (paragraph.runs.length > 0 || paragraphs.length === 0) {
      paragraphs.push(paragraph);
    }
  }
  return paragraphs;
}

function boolValue(element: Element | null | undefined, local: string): boolean {
  if (!element) return false;
  const value = attr(element, local);
  if (value === null) return false;
  return value !== "0" && value !== "false";
}

/** Parse the shapes of one slide in paint order. */
function parseSlide(
  entries: OfficeZip,
  part: string,
  warnings: Set<string>,
  stats: OfficeBuildStats,
): SlideModel {
  const document_ = parseXmlPart(entries, part);
  const relationships = parseRelationships(
    entries,
    `ppt/slides/_rels/${part.split("/").pop()}.rels`,
  );
  const spTree = descendant(document_, "spTree");
  const shapes: ShapeModel[] = [];
  if (!spTree) return { shapes };

  const visit = (container: Element, group: GroupTransform): void => {
    for (const element of Array.from(container.children)) {
      const local = element.localName;
      if (local === "grpSp") {
        const groupProperties = child(element, "grpSpPr");
        const xfrm = child(groupProperties, "xfrm");
        const off = child(xfrm, "off");
        const chOff = child(xfrm, "chOff");
        const ext = child(xfrm, "ext");
        const chExt = child(xfrm, "chExt");
        if (off && chOff && ext && chExt) {
          const chWidth = intAttr(chExt, "cx", 0);
          const chHeight = intAttr(chExt, "cy", 0);
          const next: GroupTransform = {
            offsetX:
              group.offsetX +
              (intAttr(off, "x", 0) - intAttr(chOff, "x", 0)) * group.scaleX,
            offsetY:
              group.offsetY +
              (intAttr(off, "y", 0) - intAttr(chOff, "y", 0)) * group.scaleY,
            scaleX: chWidth > 0 ? (intAttr(ext, "cx", 0) / chWidth) * group.scaleX : group.scaleX,
            scaleY: chHeight > 0 ? (intAttr(ext, "cy", 0) / chHeight) * group.scaleY : group.scaleY,
          };
          visit(element, next);
        } else {
          visit(element, group);
        }
        continue;
      }
      if (local !== "sp" && local !== "pic" && local !== "graphicFrame") continue;

      const spPr = child(element, "spPr");
      const xfrm = child(spPr, "xfrm");
      const off = child(xfrm, "off");
      const ext = child(xfrm, "ext");
      let x: number;
      let y: number;
      let width: number;
      let height: number;
      if (off && ext) {
        x = emuToPt(group.offsetX + intAttr(off, "x", 0) * group.scaleX);
        y = emuToPt(group.offsetY + intAttr(off, "y", 0) * group.scaleY);
        width = emuToPt(intAttr(ext, "cx", 0) * group.scaleX);
        height = emuToPt(intAttr(ext, "cy", 0) * group.scaleY);
      } else {
        // Placeholders without explicit frames get sensible defaults.
        const placeholder = descendant(element, "ph");
        const type = attr(placeholder, "type") ?? "body";
        const isTitle = type === "title" || type === "ctrTitle";
        x = emuToPt(group.offsetX) + 36;
        y = emuToPt(group.offsetY) + (isTitle ? 30 : 120);
        width = 648;
        height = isTitle ? 80 : 380;
      }
      if (width <= 1 || height <= 1) continue;

      if (local === "pic") {
        const blip = descendant(element, "blip");
        const embedId = relAttr(blip, "embed");
        const target = embedId ? relationships.get(embedId) : null;
        if (!target) {
          warnings.add("A picture reference could not be resolved and was skipped.");
          continue;
        }
        const mediaPart = resolvePartPath(part, target);
        const bytes = entries.get(mediaPart);
        const image = bytes ? embedImage(bytes) : null;
        if (!image) {
          warnings.add(
            "A picture uses a format the browser cannot decode (for example WMF or EMF) and was skipped.",
          );
          continue;
        }
        shapes.push({
          kind: "image",
          x,
          y,
          width,
          height,
          paragraphs: [],
          dataUrl: image.dataUrl,
          onDarkFill: false,
          isTitle: false,
        });
        stats.images += 1;
        continue;
      }

      if (local === "graphicFrame") {
        const graphicData = child(descendant(element, "graphic"), "graphicData");
        const table = graphicData ? child(graphicData, "tbl") : null;
        const chart = graphicData
          ? childAll(graphicData, "*").some(
              (candidate) => (attr(candidate, "uri") ?? "").includes("chart"),
            )
          : false;
        if (chart && !table) {
          warnings.add("Charts are not rendered in PDF output and were skipped.");
          continue;
        }
        if (!table) continue;
        const grid = child(table, "tblGrid");
        const gridWidths = grid
          ? childAll(grid, "gridCol").map((column) => emuToPt(intAttr(column, "w", 0)))
          : [];
        // pdfmake needs one array entry per grid column; a:tc gridSpan
        // covers extra columns that become replaceable placeholders.
        const columnCount = Math.max(1, gridWidths.length);
        const rows: PdfNode[][] = [];
        for (const rowElement of childAll(table, "tr")) {
          const cells: PdfNode[] = [];
          let cursor = 0;
          for (const cell of childAll(rowElement, "tc")) {
            const span = Math.max(1, intAttr(cell, "gridSpan", 1));
            const paragraphs = parseParagraphs(child(cell, "txBody"));
            if (cursor < columnCount) {
              cells[cursor] = {
                stack: paragraphs.map((paragraph) =>
                  paragraphNode(paragraph, 9, false),
                ),
                ...(span > 1 ? { colSpan: Math.min(span, columnCount - cursor) } : {}),
              };
            }
            cursor += span;
            stats.paragraphs += paragraphs.length;
          }
          for (let index = 0; index < columnCount; index += 1) {
            if (!cells[index]) cells[index] = { text: "" };
          }
          rows.push(cells.slice(0, columnCount));
        }
        shapes.push({
          kind: "table",
          x,
          y,
          width,
          height,
          paragraphs: [],
          table: {
            widths:
              gridWidths.length > 0
                ? fitTableWidths(gridWidths, width)
                : [Math.max(8, width - 10)],
            rows,
          },
          onDarkFill: false,
          isTitle: false,
        });
        continue;
      }

      // p:sp text shape
      const txBody = child(element, "txBody");
      const paragraphs = parseParagraphs(txBody);
      const placeholder = descendant(element, "ph");
      const type = attr(placeholder, "type") ?? "";
      const isTitle = type === "title" || type === "ctrTitle";
      // Dark shape fill → render text light for contrast.
      const fill = descendant(spPr, "solidFill");
      const fillColor = resolveColor(fill);
      const onDark = fillColor ? luminance(fillColor) < 0.45 : false;
      if (paragraphs.length > 0) {
        shapes.push({
          kind: "text",
          x,
          y,
          width,
          height,
          paragraphs,
          onDarkFill: onDark,
          isTitle,
        });
        stats.paragraphs += paragraphs.length;
        if (isTitle) stats.headings += 1;
      }
    }
  };
  visit(spTree, NO_GROUP);
  // Reading order: top-to-bottom, then left-to-right.
  shapes.sort((first, second) => {
    const rowA = Math.round(first.y / 24);
    const rowB = Math.round(second.y / 24);
    if (rowA !== rowB) return rowA - rowB;
    return first.x - second.x;
  });
  return { shapes };
}

function paragraphNode(
  paragraph: TextParagraph,
  defaultSize: number,
  onDark: boolean,
): PdfNode {
  const runs: PdfNode[] = paragraph.runs.map((run) => {
    const node: PdfNode = { text: run.text };
    if (run.bold) node.bold = true;
    if (run.italic) node.italics = true;
    if (run.underline) node.decoration = "underline";
    if (run.size) node.fontSize = run.size;
    if (run.color && run.color.toUpperCase() !== "#000000") node.color = run.color;
    else if (onDark) node.color = "#FFFFFF";
    return node;
  });
  const bulletPrefix = paragraph.bullet ? `${paragraph.bullet} ` : "";
  if (bulletPrefix && runs.length > 0) {
    const first = runs[0];
    first.text = `${bulletPrefix}${String(first.text)}`;
  }
  const node: PdfNode = {
    ...(runs.length === 1 ? { text: runs[0] } : { text: runs }),
    fontSize: paragraph.runs.find((run) => run.size)?.size ?? defaultSize,
    alignment: paragraph.align,
    lineHeight: 1.15,
    margin: [0, 2, 0, paragraph.bullet ? 2 : 4],
  };
  if (paragraph.level > 0) node.marginLeft = paragraph.level * 16;
  return node;
}

export async function buildPptxDefinition(
  data: Uint8Array,
): Promise<OfficeBuildResult> {
  const zip = await unzipOffice(data);
  const warnings = new Set<string>();
  const presentation = parseXmlPart(zip, PRESENTATION_PART);
  const relationships = parseRelationships(
    zip,
    "ppt/_rels/presentation.xml.rels",
  );

  const sizeElement = child(presentation, "sldSz");
  const slideWidthPt = sizeElement
    ? emuToPt(intAttr(sizeElement, "cx", 9144000))
    : 720;
  const slideHeightPt = sizeElement
    ? emuToPt(intAttr(sizeElement, "cy", 6858000))
    : 540;

  const slideIds = childAll(child(presentation, "sldIdLst"), "sldId");
  if (slideIds.length === 0) {
    throw new ConversionError(
      "empty-document",
      "The presentation contains no slides.",
    );
  }
  if (slideIds.length > CONVERSION_LIMITS.officeMaxSlides) {
    throw new ConversionError(
      "document-too-large",
      `This deck has ${slideIds.length} slides; the limit is ${CONVERSION_LIMITS.officeMaxSlides}.`,
    );
  }

  const stats: OfficeBuildStats = {
    headings: 0,
    paragraphs: 0,
    lists: 0,
    tables: 0,
    images: 0,
    words: 0,
  };
  const content: PdfNode[] = [];
  let slideIndex = 0;
  let emptySlides = 0;

  for (const slideId of slideIds) {
    const relationshipId = relAttr(slideId, "id");
    const target = relationshipId ? relationships.get(relationshipId) : null;
    if (!target) {
      warnings.add(`Slide ${slideIndex + 1} could not be located and was skipped.`);
      slideIndex += 1;
      continue;
    }
    const part = resolvePartPath(PRESENTATION_PART, target);
    const slide = parseSlide(zip, part, warnings, stats);
    if (slide.shapes.length === 0) emptySlides += 1;
    for (const [shapeIndex, shape] of slide.shapes.entries()) {
      const node: PdfNode =
        shape.kind === "image"
          ? {
              image: shape.dataUrl,
              width: shape.width,
              height: shape.height,
            }
          : shape.kind === "table"
            ? {
                table: {
                  widths: shape.table!.widths,
                  body: shape.table!.rows,
                  dontBreakRows: true,
                },
                fontSize: 9,
              }
            : {
                stack: shape.paragraphs.map((paragraph) =>
                  paragraphNode(paragraph, 12, shape.onDarkFill),
                ),
                // Constrain wrapped text to the shape width via a borderless
                // single-column table.
              };
      if (shape.kind === "text") {
        content.push({
          table: {
            widths: [shape.width],
            body: [[node]],
          },
          layout: "noBorders",
          absolutePosition: { x: shape.x, y: shape.y },
          pageBreak: shapeIndex === 0 && slideIndex > 0 ? "before" : undefined,
        });
      } else {
        content.push({
          ...(node as Record<string, unknown>),
          absolutePosition: { x: shape.x, y: shape.y },
          pageBreak: shapeIndex === 0 && slideIndex > 0 ? "before" : undefined,
        });
      }
    }
    slideIndex += 1;
  }

  if (emptySlides > 0) {
    warnings.add(
      `${emptySlides} slide${emptySlides === 1 ? " has" : "s have"} no renderable text or pictures; they produce near-empty pages, matching what a viewer would show.`,
    );
  }
  stats.words = Math.round(
    content.reduce((sum, node) => sum + JSON.stringify(node).length, 0) / 6,
  );

  const definition: Record<string, unknown> = {
    pageSize: {
      width: Math.round(slideWidthPt * 100) / 100,
      height: Math.round(slideHeightPt * 100) / 100,
    },
    pageMargins: [0, 0, 0, 0],
    info: { producer: "APOS · pdfmake" },
    content,
  };
  return { definition, stats, warnings: Array.from(warnings) };
}

export interface PptxRenderResult {
  bytes: Uint8Array;
  name: string;
  pageCount: number;
  slideCount: number;
  stats: OfficeBuildStats;
  warnings: string[];
  summary: Record<string, unknown>;
}

export async function renderPptxToPdf(
  file: File,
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
): Promise<PptxRenderResult> {
  if (file.size > CONVERSION_LIMITS.officeMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. PowerPoint to PDF supports up to 50 MB.`,
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "The render was cancelled.");
  }
  onProgress?.({
    phase: "preparing",
    percent: 6,
    message: "Reading the presentation…",
  });
  const data = new Uint8Array(await file.arrayBuffer());
  const built = await buildPptxDefinition(data);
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
      "The presentation could not be rendered to PDF.",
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
    message: "PowerPoint PDF generation complete.",
  });
  return {
    bytes,
    name: `${sanitizeBaseName(file.name)}.pdf`,
    pageCount,
    slideCount: pageCount,
    stats: built.stats,
    warnings: built.warnings,
    summary: {
      mode: "browser",
      pages: pageCount,
      slides: pageCount,
      headings: built.stats.headings,
      textBlocks: built.stats.paragraphs,
      images: built.stats.images,
    },
  };
}
