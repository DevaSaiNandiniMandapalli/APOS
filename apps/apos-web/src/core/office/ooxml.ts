/**
 * Shared OOXML (Office Open XML) primitives for the browser-side Office
 * renderers.
 *
 * Security model:
 * - The source is a ZIP container parsed with fflate. Decompressed size is
 *   capped to reject archive bombs.
 * - Parts are parsed with DOMParser in "application/xml" mode, which never
 *   executes scripts or resolves external entities.
 * - Only PNG and JPEG media are embedded into PDFs; other formats are
 *   reported as warnings and skipped, never fetched or executed.
 */
import { unzip } from "fflate";
import { ConversionError } from "@/core/conversion/conversion-errors";

/** Total decompressed budget for one Office ZIP container. */
const MAX_DECOMPRESSED_BYTES = 400 * 1024 * 1024;

export type OfficeZip = Map<string, Uint8Array>;

/** Unzip an Office container with a hard cap on decompressed size. */
export async function unzipOffice(data: Uint8Array): Promise<OfficeZip> {
  const raw = await new Promise<Record<string, Uint8Array>>(
    (resolve, reject) => {
      unzip(data, (error, output) => {
        if (error) {
          reject(
            new ConversionError(
              "invalid-signature",
              "This file is not a valid Office ZIP container.",
              error.message,
            ),
          );
          return;
        }
        resolve(output);
      });
    },
  );
  const entries: OfficeZip = new Map();
  let total = 0;
  for (const [path, bytes] of Object.entries(raw)) {
    total += bytes.byteLength;
    if (total > MAX_DECOMPRESSED_BYTES) {
      throw new ConversionError(
        "document-too-large",
        "The document decompresses to more than 400 MB and was rejected.",
      );
    }
    entries.set(path, bytes);
  }
  return entries;
}

/**
 * Relationship-namespace attributes (r:id, r:embed, …) are rewritten to a
 * collision-proof "data-r-*" form before parsing: some DOM implementations
 * drop a prefixed attribute when an unprefixed attribute with the same
 * local name exists on the same element (p:sldId carries both id and
 * r:id). The rewrite is deterministic across browsers and test DOMs.
 */
const REL_ATTRIBUTE_NAMES =
  "id|embed|link|href|pict|dm|lo|qs|cs|lg|dr|embedAs|svgBlip";
const REL_ATTRIBUTE_RE = new RegExp(
  `(\\s)r:(${REL_ATTRIBUTE_NAMES})=`,
  "g",
);

/**
 * Parse one XML part and return its root element. Missing or malformed
 * parts are hard errors unless optional.
 */
export function parseXmlPart(
  entries: OfficeZip,
  part: string,
  { optional = false }: { optional?: boolean } = {},
): Element | null {
  const bytes = entries.get(part);
  if (!bytes) {
    if (optional) return null;
    throw new ConversionError(
      "invalid-signature",
      `The document is missing the required part "${part}".`,
    );
  }
  const raw = new TextDecoder("utf-8").decode(bytes);
  const text = raw.replace(REL_ATTRIBUTE_RE, "$1data-r-$2=");
  const document_ = new DOMParser().parseFromString(text, "application/xml");
  if (document_.getElementsByTagName("parsererror").length > 0) {
    if (optional) return null;
    throw new ConversionError(
      "office-render-failed",
      `The document part "${part}" could not be parsed as XML.`,
    );
  }
  return document_.documentElement;
}

/** First direct child element whose local name matches (namespace-free). */
export function child(
  element: Element | Document | null | undefined,
  local: string,
): Element | null {
  if (!element) return null;
  for (const node of Array.from(element.children)) {
    if (node.localName === local) return node;
  }
  return null;
}

/** All direct child elements whose local name matches. */
export function childAll(
  element: Element | Document | null | undefined,
  local: string,
): Element[] {
  if (!element) return [];
  return Array.from(element.children).filter(
    (node) => node.localName === local,
  );
}

/** All descendant elements whose local name matches, in document order. */
export function descendants(
  element: Element | Document,
  local: string,
): Element[] {
  const results: Element[] = [];
  const visit = (node: Element): void => {
    for (const childNode of Array.from(node.children)) {
      const name = childNode.localName;
      if (name === local || name.endsWith(`:${local}`)) {
        results.push(childNode);
      }
      visit(childNode);
    }
  };
  visit(element as Element);
  return results;
}

/** First descendant element whose local name matches. */
export function descendant(
  element: Element | Document | null | undefined,
  local: string,
): Element | null {
  if (!element) return null;
  return descendants(element, local)[0] ?? null;
}

/** Attribute value matched by local name (namespace prefix agnostic). */
export function attr(
  element: Element | null | undefined,
  local: string,
): string | null {
  if (!element) return null;
  for (const attribute of Array.from(element.attributes)) {
    // Browsers split prefixed names into localName; some DOM
    // implementations keep the full "prefix:local" form, so match both.
    const name = attribute.localName ?? attribute.name;
    if (name === local || name.endsWith(`:${local}`)) return attribute.value;
  }
  return null;
}

/**
 * Value of a relationship attribute (r:id, r:embed, r:link). Plain,
 * unprefixed attributes of the same local name (for example p:sldId's
 * own id) must not match, so only the qualified "r:" form — stored as
 * "data-r-*" by parseXmlPart — is accepted.
 */
