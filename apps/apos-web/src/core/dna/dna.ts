/**
 * APOS File DNA - deep structure fingerprint for PDF files.
 *
 * Produces a shareable, honest inventory of what a PDF is actually made
 * of: identity hash, page geometry, fonts, images, annotations, links,
 * forms, attachments and revision markers. Read-only; nothing is mutated.
 */

import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFString,
} from "pdf-lib";
import { collectFonts, collectImages, lookupDict } from "@/core/pdf/introspect";
import { parsePdfDate } from "@/core/timeline/timeline";

export interface DnaPageGeometry {
  pageCount: number;
  sizeHistogram: Array<{ size: string; count: number }>;
  rotations: Array<{ degrees: number; count: number }>;
}

export interface DnaLinks {
  total: number;
  external: number;
  internal: number;
  other: number;
}

export interface DnaReport {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  pdfVersion: string | null;
  headerOk: boolean;
  eofOk: boolean;
  objectCount: number;
  incrementalUpdates: number;
  encrypted: boolean;
  pageGeometry: DnaPageGeometry;
  fonts: { total: number; embedded: number; unembedded: string[] };
  images: { count: number; oversized: number; largest: { width: number; height: number } | null };
  annotations: Array<{ subtype: string; count: number }>;
  links: DnaLinks;
  form: { hasAcroForm: boolean; fieldCount: number; hasXfa: boolean };
  attachments: number;
  metadata: {
    title: string | null;
    author: string | null;
    producer: string | null;
    creator: string | null;
    creationDate: string | null;
    modDate: string | null;
  };
}

const _MAX_SCAN_BYTES_FOR_MARKERS = 192 * 1024 * 1024;

function _asciiSequence(needle: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < needle.length; i++) codes.push(needle.charCodeAt(i));
  return codes;
}

