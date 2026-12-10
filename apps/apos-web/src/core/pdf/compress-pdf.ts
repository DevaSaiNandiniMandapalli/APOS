import { deflateSync, unzlibSync } from "fflate";
import {
  PDFDocument,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFArray,
  type PDFObject,
} from "pdf-lib";
import { loadPdfDocument } from "./pdf-loader";
import { ProcessingError } from "../engine/processing-errors";
import { PROCESSING_LIMITS, formatBytes } from "../engine/processing-limits";
import { progressPercent } from "../engine/processing-progress";
import { safeOutputName } from "../files/file-naming";
import type {
  ProcessingResult,
  ProgressListener,
} from "../engine/engine-adapter";
import type { PdfBytesInput } from "./pdf-processor";

export type CompressionMode = "low" | "balanced" | "high";

export interface CompressionOptions {
  mode: CompressionMode;
}

export const COMPRESSION_MODES: Record<
  CompressionMode,
  {
    label: string;
    description: string;
    quality: number;
    maxDimension: number;
    minBytes: number;
    minPixels: number;
    optimizeImages: boolean;
  }
> = {
  low: {
    label: "Less compression",
    description:
      "High quality. Lossless structural cleanup first; sizeable photos are re-encoded only at near-lossless quality (0.95), and stronger passes run automatically if the 10% reduction target needs them.",
    quality: 0.95,
    maxDimension: 3000,
    minBytes: 96 * 1024,
    minPixels: 300_000,
    optimizeImages: true,
  },
  balanced: {
    label: "Recommended compression",
    description:
      "Good quality, good compression. Sizeable JPEG and lossless images are re-encoded at quality 0.82; photos above 2200 px are downscaled. Text, fonts and forms are never touched.",
    quality: 0.82,
    maxDimension: 2200,
    minBytes: 64 * 1024,
    minPixels: 200_000,
    optimizeImages: true,
  },
  high: {
    label: "Extreme compression",
    description:
      "Less quality, high compression. Images above 24 KB are re-encoded at quality 0.65 and downscaled above 1500 px. Text and vector content stay intact.",
    quality: 0.65,
    maxDimension: 1500,
    minBytes: 24 * 1024,
    minPixels: 60_000,
    optimizeImages: true,
  },
};

/**
 * Internal escalation settings. "ultra" is never exposed in the UI; the
 * compressor only reaches it when the requested mode cannot reach the
 * promised reduction floor.
 */
type InternalMode = CompressionMode | "ultra";

const INTERNAL_SETTINGS: Record<
  InternalMode,
  (typeof COMPRESSION_MODES)[CompressionMode]
> = {
  ...COMPRESSION_MODES,
  ultra: {
    label: "Ultra compression",
    description:
      "Strongest pass: images above 12 KB are re-encoded at quality 0.5 and downscaled above 1200 px.",
    quality: 0.5,
    maxDimension: 1200,
    minBytes: 12 * 1024,
    minPixels: 40_000,
    optimizeImages: true,
  },
};

/** Minimum size reduction (%) the compressor promises before escalating. */
const REDUCTION_FLOOR_PERCENT = 10;

interface ImageCandidate {
  ref: PDFRef;
  dict: PDFDict;
  bytes: Uint8Array;
  width: number;
  height: number;
  /**
   * "jpeg" re-encodes an existing JPEG; "jpeg-chain" inflates a
   * zlib-wrapped JPEG ([/FlateDecode, /DCTDecode]) first; "flate" converts
   * lossless pixels to JPEG.
   */
  kind: "jpeg" | "jpeg-chain" | "flate";
  /** Chain Decode array [1 0 …]: channels are stored inverted. */
  invert: boolean;
  /** Flate images: 3 = DeviceRGB, 1 = DeviceGray. */
  components: number;
}

