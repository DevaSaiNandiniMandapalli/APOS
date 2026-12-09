/**
 * Shared read-only PDF introspection used by Document Doctor and File DNA.
 *
 * Everything here only reads the loaded pdf-lib document - no mutation -
 * and reports what is actually present instead of guessing.
 */

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef } from "pdf-lib";

export interface FontInfo {
  name: string;
  embedded: boolean;
}

export interface FontsReport {
  total: number;
  embedded: number;
  unembedded: FontInfo[];
}

export interface ImageInfo {
  width: number | null;
  height: number | null;
  nested: boolean;
}

export interface ImagesReport {
  count: number;
  oversized: number;
  items: ImageInfo[];
}

const OVERSIZED_IMAGE_MEGAPIXELS = 20;
const MAX_XOBJECT_DEPTH = 6;
const MAX_IMAGE_ITEMS = 500;

function _xobjectDict(resolved: unknown): PDFDict | undefined {
  // Image and Form XObjects are streams: their attributes live in the
  // stream's dictionary, not on the object itself.
  if (resolved instanceof PDFDict) return resolved;
  if (resolved && typeof resolved === "object" && "dict" in resolved) {
    const dict = (resolved as { dict?: unknown }).dict;
    if (dict instanceof PDFDict) return dict;
  }
  return undefined;
}

export function lookupDict(container: PDFDict, key: PDFName): PDFDict | undefined {
  return container.lookupMaybe(key, PDFDict) ?? undefined;
}

/**
 * Collect every font referenced by any page's resources, de-duplicated by
 * base name and embedded status.
 */
export function collectFonts(doc: PDFDocument): FontsReport {
  const byKey = new Map<string, FontInfo>();
  let total = 0;
  for (const page of doc.getPages()) {
    const resources = page.node.Resources?.();
    const fonts = resources?.lookupMaybe(PDFName.of("Font"), PDFDict);
    if (!fonts) continue;
    for (const [name, value] of fonts.entries()) {
      total++;
      let fontDict: PDFDict | undefined;
      if (value instanceof PDFRef) {
        fontDict = doc.context.lookupMaybe(value, PDFDict) ?? undefined;
      } else if (value instanceof PDFDict) {
        fontDict = value;
      }
      if (!fontDict) continue;
      // Type0 (composite) fonts keep their descriptor on the descendant.
      let descriptor = lookupDict(fontDict, PDFName.of("FontDescriptor"));
      if (!descriptor) {
        const descendants = fontDict.lookupMaybe(PDFName.of("DescendantFonts"), PDFArray);
        if (descendants && descendants.size() > 0) {
          const first = descendants.lookup(0);
          let descendantDict: PDFDict | undefined;
          if (first instanceof PDFDict) descendantDict = first;
          else if (first instanceof PDFRef) {
            descendantDict = doc.context.lookupMaybe(first, PDFDict) ?? undefined;
          }
          if (descendantDict) {
            descriptor = lookupDict(descendantDict, PDFName.of("FontDescriptor"));
          }
        }
      }
      const embedded = descriptor
        ? descriptor.has(PDFName.of("FontFile")) ||
          descriptor.has(PDFName.of("FontFile2")) ||
          descriptor.has(PDFName.of("FontFile3"))
        : false;
      const baseFont = fontDict.lookupMaybe(PDFName.of("BaseFont"), PDFName);
      const label = baseFont?.asString()
        ? baseFont.asString().replace(/^\//, "")
        : `unnamed font at ${name.asString()}`;
      const key = `${label}::${embedded}`;
      if (!byKey.has(key)) byKey.set(key, { name: label, embedded });
    }
  }
  const all = [...byKey.values()];
  return {
    total,
    embedded: all.filter((font) => font.embedded).length,
    unembedded: all.filter((font) => !font.embedded),
  };
}

function _scanXObjects(
  xobjects: PDFDict,
  context: PDFDocument["context"],
  report: ImagesReport,
  visited: Set<string>,
  depth: number,
  nested: boolean,
): void {
  if (depth > MAX_XOBJECT_DEPTH) return;
  for (const [, value] of xobjects.entries()) {
    let stream: PDFDict | undefined;
    if (value instanceof PDFRef) {
      // Track visited indirect objects so self-referencing structures
      // cannot loop the scan.
      const visitedKey = String(value.objectNumber);
      if (visited.has(visitedKey)) continue;
      visited.add(visitedKey);
      stream = _xobjectDict(context.lookup(value));
    } else {
      stream = _xobjectDict(value);
    }
    if (!stream) continue;
    const subtype = stream.lookupMaybe(PDFName.of("Subtype"), PDFName);
    if (!subtype) continue;
    if (subtype.asString() === "/Image") {
      report.count++;
      const width = stream.lookupMaybe(PDFName.of("Width"), PDFNumber);
      const height = stream.lookupMaybe(PDFName.of("Height"), PDFNumber);
      const w = width ? width.asNumber() : null;
      const h = height ? height.asNumber() : null;
      if (w !== null && h !== null && (w * h) / 1_000_000 > OVERSIZED_IMAGE_MEGAPIXELS) {
        report.oversized++;
      }
      if (report.items.length < MAX_IMAGE_ITEMS) {
        report.items.push({ width: w, height: h, nested });
      }
    } else if (subtype.asString() === "/Form") {
      // Images often live inside Form XObjects, one level deeper.
      const formResources = stream.lookupMaybe(PDFName.of("Resources"), PDFDict);
      const nestedXObjects = formResources?.lookupMaybe(PDFName.of("XObject"), PDFDict);
      if (nestedXObjects) {
        _scanXObjects(nestedXObjects, context, report, visited, depth + 1, true);
      }
    }
  }
}

/**
 * Count images at page level and inside nested Form XObjects.
 */
export function collectImages(doc: PDFDocument): ImagesReport {
  const report: ImagesReport = { count: 0, oversized: 0, items: [] };
  for (const page of doc.getPages()) {
    const resources = page.node.Resources?.();
    if (!resources) continue;
    const xobjects = lookupDict(resources, PDFName.of("XObject"));
    if (!xobjects) continue;
    _scanXObjects(xobjects, doc.context, report, new Set(), 0, false);
  }
  return report;
}