function _countOccurrences(bytes: Uint8Array, needle: string): number {
  const seq = _asciiSequence(needle);
  const last = bytes.length - seq.length;
  let count = 0;
  for (let i = 0; i <= last; i++) {
    let matched = true;
    for (let j = 0; j < seq.length; j++) {
      if (bytes[i + j] !== seq[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      count++;
      i += seq.length - 1;
    }
  }
  return count;
}

async function _sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function _formatPageSize(width: number, height: number): string {
  const round = (value: number) => Math.round(value * 10) / 10;
  return `${round(width)} x ${round(height)} pt`;
}

function _decodeInfoValue(value: unknown): string | null {
  if (value instanceof PDFHexString || value instanceof PDFString) {
    try {
      return value.decodeText();
    } catch {
      return null;
    }
  }
  if (value instanceof PDFName) {
    return value.asString().replace(/^\//, "") || null;
  }
  return null;
}

function _collectLinksAndAnnotations(
  doc: PDFDocument,
): { annotations: DnaReport["annotations"]; links: DnaLinks } {
  const subtypeCounts = new Map<string, number>();
  const links: DnaLinks = { total: 0, external: 0, internal: 0, other: 0 };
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
      if (!dict) continue;
      const subtype = dict.lookupMaybe(PDFName.of("Subtype"), PDFName);
      const label = subtype ? subtype.asString().replace(/^\//, "") : "Unknown";
      subtypeCounts.set(label, (subtypeCounts.get(label) ?? 0) + 1);
      if (label === "Link") {
        links.total++;
        const action = dict.lookupMaybe(PDFName.of("A"), PDFDict);
        const actionType = action?.lookupMaybe(PDFName.of("S"), PDFName);
        const dest = dict.lookup(PDFName.of("Dest"));
        if (actionType?.asString() === "/URI") links.external++;
        else if (actionType?.asString() === "/GoTo" || dest) links.internal++;
        else links.other++;
      }
    }
  }
  const annotations = [...subtypeCounts.entries()]
    .map(([subtype, count]) => ({ subtype, count }))
    .sort((a, b) => b.count - a.count);
  return { annotations, links };
}

function _collectMetadata(doc: PDFDocument): DnaReport["metadata"] {
  const infoRef = doc.context.trailerInfo?.Info;
  let info: PDFDict | undefined;
  if (infoRef instanceof PDFRef) {
    info = doc.context.lookupMaybe(infoRef, PDFDict) ?? undefined;
  }
  const pick = (key: string): string | null => {
    if (!info) return null;
    return _decodeInfoValue(info.lookup(PDFName.of(key)));
  };
  return {
    title: pick("Title"),
    author: pick("Author"),
    producer: pick("Producer"),
    creator: pick("Creator"),
    creationDate: parsePdfDate(pick("CreationDate")),
    modDate: parsePdfDate(pick("ModDate")),
  };
}

export async function analyzeFileDna(
  fileName: string,
  bytes: Uint8Array,
): Promise<DnaReport> {
  const sha256 = await _sha256Hex(bytes);

  const headerOk = bytes.length >= 5 &&
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  let pdfVersion: string | null = null;
  if (headerOk) {
    let versionEnd = 5;
    while (versionEnd < Math.min(bytes.length, 16)) {
      const code = bytes[versionEnd];
      if (!((code >= 0x30 && code <= 0x39) || code === 0x2e)) break;
      versionEnd++;
    }
    pdfVersion = String.fromCharCode(...bytes.slice(5, versionEnd));
  }
  const eofOk = bytes.length > 0 && _containsNearEnd(bytes, "%%EOF", 4096);
  const incrementalUpdates = bytes.length <= _MAX_SCAN_BYTES_FOR_MARKERS
    ? Math.max(0, _countOccurrences(bytes, "%%EOF") - 1)
    : 0;

  // Load leniently for structure; encrypted files are still fingerprinted
  // structurally, marked encrypted, and never decoded.
  let doc: PDFDocument | null = null;
  let encrypted = false;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
  } catch {
    try {
      doc = await PDFDocument.load(bytes, {
        ignoreEncryption: true,
        updateMetadata: false,
        throwOnInvalidObject: false,
      });
      encrypted = true;
    } catch {
      doc = null;
    }
  }

  const emptyGeometry: DnaPageGeometry = {
    pageCount: 0,
    sizeHistogram: [],
    rotations: [],
  };
  const emptyLinks = {
    annotations: [] as Array<{ subtype: string; count: number }>,
    links: { total: 0, external: 0, internal: 0, other: 0 } as DnaLinks,
  };

  if (!doc) {
    return {
      fileName,
      sizeBytes: bytes.length,
      sha256,
      pdfVersion,
      headerOk,
      eofOk,
      objectCount: 0,
      incrementalUpdates,
      encrypted,
      pageGeometry: emptyGeometry,
      fonts: { total: 0, embedded: 0, unembedded: [] },
      images: { count: 0, oversized: 0, largest: null },
      annotations: emptyLinks.annotations,
      links: emptyLinks.links,
      form: { hasAcroForm: false, fieldCount: 0, hasXfa: false },
      attachments: 0,
      metadata: {
        title: null,
        author: null,
        producer: null,
        creator: null,
        creationDate: null,
        modDate: null,
      },
    };
  }

  // Page geometry
  const sizes = new Map<string, number>();
  const rotations = new Map<number, number>();
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const label = _formatPageSize(width, height);
    sizes.set(label, (sizes.get(label) ?? 0) + 1);
    const rotation = page.getRotation().angle;
    rotations.set(rotation, (rotations.get(rotation) ?? 0) + 1);
  }
  const pageGeometry: DnaPageGeometry = {
    pageCount: doc.getPageCount(),
    sizeHistogram: [...sizes.entries()]
      .map(([size, count]) => ({ size, count }))
      .sort((a, b) => b.count - a.count),
    rotations: [...rotations.entries()]
      .map(([degrees, count]) => ({ degrees, count }))
      .sort((a, b) => a.degrees - b.degrees),
  };

  // Fonts and images via the shared introspection module
  const fontsReport = collectFonts(doc);
  const imagesReport = collectImages(doc);
  let largest: { width: number; height: number } | null = null;
  for (const image of imagesReport.items) {
    if (image.width && image.height) {
      if (!largest || image.width * image.height > largest.width * largest.height) {
        largest = { width: image.width, height: image.height };
      }
    }
  }

  const { annotations, links } = _collectLinksAndAnnotations(doc);

  // Forms and attachments
  const acroForm = lookupDict(doc.catalog, PDFName.of("AcroForm"));
  let fieldCount = 0;
  if (acroForm) {
    const fields = acroForm.lookupMaybe(PDFName.of("Fields"), PDFArray);
    fieldCount = fields ? fields.size() : 0;
  }
  const names = lookupDict(doc.catalog, PDFName.of("Names"));
  let attachments = 0;
  if (names) {
    const embeddedFiles = names.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
    if (embeddedFiles) {
      const tree = embeddedFiles.lookupMaybe(PDFName.of("Names"), PDFArray);
      if (tree) attachments = Math.floor(tree.size() / 2);
    }
  }

  let objectCount = 0;
  for (const entry of doc.context.enumerateIndirectObjects()) {
    void entry;
    objectCount++;
  }

  return {
    fileName,
    sizeBytes: bytes.length,
    sha256,
    pdfVersion,
    headerOk,
    eofOk,
    objectCount,
    incrementalUpdates,
    encrypted,
    pageGeometry,
    fonts: {
      total: fontsReport.total,
      embedded: fontsReport.embedded,
      unembedded: fontsReport.unembedded.map((font) => font.name),
    },
    images: { count: imagesReport.count, oversized: imagesReport.oversized, largest },
    annotations,
    links,
    form: {
      hasAcroForm: acroForm !== undefined,
      fieldCount,
      hasXfa: acroForm ? acroForm.has(PDFName.of("XFA")) : false,
    },
    attachments,
    metadata: _collectMetadata(doc),
  };
}

function _containsNearEnd(bytes: Uint8Array, needle: string, window: number): boolean {
  const start = Math.max(0, bytes.length - window);
  const seq = _asciiSequence(needle);
  const last = bytes.length - seq.length;
  for (let i = start; i <= last; i++) {
    let matched = true;
    for (let j = 0; j < seq.length; j++) {
      if (bytes[i + j] !== seq[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}