function pageCount(document: PDFDocument): number {
  const count = document.getPageCount();
  if (count === 0) {
    throw new ProcessingError("no-pages", "This PDF has no pages.");
  }
  if (count > PROCESSING_LIMITS.maxPagesPerFile) {
    throw new ProcessingError(
      "page-limit",
      `This PDF has ${count} pages. The limit is ${PROCESSING_LIMITS.maxPagesPerFile}.`,
    );
  }
  return count;
}

function hasAnyKey(dict: PDFDict, keys: string[]): boolean {
  return keys.some((key) => dict.has(PDFName.of(key)));
}

/**
 * Collect safe image candidates:
 * - DCTDecode (JPEG) DeviceRGB 8-bit images without soft masks or decode tricks.
 * - FlateDecode DeviceRGB/DeviceGray 8-bit images without predictors or masks.
 * Both are re-encoded through a canvas; anything with transparency masks,
 * decode arrays, or predictors is left untouched.
 */
export function collectImageCandidates(document: PDFDocument): ImageCandidate[] {
  const candidates: ImageCandidate[] = [];
  for (const [ref, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const dict = object.dict;
    const subtype = dict.lookupMaybe(PDFName.of("Subtype"), PDFName);
    if (subtype?.asString() !== "/Image") continue;

    const width = dict.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber();
    const height = dict.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber();
    if (!width || !height || width <= 0 || height <= 0) continue;

    const bits = dict.lookupMaybe(PDFName.of("BitsPerComponent"), PDFNumber);
    if (!bits || bits.asNumber() !== 8) continue;

    if (hasAnyKey(dict, ["SMask", "Mask", "ImageMask", "Alternates"])) {
      continue;
    }

    const colorSpace = dict.lookup(PDFName.of("ColorSpace"));
    const colorSpaceName =
      colorSpace instanceof PDFName ? colorSpace.asString() : null;

    const filterObj = dict.lookup(PDFName.of("Filter"));
    const filters =
      filterObj instanceof PDFArray
        ? filterObj
            .asArray()
            .map((entry) =>
              entry instanceof PDFName ? entry.asString() : null,
            )
        : filterObj instanceof PDFName
          ? [filterObj.asString()]
          : [];
    const contents = object.getContents();
    if (contents.length === 0) continue;

    // [/FlateDecode, /DCTDecode] chain: the JPEG bytes are zlib-wrapped.
    // Safe when the Flate stage has no Predictor and the Decode array is
    // absent or a uniform mapping (applied before re-encoding).
    if (
      filters.length === 2 &&
      filters[0] === "/FlateDecode" &&
      filters[1] === "/DCTDecode" &&
      (colorSpaceName === "/DeviceRGB" || colorSpaceName === "/DeviceGray")
    ) {
      const parms = dict.lookup(PDFName.of("DecodeParms"));
      if (parms instanceof PDFArray && parms.size() > 0) {
        const flateParms = dict.context.lookup(parms.get(0));
        const predictor =
          flateParms instanceof PDFDict
            ? flateParms.lookupMaybe(PDFName.of("Predictor"), PDFNumber)
                ?.asNumber() ?? 1
            : Number.POSITIVE_INFINITY;
        if (predictor > 1) continue;
      } else if (parms != null) {
        continue;
      }

      const decode = dict.lookup(PDFName.of("Decode"));
      let invert = false;
      if (decode != null) {
        if (!(decode instanceof PDFArray) || decode.size() % 2 !== 0) continue;
        const values = decode
          .asArray()
          .map((value) =>
            value instanceof PDFNumber ? value.asNumber() : NaN,
          );
        if (values.some((value) => !Number.isFinite(value))) continue;
        const pairs: Array<[number, number]> = [];
        for (let index = 0; index < values.length; index += 2) {
          pairs.push([values[index], values[index + 1]]);
        }
        if (pairs.every(([lo, hi]) => lo === 1 && hi === 0)) invert = true;
        else if (!pairs.every(([lo, hi]) => lo === 0 && hi === 1)) continue;
      }

      candidates.push({
        ref,
        dict,
        bytes: contents,
        width,
        height,
        kind: "jpeg-chain",
        invert,
        components: colorSpaceName === "/DeviceRGB" ? 3 : 1,
      });
      continue;
    }

    if (filters.length === 1 && filters[0] === "/DCTDecode" && colorSpaceName === "/DeviceRGB") {
      candidates.push({ ref, dict, bytes: contents, width, height, kind: "jpeg", invert: false, components: 3 });
      continue;
    }

    if (filters.length === 1 && filters[0] === "/FlateDecode" && dict.has(PDFName.of("DecodeParms"))) {
      // Predictors change the pixel layout; refuse rather than guess.
      continue;
    }
    if (filters.length === 1 && filters[0] === "/FlateDecode" && (colorSpaceName === "/DeviceRGB" || colorSpaceName === "/DeviceGray")) {
      candidates.push({
        ref,
        dict,
        bytes: contents,
        width,
        height,
        kind: "flate",
        invert: false,
        components: colorSpaceName === "/DeviceRGB" ? 3 : 1,
      });
    }
  }
  return candidates;
}

function canvasSupported(): boolean {
  return (
    typeof createImageBitmap !== "undefined" &&
    typeof OffscreenCanvas !== "undefined"
  );
}

async function inflateFlate(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("no DecompressionStream");
  }
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function renderToJpeg(
  bitmap: ImageBitmap | ImageData,
  sourceWidth: number,
  sourceHeight: number,
  settings: (typeof COMPRESSION_MODES)[CompressionMode],
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const scale = Math.min(
    1,
    settings.maxDimension / Math.max(sourceWidth, sourceHeight),
  );
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(bitmap as CanvasImageSource, 0, 0, width, height);
  const output = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: settings.quality,
  });
  const bytes = new Uint8Array(await output.arrayBuffer());
  if (bytes.length === 0) return null;
  return { bytes, width, height };
}

