/**
 * APOS Privacy Guardian - hidden content scanner for PDFs.
 *
 * Finds text that a reader may not show but that still lives in the file:
 * invisible render mode 3 text, white-on-white text, and text positioned
 * outside the visible page area. Also summarises the structural privacy
 * surface (metadata, attachments, scripts, XFA) with pdf-lib.
 *
 * The operator-walk works on plain arrays (pdf.js getOperatorList output),
 * so the logic is unit-testable without a browser.
 */

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from "pdf-lib";

/**
 * pdf.js operator codes used by the walk. These mirror the OPS table of
 * pdfjs-dist 6.5.438 (verified against its build output); the scan accepts
 * an override map so a future pdf.js bump can supply its own table.
 */
export interface TextOps {
  showText: number;
  showSpacedText: number;
  nextLineShowText: number;
  nextLineSetSpacingShowText: number;
  setTextRenderingMode: number;
  setFillRGBColor: number;
  setFillGray: number;
  setFillCMYKColor: number;
}

export const TEXT_OPS: TextOps = {
  showText: 44,
  showSpacedText: 45,
  nextLineShowText: 46,
  nextLineSetSpacingShowText: 47,
  setTextRenderingMode: 38,
  setFillRGBColor: 59,
  setFillGray: 57,
  setFillCMYKColor: 61,
};

export interface HiddenTextFinding {
  page: number;
  category: "invisible-text" | "white-text" | "off-page-text";
  /** Number of show-text operations or text items involved. */
  hits: number;
  detail: string;
}

export interface StructuralPrivacy {
  metadataFields: Array<{ key: string; value: string }>;
  hasXmpMetadata: boolean;
  embeddedFileCount: number;
  autoScriptActions: string[];
  hasXfa: boolean;
  signed: boolean;
}

export interface PrivacyScanReport {
  fileName: string;
  pageCount: number;
  hiddenText: HiddenTextFinding[];
  structural: StructuralPrivacy;
  /** 0-100; 100 means no hidden content and a clean privacy surface. */
  score: number;
  summary: string[];
}

/** True when an RGB fill is (near) white - the classic "hidden text" colour. */
export function isNearWhite(rgb: [number, number, number]): boolean {
  return rgb[0] >= 0.95 && rgb[1] >= 0.95 && rgb[2] >= 0.95;
}

/**
 * Read the current fill colour from a pdf.js operator argument list.
 * pdf.js 6.5 passes colour operators as a single CSS hex string
 * (e.g. ["#ffffff"]); older builds passed three numbers. Both are accepted.
 */
export function parseFillColor(
  args: unknown[] | undefined,
): [number, number, number] | null {
  if (!args || args.length === 0) return null;
  if (args.length === 1) {
    const value = args[0];
    if (typeof value === "string" && value.startsWith("#")) {
      const hex = value.slice(1);
      const expanded =
        hex.length === 3
          ? hex
              .split("")
              .map((char) => char + char)
              .join("")
          : hex;
      if (expanded.length !== 6) return null;
      const number = Number.parseInt(expanded, 16);
      if (Number.isNaN(number)) return null;
      return [
        ((number >> 16) & 0xff) / 255,
        ((number >> 8) & 0xff) / 255,
        (number & 0xff) / 255,
      ];
    }
    if (Array.isArray(value) && value.length >= 3) {
      return [Number(value[0]), Number(value[1]), Number(value[2])];
    }
    return null;
  }
  if (args.length >= 3) {
    return [Number(args[0]), Number(args[1]), Number(args[2])];
  }
  return null;
}

/** True when a text transform position lies outside the page view box. */
export function isOffPage(transform: number[], view: number[]): boolean {
  // transform: [a, b, c, d, e, f]; view: [x0, y0, x1, y1] in PDF coords.
  if (transform.length < 6 || view.length < 4) return false;
  const x = transform[4];
  const y = transform[5];
  const margin = 2;
  return (
    x < view[0] - margin ||
    y < view[1] - margin ||
    x > view[2] + margin ||
    y > view[3] + margin
  );
}