export function relAttr(
  element: Element | null | undefined,
  local: string,
): string | null {
  if (!element) return null;
  const candidates = [`data-r-${local}`, `r:${local}`];
  for (const attribute of Array.from(element.attributes)) {
    if (candidates.includes(attribute.name)) return attribute.value;
  }
  return null;
}

/** Integer attribute with a fallback. */
export function intAttr(
  element: Element | null | undefined,
  local: string,
  fallback: number,
): number {
  const value = attr(element, local);
  if (value === null) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const EMU_PER_PT = 12700;
export const TWIPS_PER_PT = 20;

export function emuToPt(emu: number): number {
  return emu / EMU_PER_PT;
}

export function twipsToPt(twips: number): number {
  return twips / TWIPS_PER_PT;
}

/** OOXML boolean attribute: absent, "1", "true" are true; "0"/"false" false. */
export function boolAttr(
  element: Element | null | undefined,
  local: string,
  fallback = false,
): boolean {
  if (!element) return fallback;
  const value = attr(element, local);
  if (value === null) return fallback;
  return value !== "0" && value !== "false" && value !== "off";
}

/**
 * Parse a .rels part into a map of relationship id → target, exactly as
 * written (relative targets are resolved with resolvePartPath).
 */
export function parseRelationships(
  entries: OfficeZip,
  relsPart: string,
): Map<string, string> {
  const map = new Map<string, string>();
  const document_ = parseXmlPart(entries, relsPart, { optional: true });
  if (!document_) return map;
  for (const relationship of descendants(document_, "Relationship")) {
    const id = attr(relationship, "Id");
    const target = attr(relationship, "Target");
    if (id && target) map.set(id, target);
  }
  return map;
}

/** Resolve a relationship target against the part that references it. */
export function resolvePartPath(basePart: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const baseDirectory = basePart.split("/").slice(0, -1);
  const output = [...baseDirectory];
  for (const segment of target.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") output.pop();
    else output.push(segment);
  }
  return output.join("/");
}

export type ImageKind = "png" | "jpeg";

/** Sniff a media part as PNG or JPEG; anything else is unsupported. */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return "jpeg";
  }
  return null;
}

/** Base64-encode bytes for a data URL (chunked to avoid call-stack limits). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(index, index + chunkSize),
    );
  }
  return btoa(binary);
}

/** A media part converted into a pdfmake-embeddable data URL. */
export interface EmbeddedImage {
  dataUrl: string;
  kind: ImageKind;
  pixelWidth: number;
  pixelHeight: number;
}

/**
 * Convert a media part into a data URL. Returns null for unsupported
 * formats (WMF/EMF/TIFF…); the caller reports a warning instead of
 * attempting conversion.
 */
export function embedImage(bytes: Uint8Array): EmbeddedImage | null {
  const kind = sniffImage(bytes);
  if (!kind) return null;
  const dimensions = imagePixelSize(bytes, kind);
  return {
    dataUrl: `data:image/${kind};base64,${bytesToBase64(bytes)}`,
    kind,
    pixelWidth: dimensions.width,
    pixelHeight: dimensions.height,
  };
}

/** Read pixel dimensions from PNG IHDR or JPEG SOF markers. */
export function imagePixelSize(
  bytes: Uint8Array,
  kind: ImageKind,
): { width: number; height: number } {
  if (kind === "png" && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (kind === "jpeg") {
    // Walk JPEG segments for an SOF0/1/2 frame header.
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      const isStart = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isStart) {
        const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
        const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
        return { width, height };
      }
      const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
      offset += 2 + length;
    }
  }
  return { width: 0, height: 0 };
}

/**
 * Format an Excel date serial (1900 date system) as a string. The Lotus
 * 1900 leap-year bug is compensated with the standard 25569 offset.
 */
export function excelSerialToString(serial: number): string {
  if (!Number.isFinite(serial)) return String(serial);
  // Serials below 61 sit inside the fake 1900-02-29 the Lotus/Excel
  // 1900 date system contains; they need a one-day tighter offset.
  const offset = serial < 61 ? 25568 : 25569;
  const milliseconds = Math.round((serial - offset) * 86400 * 1000);
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) return String(serial);
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  const day = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  const timeFraction = serial - Math.floor(serial);
  if (timeFraction < 1 / 86400 / 2) return day;
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = date.getUTCSeconds();
  return `${day} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Characters the bundled PDF fonts cannot draw. Emoji and pictographs are
 * removed (with a warning) instead of printed as missing-glyph boxes.
 */
const UNSUPPORTED_GLYPHS =
  /[\u{1F000}-\u{1FAFF}\u{1FB00}-\u{1FBFF}\u{FE00}-\u{FE0F}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu;

/** Remove glyphs the bundled fonts cannot draw; report how many. */
export function sanitizePdfText(text: string): { text: string; removed: number } {
  const matches = text.match(UNSUPPORTED_GLYPHS);
  return {
    text: text.replace(UNSUPPORTED_GLYPHS, ""),
    removed: matches ? matches.length : 0,
  };
}

/** Replace tabs with fixed spaces (PDF text runs have no tab stops). */
export function expandTabs(text: string): string {
  return text.replace(/\t/g, "    ");
}