async function recompressCandidate(
  candidate: ImageCandidate,
  mode: InternalMode,
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const settings = INTERNAL_SETTINGS[mode];
  if (!settings.optimizeImages) return null;
  // Tiny icons, thumbnails and already-small images are left alone.
  if (candidate.bytes.byteLength < settings.minBytes) return null;
  if (candidate.width * candidate.height < settings.minPixels) return null;
  if (!canvasSupported()) return null;

  try {
    if (candidate.kind === "jpeg") {
      const blob = new Blob([candidate.bytes as BlobPart], {
        type: "image/jpeg",
      });
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "none",
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      });
      try {
        // Re-encode even without downscaling: a fresh JPEG at the mode
        // quality is usually much smaller than an oversized original.
        const result = await renderToJpeg(
          bitmap,
          candidate.width,
          candidate.height,
          settings,
        );
        if (!result) return null;
        // Do not replace an image unless the result is meaningfully smaller.
        if (result.bytes.length >= candidate.bytes.length * 0.95) return null;
        return result;
      } finally {
        bitmap.close();
      }
    }

    // zlib-wrapped JPEG chain: inflate to the raw JPEG bytes, decode,
    // undo a [1 0 …] Decode mapping, then re-encode.
    if (candidate.kind === "jpeg-chain") {
      const jpeg = await inflateFlate(candidate.bytes);
      if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
      const blob = new Blob([jpeg as BlobPart], { type: "image/jpeg" });
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "none",
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      });
      try {
        let source: ImageBitmap | ImageData = bitmap;
        if (candidate.invert) {
          const canvas = new OffscreenCanvas(
            candidate.width,
            candidate.height,
          );
          const context = canvas.getContext("2d");
          if (!context) return null;
          context.drawImage(bitmap, 0, 0);
          const imageData = context.getImageData(
            0,
            0,
            candidate.width,
            candidate.height,
          );
          const pixels = imageData.data;
          for (let index = 0; index < pixels.length; index += 4) {
            pixels[index] = 255 - pixels[index];
            pixels[index + 1] = 255 - pixels[index + 1];
            pixels[index + 2] = 255 - pixels[index + 2];
          }
          source = imageData;
        }
        const scaled = await renderToJpeg(
          source,
          candidate.width,
          candidate.height,
          settings,
        );
        if (!scaled) return null;
        // Compare against the unwrapped JPEG: that is what a passthrough
        // would store, so the re-encode must beat it.
        if (scaled.bytes.length >= jpeg.length * 0.95) return null;
        return scaled;
      } finally {
        bitmap.close();
      }
    }

    // Flate lossless pixels: inflate, wrap in ImageData, re-encode.
    if (candidate.kind === "flate") {
      const raw = await inflateFlate(candidate.bytes);
      const expected = candidate.width * candidate.height * candidate.components;
      if (raw.byteLength < expected) return null;
      const imageData = new ImageData(candidate.width, candidate.height);
      const pixels = imageData.data;
      const components = candidate.components;
      for (let index = 0; index < candidate.width * candidate.height; index += 1) {
        const source = index * components;
        const target = index * 4;
        if (components === 3) {
          pixels[target] = raw[source];
          pixels[target + 1] = raw[source + 1];
          pixels[target + 2] = raw[source + 2];
        } else {
          pixels[target] = raw[source];
          pixels[target + 1] = raw[source];
          pixels[target + 2] = raw[source];
        }
        pixels[target + 3] = 255;
      }
      const result = await renderToJpeg(
        imageData,
        candidate.width,
        candidate.height,
        settings,
      );
      if (!result) return null;
      if (result.bytes.length >= candidate.bytes.length * 0.95) return null;
      return result;
    }

    return null;
  } catch {
    return null;
  }
}