interface WalkState {
  renderMode: number;
  fillRgb: [number, number, number];
}

/**
 * Walk one page's operator list and report hidden-text findings.
 *
 * @param fnArray operator function codes (from pdf.js getOperatorList)
 * @param argsArray operator arguments aligned with fnArray
 * @param view page view box [x0, y0, x1, y1]
 */
export function scanPageHiddenText(
  page: number,
  fnArray: ArrayLike<number>,
  argsArray: ArrayLike<unknown>,
  _view: number[],
  ops: TextOps = TEXT_OPS,
): HiddenTextFinding[] {
  const findings: HiddenTextFinding[] = [];
  const state: WalkState = { renderMode: 0, fillRgb: [0, 0, 0] };
  let invisibleHits = 0;
  let whiteHits = 0;
  let offPageHits = 0;

  const isShowText = (op: number) =>
    op === ops.showText ||
    op === ops.showSpacedText ||
    op === ops.nextLineShowText ||
    op === ops.nextLineSetSpacingShowText;

  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i];
    const args = argsArray[i] as unknown[] | undefined;
    if (op === ops.setTextRenderingMode && args && args.length > 0) {
      state.renderMode = Number(args[0]) || 0;
    } else if (op === ops.setFillRGBColor) {
      const color = parseFillColor(args);
      if (color) state.fillRgb = color;
    } else if (op === ops.setFillGray) {
      const color = parseFillColor(args);
      if (color) state.fillRgb = color;
    } else if (isShowText(op)) {
      if (state.renderMode === 3) invisibleHits++;
      else if (isNearWhite(state.fillRgb)) whiteHits++;
    }
  }
  // Off-page text is detected from the text layer in the UI wrapper; the
  // operator walk alone cannot know the final page box for every matrix.
  void offPageHits;

  if (invisibleHits > 0) {
    findings.push({
      page,
      category: "invisible-text",
      hits: invisibleHits,
      detail:
        "Text drawn in render mode 3 (invisible). Viewers do not display it, but it remains selectable and extractable - a common way to hide watermarks, comments or tracked changes.",
    });
  }
  if (whiteHits > 0) {
    findings.push({
      page,
      category: "white-text",
      hits: whiteHits,
      detail:
        "Text drawn with a white (or near-white) fill. On a white page it is unseen but still present in the file and in copy/paste.",
    });
  }
  return findings;
}

/** Detect off-page text items from the pdf.js text layer. */
export function findOffPageTextItems(
  page: number,
  textItems: Array<{ transform: number[] }>,
  view: number[],
): HiddenTextFinding | null {
  let hits = 0;
  for (const item of textItems) {
    if (isOffPage(item.transform, view)) hits++;
  }
  if (hits === 0) return null;
  return {
    page,
    category: "off-page-text",
    hits,
    detail:
      "Text positioned outside the visible page area. It does not show when reading, but extraction tools and search still find it.",
  };
}

function _isAutoActionDict(dict: PDFDict): boolean {
  const actionType = dict.lookupMaybe(PDFName.of("S"), PDFName);
  if (!actionType) return false;
  const value = actionType.asString();
  return value === "/JavaScript" || value === "/Launch" || value === "/SubmitForm";
}

export async function scanStructuralPrivacy(
  bytes: Uint8Array,
): Promise<StructuralPrivacy> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
  } catch {
    return {
      metadataFields: [],
      hasXmpMetadata: false,
      embeddedFileCount: 0,
      autoScriptActions: [],
      hasXfa: false,
      signed: false,
    };
  }

  const metadataFields: Array<{ key: string; value: string }> = [];
  const infoRef = doc.context.trailerInfo?.Info;
  if (infoRef instanceof PDFRef) {
    const info = doc.context.lookupMaybe(infoRef, PDFDict);
    if (info) {
      for (const [key, value] of info.entries()) {
        let decoded: string | null = null;
        try {
          const hex = doc.context.lookup(value);
          if (hex instanceof Object && "decodeText" in hex) {
            decoded = (hex as { decodeText: () => string }).decodeText();
          }
        } catch {
          decoded = null;
        }
        if (decoded) {
          metadataFields.push({ key: key.asString().replace(/^\//, ""), value: decoded });
        }
      }
    }
  }

  const autoScriptActions: string[] = [];
  const openAction = doc.catalog.lookup(PDFName.of("OpenAction"));
  if (openAction instanceof PDFDict && _isAutoActionDict(openAction)) {
    const actionType = openAction.lookupMaybe(PDFName.of("S"), PDFName);
    autoScriptActions.push(`OpenAction ${actionType?.asString() ?? ""}`.trim());
  }
  const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  if (names && names.has(PDFName.of("JavaScript"))) {
    autoScriptActions.push("Document JavaScript name tree");
  }

  let embeddedFileCount = 0;
  if (names && names.has(PDFName.of("EmbeddedFiles"))) {
    const tree = names.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict)
      ?.lookupMaybe(PDFName.of("Names"), PDFArray);
    if (tree) embeddedFileCount = Math.floor(tree.size() / 2);
  }

  let hasXfa = false;
  const acroForm = doc.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict);
  if (acroForm && acroForm.has(PDFName.of("XFA"))) hasXfa = true;

  let signed = false;
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = annots.lookup(i);
      let dict: PDFDict | undefined;
      if (annot instanceof PDFDict) dict = annot;
      else if (annot instanceof PDFRef) {
        dict = doc.context.lookupMaybe(annot, PDFDict) ?? undefined;
      }
      if (dict && dict.lookupMaybe(PDFName.of("FT"), PDFName)?.asString() === "/Sig") {
        signed = true;
      }
    }
  }

  return {
    metadataFields,
    hasXmpMetadata: doc.catalog.has(PDFName.of("Metadata")),
    embeddedFileCount,
    autoScriptActions,
    hasXfa,
    signed,
  };
}

export function computePrivacyScore(
  hiddenText: HiddenTextFinding[],
  structural: StructuralPrivacy,
): number {
  let score = 100;
  for (const finding of hiddenText) {
    score -= finding.category === "invisible-text" ? 20 : 12;
  }
  score -= Math.min(15, structural.metadataFields.length * 3);
  if (structural.hasXmpMetadata) score -= 5;
  if (structural.embeddedFileCount > 0) score -= 10;
  score -= structural.autoScriptActions.length * 20;
  if (structural.hasXfa) score -= 5;
  return Math.max(0, score);
}

export async function buildPrivacyReport(
  fileName: string,
  bytes: Uint8Array,
  hiddenText: HiddenTextFinding[],
  pageCount: number,
): Promise<PrivacyScanReport> {
  const structural = await scanStructuralPrivacy(bytes);
  const score = computePrivacyScore(hiddenText, structural);
  const summary: string[] = [];
  const invisible = hiddenText.filter((f) => f.category === "invisible-text");
  const white = hiddenText.filter((f) => f.category === "white-text");
  const offPage = hiddenText.filter((f) => f.category === "off-page-text");
  if (invisible.length) summary.push(`${invisible.length} page(s) contain invisible text`);
  if (white.length) summary.push(`${white.length} page(s) contain white text`);
  if (offPage.length) summary.push(`${offPage.length} page(s) contain off-page text`);
  if (structural.metadataFields.length) {
    summary.push(`${structural.metadataFields.length} metadata field(s) reveal document history`);
  }
  if (structural.embeddedFileCount) {
    summary.push(`${structural.embeddedFileCount} embedded attachment(s) travel with the file`);
  }
  if (structural.autoScriptActions.length) {
    summary.push(`${structural.autoScriptActions.length} auto-script location(s) execute on open`);
  }
  if (summary.length === 0) summary.push("No hidden content or privacy leaks found");
  return { fileName, pageCount, hiddenText, structural, score, summary };
}