function installCompressedImage(
  document: PDFDocument,
  candidate: ImageCandidate,
  replacement: { bytes: Uint8Array; width: number; height: number },
): void {
  candidate.dict.set(PDFName.of("Width"), PDFNumber.of(replacement.width));
  candidate.dict.set(PDFName.of("Height"), PDFNumber.of(replacement.height));
  candidate.dict.set(PDFName.of("Length"), PDFNumber.of(replacement.bytes.length));
  candidate.dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
  candidate.dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
  candidate.dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
  candidate.dict.delete(PDFName.of("DecodeParms"));
  candidate.dict.delete(PDFName.of("Decode"));
  document.context.assign(
    candidate.ref,
    PDFRawStream.of(candidate.dict, replacement.bytes),
  );
}

/**
 * Remove duplicate image XObjects: pages that stamp the same logo or
 * background on every page carry one copy of the bytes per reference.
 * Every /XObject entry that points at duplicate bytes is redirected to the
 * first reference and the duplicates are deleted. Lossless: pixels do not
 * change, only repeated storage does.
 */
async function deduplicateImages(
  document: PDFDocument,
): Promise<number> {
  const groups = new Map<string, PDFRef>();
  const duplicates = new Map<PDFRef, PDFRef>();
  for (const [ref, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const subtype = object.dict.lookupMaybe(PDFName.of("Subtype"), PDFName);
    if (subtype?.asString() !== "/Image") continue;
    const bytes = object.getContents();
    const digest = await sha256Hex(bytes);
    if (digest === null) return 0;
    const kept = groups.get(digest);
    if (kept && kept !== ref) {
      duplicates.set(ref, kept);
    } else if (!kept) {
      groups.set(digest, ref);
    }
  }
  if (duplicates.size === 0) return 0;

  let redirected = 0;
  for (const [, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict)) continue;
    const resources = object.lookupMaybe(PDFName.of("Resources"), PDFDict);
    if (!resources) continue;
    const xobjects = resources.lookupMaybe(PDFName.of("XObject"), PDFDict);
    if (!xobjects) continue;
    for (const [key, value] of xobjects.entries()) {
      if (!(value instanceof PDFRef)) continue;
      const kept = duplicates.get(value);
      if (kept) {
        xobjects.set(key, kept);
        redirected += 1;
      }
    }
  }
  if (redirected === 0) return 0;

  // Safety sweep: keep any duplicate that is still referenced from somewhere
  // this redirect pass did not cover (annotations, forms, other structures).
  // An unreferenced duplicate is removed; a referenced one is restored so the
  // document can never lose pixels.
  const referenced = new Set<PDFRef>();
  for (const [, object] of document.context.enumerateIndirectObjects()) {
    if (object instanceof PDFRawStream) continue;
    collectReferences(object, referenced);
  }
  let removed = 0;
  for (const duplicateRef of duplicates.keys()) {
    if (referenced.has(duplicateRef)) continue;
    document.context.delete(duplicateRef);
    removed += 1;
  }
  return removed;
}

function collectReferences(object: PDFObject, into: Set<PDFRef>): void {
  if (object instanceof PDFRef) {
    into.add(object);
    return;
  }
  if (object instanceof PDFDict) {
    for (const [, value] of object.entries()) collectReferences(value, into);
    return;
  }
  if (object instanceof PDFArray) {
    for (const value of object.asArray()) collectReferences(value, into);
  }
}

async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  try {
    if (typeof crypto === "undefined" || !crypto.subtle) return null;
    const digest = await crypto.subtle.digest(
      "SHA-256",
      bytes as unknown as BufferSource,
    );
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

/** Adler-32 checksum for a zlib stream trailer. */
function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let index = 0; index < data.length; index += 1) {
    a = (a + data[index]) % 65521;
    b = (b + a) % 65521;
  }
  return (b * 65536 + a) >>> 0;
}

/** Wrap raw DEFLATE output in the zlib framing PDF's FlateDecode expects. */
function zlibDeflate(raw: Uint8Array): Uint8Array {
  const body = deflateSync(raw, { level: 9 });
  const out = new Uint8Array(body.length + 6);
  out[0] = 0x78;
  out[1] = 0x9c;
  out.set(body, 2);
  new DataView(out.buffer).setUint32(out.length - 4, adler32(raw));
  return out;
}

function streamFilters(dict: PDFDict): string[] {
  const filterObj = dict.lookup(PDFName.of("Filter"));
  if (filterObj instanceof PDFArray) {
    return filterObj
      .asArray()
      .map((entry) => (entry instanceof PDFName ? entry.asString() : null))
      .filter((name): name is string => name !== null);
  }
  if (filterObj instanceof PDFName) return [filterObj.asString()];
  return [];
}

/**
 * Losslessly recompress stream bodies: stored (unfiltered) streams are
 * deflate-compressed, and existing FlateDecode streams without predictors
 * are re-deflated at maximum level. Pixels and bytes decode identically;
 * only the storage shrinks. Returns the number of streams rewritten.
 */
function recompressStreams(document: PDFDocument): number {
  let rewritten = 0;
  for (const [ref, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const dict = object.dict;
    const type = dict.lookupMaybe(PDFName.of("Type"), PDFName)?.asString();
    if (type === "/XRef") continue;
    // Predictors and decode tricks change the pixel/byte layout: refuse.
    if (dict.has(PDFName.of("DecodeParms")) || dict.has(PDFName.of("Decode"))) {
      continue;
    }
    const filters = streamFilters(dict);
    if (filters.length > 1) continue;
    try {
      const contents = object.getContents();
      if (contents.length < 2048) continue;
      let raw: Uint8Array;
      if (filters.length === 0) {
        raw = contents;
      } else if (filters[0] === "/FlateDecode") {
        raw = unzlibSync(contents);
      } else {
        continue;
      }
      if (raw.length < 2048) continue;
      const candidate = zlibDeflate(raw);
      if (candidate.length < contents.length * 0.98) {
        dict.set(PDFName.of("Length"), PDFNumber.of(candidate.length));
        dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
        document.context.assign(ref, PDFRawStream.of(dict, candidate));
        rewritten += 1;
      }
    } catch {
      // A stream that cannot be inflated stays exactly as it is.
    }
  }
  return rewritten;
}

/**
 * Garbage-collect orphaned indirect objects left behind by incremental
 * updates, deleted pages or sloppy generators: anything not reachable from
 * the document catalog (and info dictionary) cannot appear in any viewer
 * and is removed. Returns the number of objects deleted.
 */
function removeUnreferencedObjects(document: PDFDocument): number {
  const reachable = new Set<PDFRef>();
  const queue: PDFRef[] = [];
  const push = (value: unknown): void => {
    if (value instanceof PDFRef && !reachable.has(value)) queue.push(value);
  };
  const trailer = document.context.trailerInfo as {
    Root?: unknown;
    Info?: unknown;
  };
  push(trailer.Root);
  push(trailer.Info);
  const walk = (object: PDFObject): void => {
    if (object instanceof PDFRef) {
      push(object);
      return;
    }
    if (object instanceof PDFDict) {
      for (const [, value] of object.entries()) walk(value);
      return;
    }
    if (object instanceof PDFArray) {
      for (const value of object.asArray()) walk(value);
    }
  };
  while (queue.length > 0) {
    const ref = queue.pop() as PDFRef;
    if (reachable.has(ref)) continue;
    reachable.add(ref);
    try {
      const object = document.context.lookup(ref);
      if (object) walk(object);
    } catch {
      // Unresolvable references cannot contribute reachability.
    }
  }

  let removed = 0;
  for (const [ref] of document.context.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) {
      document.context.delete(ref);
      removed += 1;
    }
  }
  return removed;
}

async function saveCompressedDocument(document: PDFDocument): Promise<Uint8Array> {
  try {
    return await document.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
      objectsPerTick: 50,
    });
  } catch (error) {
    throw new ProcessingError(
      "worker-failed",
      "The compressed PDF could not be written.",
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function validateCompressedOutput(
  bytes: Uint8Array,
  expectedPageCount: number,
  expectedDimensions: Array<{ width: number; height: number }>,
): Promise<void> {
  let output: PDFDocument;
  try {
    output = await loadPdfDocument(bytes);
  } catch (error) {
    throw new ProcessingError(
      "invalid-pdf",
      "The compressed PDF could not be reopened.",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (output.getPageCount() !== expectedPageCount) {
    throw new ProcessingError(
      "no-output",
      "Compression changed the page count unexpectedly.",
    );
  }
  const pages = output.getPages();
  for (let index = 0; index < pages.length; index += 1) {
    const expected = expectedDimensions[index];
    const actual = pages[index].getSize();
    if (
      Math.abs(actual.width - expected.width) > 0.01 ||
      Math.abs(actual.height - expected.height) > 0.01
    ) {
      throw new ProcessingError(
        "no-output",
        `Compression changed the dimensions of page ${index + 1}.`,
      );
    }
  }
}

async function runCompressionPass(
  input: PdfBytesInput,
  mode: InternalMode,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const started = Date.now();
  const settings = INTERNAL_SETTINGS[mode];
  if (!settings) {
    throw new ProcessingError("invalid-options", "Choose a valid compression mode.");
  }
  const document = await loadPdfDocument(input.bytes);
  const count = pageCount(document);
  const expectedDimensions = document.getPages().map((page) => {
    const size = page.getSize();
    return { width: size.width, height: size.height };
  });
  const originalBytes = input.bytes.byteLength;

  onProgress?.({
    phase: "loading",
    percent: 4,
    current: 0,
    total: count,
    message: "Reading the PDF structure.",
  });

  const imagesDeduplicated = await deduplicateImages(document);
  const objectsRemoved = removeUnreferencedObjects(document);
  const streamsRecompressed = recompressStreams(document);

  let imagesOptimized = 0;
  let imagesSkipped = 0;
  if (settings.optimizeImages) {
    const candidates: ImageCandidate[] = collectImageCandidates(document);

    for (let index = 0; index < candidates.length; index += 1) {
      onProgress?.({
        phase: "processing",
        percent: progressPercent(index + 1, candidates.length),
        current: index + 1,
        total: candidates.length,
        message: `Checking embedded image ${index + 1} of ${candidates.length}.`,
      });
      const replacement = await recompressCandidate(candidates[index], mode);
      if (replacement) {
        installCompressedImage(document, candidates[index], replacement);
        imagesOptimized += 1;
      } else {
        imagesSkipped += 1;
      }
    }
  }

  onProgress?.({
    phase: "building",
    percent: 92,
    current: count,
    total: count,
    message: "Writing the optimized PDF structure.",
  });

  const bytes = await saveCompressedDocument(document);
  await validateCompressedOutput(bytes, count, expectedDimensions);

  const outputBytes = bytes.byteLength;
  const bytesSaved = originalBytes - outputBytes;
  const percentReduction =
    originalBytes > 0
      ? Math.round((bytesSaved / originalBytes) * 10000) / 100
      : 0;
  const durationMs = Date.now() - started;

  onProgress?.({
    phase: "finishing",
    percent: 100,
    current: count,
    total: count,
    message:
      outputBytes < originalBytes
        ? `Compressed by ${formatBytes(bytesSaved)}.`
        : "The output is not smaller than the source.",
  });

  return {
    files: [
      {
        name: safeOutputName(input.name, "-compressed"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
    summary: {
      mode,
      modeLabel: settings.label,
      originalBytes,
      outputBytes,
      bytesSaved,
      percentReduction,
      outputLarger: outputBytes > originalBytes,
      noReduction: outputBytes >= originalBytes,
      durationMs,
      pageCount: count,
      imagesOptimized,
      imagesSkipped,
      imagesDeduplicated,
      objectsRemoved,
      streamsRecompressed,
      structuralOptimization: true,
      imageOptimization: settings.optimizeImages,
    },
  };
}

/**
 * Compress with a universal 10% reduction target:
 * - Every mode starts with lossless structural work: duplicate-image removal,
 *   orphan-object garbage collection and stream re-deflation. "Less
 *   compression" additionally re-encodes sizeable photos at near-lossless
 *   quality (0.95) only when that produces a smaller image.
 * - When a pass falls short of the 10% floor, stronger passes run
 *   automatically and the smallest verified output wins; the summary reports
 *   which pass actually produced the result. PDFs whose content is already
 *   tightly compressed may still fall short; the honest numbers are always
 *   reported.
 */
export async function compressPdf(
  input: PdfBytesInput,
  options: CompressionOptions,
  onProgress?: ProgressListener,
): Promise<ProcessingResult> {
  const reduction = (result: ProcessingResult): number =>
    typeof result.summary?.percentReduction === "number"
      ? result.summary.percentReduction
      : 0;

  let best = await runCompressionPass(input, options.mode, onProgress);

  const ladder: InternalMode[] =
    options.mode === "low"
      ? ["balanced", "high", "ultra"]
      : options.mode === "balanced"
        ? ["high", "ultra"]
        : ["ultra"];

  for (const mode of ladder) {
    if (reduction(best) >= REDUCTION_FLOOR_PERCENT) break;
    onProgress?.({
      phase: "processing",
      percent: 50,
      current: 0,
      total: 0,
      message: "Trying a stronger compression pass for a smaller result.",
    });
    const next = await runCompressionPass(input, mode, onProgress);
    if (reduction(next) > reduction(best)) best = next;
  }

  return best;
}
