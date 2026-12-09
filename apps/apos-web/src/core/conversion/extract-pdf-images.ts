import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
} from "pdf-lib";
import { zip } from "fflate";
import { loadPdfDocument } from "@/core/pdf/pdf-loader";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { ConversionError } from "./conversion-errors";

export interface ExtractImagesOptions {
  baseName: string;
}

export interface ExtractedImageFile {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  /** How the bytes were produced. */
  source: "jpeg-passthrough" | "lossless-converted" | "masked-converted";
}

export interface ExtractImagesResult {
  files: ExtractedImageFile[];
  archive: {
    name: string;
    bytes: Uint8Array;
    mimeType: string;
    size: number;
  };
  warnings: string[];
  summary: {
    imagesFound: number;
    imagesExtracted: number;
    duplicatesRemoved: number;
    unsupportedSkipped: number;
    /** Tiny icons, strips and decorations below the minimum picture size. */
    smallSkipped: number;
  };
}

/** Extraction guards: decompression bombs and runaway documents are refused. */
const MAX_IMAGES = 400;
const MAX_PIXELS_PER_IMAGE = 60_000_000; // 60 MP decoded guard
/**
 * Minimum extracted picture size, in pixels on each side. Objects smaller
 * than this are icons, bullets, separator strips and other decorations,
 * not pictures the user wants.
 */
const MIN_PICTURE_SIDE = 48;
const MAX_MASK_PIXELS = 60_000_000;

interface ImageObject {
  dict: PDFDict;
  stream: PDFRawStream;
  width: number;
  height: number;
  /** Ordered filter chain, e.g. ["/FlateDecode", "/DCTDecode"]. */
  filters: string[];
  colorSpace: string | null;
  /** /N of an /ICCBased colorspace, when present. */
  iccComponents: number | null;
  bitsPerComponent: number;
  hasSMask: boolean;
  /** True when the dict declares a /Decode array. */
  hasDecode: boolean;
  /** /Decode array: true = all pairs invert ([1 0 …]), false = identity, null = none/refused. */
  decodeInvert: boolean | null;
  /** True when the FlateDecode stage of a chain declares a Predictor. */
  flatePredictor: boolean;
  hasDecodeParms: boolean;
}

function canvasSupported(): boolean {
  return typeof OffscreenCanvas !== "undefined";
}

async function inflateFlate(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("DecompressionStream is unavailable in this browser.");
  }
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function collectImageObjects(streams: Array<[unknown, unknown]>): {
  images: ImageObject[];
  unsupported: number;
} {
  const images: ImageObject[] = [];
  let unsupported = 0;
  for (const [, object] of streams) {
    if (!(object instanceof PDFRawStream)) continue;
    const dict = object.dict;
    const subtype = dict.lookupMaybe(PDFName.of("Subtype"), PDFName);
    if (subtype?.asString() !== "/Image") continue;
    if (dict.has(PDFName.of("ImageMask"))) {
      unsupported += 1;
      continue;
    }
    const width = dict.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber() ?? 0;
    const height = dict.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber() ?? 0;
    if (width <= 0 || height <= 0) {
      unsupported += 1;
      continue;
    }
    if (width * height > MAX_PIXELS_PER_IMAGE) {
      unsupported += 1;
      continue;
    }
    const bits = dict.lookupMaybe(PDFName.of("BitsPerComponent"), PDFNumber)?.asNumber() ?? 0;
    const filterObj = dict.lookup(PDFName.of("Filter"));
    let filters: string[] = [];
    if (filterObj instanceof PDFName) {
      filters = [filterObj.asString()];
    } else if (filterObj instanceof PDFArray) {
      const entries = filterObj.asArray();
      const names = entries.filter((entry): entry is PDFName => entry instanceof PDFName);
      if (names.length === entries.length) filters = names.map((name) => name.asString());
    }
    const colorSpaceObj = dict.lookup(PDFName.of("ColorSpace"));
    let colorSpace: string | null = null;
    let iccComponents: number | null = null;
    if (colorSpaceObj instanceof PDFName) {
      colorSpace = colorSpaceObj.asString();
    } else if (
      colorSpaceObj instanceof PDFArray &&
      colorSpaceObj.size() === 2 &&
      colorSpaceObj.get(0) instanceof PDFName &&
      (colorSpaceObj.get(0) as PDFName).asString() === "/ICCBased"
    ) {
      // [/ICCBased <ref>] — the profile stream records component count in /N.
      const csStream = dict.context.lookup(colorSpaceObj.get(1));
      if (csStream instanceof PDFRawStream) {
        iccComponents =
          csStream.dict.lookupMaybe(PDFName.of("N"), PDFNumber)?.asNumber() ?? null;
      }
    }
    // JPEG dictionaries usually record /ColorComponents; CMYK (4-component)
    // JPEGs risk inverted colors in browser decoders and are refused.
    const colorComponents =
      dict.lookupMaybe(PDFName.of("ColorComponents"), PDFNumber)?.asNumber() ?? null;
    if (filters.includes("/DCTDecode") && (colorComponents === 4 || iccComponents === 4)) {
      unsupported += 1;
      continue;
    }
    const isSimpleOrFlateJpeg =
      filters.length === 1 ||
      (filters.length === 2 && filters[0] === "/FlateDecode" && filters[1] === "/DCTDecode");
    if (!isSimpleOrFlateJpeg) {
      // Other multi-stage chains (ASCII85, LZW, JPX, CCITT…) need decoders
      // browsers do not provide; skipping is reported honestly.
      unsupported += 1;
      continue;
    }
    const decodeObj = dict.lookup(PDFName.of("Decode"));
    let decodeInvert: boolean | null = null;
    if (decodeObj instanceof PDFArray && decodeObj.size() % 2 === 0) {
      const values = decodeObj
        .asArray()
        .map((value) => (value instanceof PDFNumber ? value.asNumber() : NaN));
      if (values.every((value) => Number.isFinite(value))) {
        const pairs: Array<[number, number]> = [];
        for (let index = 0; index < values.length; index += 2) {
          pairs.push([values[index], values[index + 1]]);
        }
        if (pairs.every(([lo, hi]) => lo === 1 && hi === 0)) decodeInvert = true;
        else if (pairs.every(([lo, hi]) => lo === 0 && hi === 1)) decodeInvert = false;
      }
    }
    // For [/FlateDecode, …] chains the first DecodeParms entry belongs to the
    // Flate stage; a Predictor there would need extra decoding.
    let flatePredictor = false;
    const parmsObj = dict.lookup(PDFName.of("DecodeParms"));
    if (
      filters.length > 1 &&
      parmsObj instanceof PDFArray &&
      parmsObj.size() > 0
    ) {
      const flateParms = dict.context.lookup(parmsObj.get(0));
      if (flateParms instanceof PDFDict) {
        const predictor =
          flateParms.lookupMaybe(PDFName.of("Predictor"), PDFNumber)?.asNumber() ?? 1;
        if (predictor > 1) flatePredictor = true;
      } else if (flateParms != null) {
        flatePredictor = true;
      }
    }
    images.push({
      dict,
      stream: object,
      width,
      height,
      filters,
      colorSpace,
      iccComponents,
      bitsPerComponent: bits,
      hasSMask: dict.has(PDFName.of("SMask")),
      hasDecode: dict.has(PDFName.of("Decode")),
      decodeInvert,
      flatePredictor,
      hasDecodeParms: dict.has(PDFName.of("DecodeParms")),
    });
  }
  return { images, unsupported };
}

interface DecodedPixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Components for a supported lossless stream, or null when unsupported. */
function losslessComponents(image: ImageObject): 1 | 2 | 3 | 4 | null {
  if (image.colorSpace === "/DeviceRGB") return 3;
  if (image.colorSpace === "/DeviceGray") return 1;
  if (image.iccComponents === 3) return 3;
  if (image.iccComponents === 1) return 1;
  return null;
}

/**
 * Final JPEG bytes for the image: a bare DCTDecode stream is the JPEG itself;
 * a [/FlateDecode, /DCTDecode] chain wraps zlib-compressed JPEG bytes.
 */
function jpegBytes(image: ImageObject): Uint8Array | null {
  if (image.filters.length === 1 && image.filters[0] === "/DCTDecode") {
    return image.stream.getContents();
  }
  if (
    image.filters.length === 2 &&
    image.filters[0] === "/FlateDecode" &&
    image.filters[1] === "/DCTDecode"
  ) {
    return null; // needs inflation — handled by the async path
  }
  return null;
}

async function decodeJpegBytes(bytes: Uint8Array): Promise<DecodedPixels | null> {
  const blob = new Blob([bytes as BlobPart], { type: "image/jpeg" });
  const bitmap = await createImageBitmap(blob, {
    imageOrientation: "none",
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    return {
      data: context.getImageData(0, 0, bitmap.width, bitmap.height).data,
      width: bitmap.width,
      height: bitmap.height,
    };
  } finally {
    bitmap.close();
  }
}

/** Invert RGB channels when a /Decode array declares [1 0 …] mapping. */
function invertChannels(pixels: DecodedPixels): DecodedPixels {
  const data = pixels.data.slice();
  for (let index = 0; index < data.length; index += 4) {
    data[index] = 255 - data[index];
    data[index + 1] = 255 - data[index + 1];
    data[index + 2] = 255 - data[index + 2];
  }
  return { data, width: pixels.width, height: pixels.height };
}

/** Decode a supported image object into RGBA pixels. */
async function decodeToPixels(image: ImageObject): Promise<DecodedPixels | null> {
  const contents = image.stream.getContents();

  if (
    image.filters.includes("/DCTDecode") &&
    image.bitsPerComponent === 8 &&
    (!image.hasDecode || image.decodeInvert !== null) &&
    !image.flatePredictor
  ) {
    let jpeg = jpegBytes(image);
    if (
      jpeg === null &&
      image.filters.length === 2 &&
      image.filters[0] === "/FlateDecode"
    ) {
      // The JPEG bytes are zlib-compressed inside the stream; the Flate
      // stage is safe to inflate because it declares no Predictor.
      jpeg = await inflateFlate(contents);
    }
    if (jpeg) {
      const pixels = await decodeJpegBytes(jpeg);
      if (pixels && image.decodeInvert) return invertChannels(pixels);
      return pixels;
    }
    return null;
  }

  if (
    image.filters.length === 1 &&
    image.filters[0] === "/FlateDecode" &&
    !image.hasDecodeParms &&
    (!image.hasDecode || image.decodeInvert !== null) &&
    image.bitsPerComponent === 8
  ) {
    const components = losslessComponents(image);
    if (components === null) return null;
    const raw = await inflateFlate(contents);
    const expected = image.width * image.height * components;
    if (raw.byteLength < expected) return null;
    const rgba = new Uint8ClampedArray(image.width * image.height * 4);
    for (let index = 0; index < image.width * image.height; index += 1) {
      const source = index * components;
      const target = index * 4;
      if (components === 3) {
        rgba[target] = raw[source];
        rgba[target + 1] = raw[source + 1];
        rgba[target + 2] = raw[source + 2];
      } else {
        const gray = raw[source];
        rgba[target] = gray;
        rgba[target + 1] = gray;
        rgba[target + 2] = gray;
      }
      rgba[target + 3] = 255;
    }
    const pixels = { data: rgba, width: image.width, height: image.height };
    return image.decodeInvert ? invertChannels(pixels) : pixels;
  }

  return null;
}

/** Decode an SMask (soft mask) Flate gray stream into alpha values. */
async function decodeSMaskAlpha(
  image: ImageObject,
): Promise<{ data: Uint8ClampedArray; width: number; height: number } | null> {
  const smaskRef = image.dict.lookup(PDFName.of("SMask"));
  if (!(smaskRef instanceof PDFRawStream)) {
    // SMask may be an indirect reference; pdf-lib resolves it through lookup.
    return null;
  }
  const smaskDict = smaskRef.dict;
  const width = smaskDict.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber() ?? 0;
  const height = smaskDict.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber() ?? 0;
  if (width <= 0 || height <= 0 || width * height > MAX_MASK_PIXELS) return null;
  const filter = smaskDict.lookup(PDFName.of("Filter"));
  const filterName = filter instanceof PDFName ? filter.asString() : null;
  if (filterName !== "/FlateDecode") return null;
  if (smaskDict.has(PDFName.of("DecodeParms"))) return null;
  const bits = smaskDict.lookupMaybe(PDFName.of("BitsPerComponent"), PDFNumber)?.asNumber() ?? 8;
  if (bits !== 8) return null;
  const raw = await inflateFlate(smaskRef.getContents());
  const expected = width * height;
  if (raw.byteLength < expected) return null;
  return { data: raw as unknown as Uint8ClampedArray, width, height };
}

/** Encode RGBA pixels to PNG (keeps alpha) via an OffscreenCanvas. */
async function pixelsToPng(
  pixels: DecodedPixels,
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const canvas = new OffscreenCanvas(pixels.width, pixels.height);
  const context = canvas.getContext("2d");
  if (!context) return null;
  const imageData = new ImageData(pixels.data as unknown as ImageDataArray, pixels.width, pixels.height);
  context.putImageData(imageData, 0, 0);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length === 0) return null;
  return { bytes, width: pixels.width, height: pixels.height };
}

/**
 * Extract the embedded raster images of a PDF — only the pictures stored in
 * the document, not page renders. JPEG streams are passed through byte for
 * byte; supported lossless streams are converted to PNG; transparency soft
 * masks are baked into PNG alpha. Unsupported encodings are skipped and
 * reported honestly instead of failing the run.
 */
export async function extractPdfImages(
  file: File,
  options: ExtractImagesOptions,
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
): Promise<ExtractImagesResult> {
  if (!canvasSupported()) {
    throw new ConversionError(
      "unsupported-browser",
      "This browser cannot decode embedded images (no canvas support).",
    );
  }

  onProgress?.({
    phase: "preparing",
    percent: 4,
    message: "Reading the PDF structure…",
  });

  const buffer = await file.arrayBuffer();
  let document;
  try {
    document = await loadPdfDocument(new Uint8Array(buffer));
  } catch (error) {
    throw new ConversionError(
      "invalid-pdf",
      "This file could not be read as a PDF.",
      error instanceof Error ? error.message : String(error),
    );
  }

  const streams = document.context.enumerateIndirectObjects();
  const { images, unsupported: unsupportedFound } = collectImageObjects(streams);
  let unsupported = unsupportedFound;
  if (images.length === 0) {
    throw new ConversionError(
      "no-images",
      unsupported > 0
        ? "This PDF contains no extractable raster images (only unsupported encodings were found)."
        : "This PDF contains no embedded raster images to extract. It may be pure text and vector graphics.",
    );
  }
  if (images.length > MAX_IMAGES) {
    throw new ConversionError(
      "image-limit",
      `This PDF contains ${images.length} embedded images. The limit is ${MAX_IMAGES} per run.`,
    );
  }

  // Only real pictures are extracted: tiny icons, bullets and decoration
  // strips below the minimum size are skipped and reported honestly.
  const pictures = images.filter(
    (image) => image.width >= MIN_PICTURE_SIDE && image.height >= MIN_PICTURE_SIDE,
  );
  const smallSkipped = images.length - pictures.length;
  if (pictures.length === 0) {
    throw new ConversionError(
      "no-images",
      smallSkipped > 0
        ? "This PDF contains no real pictures — only tiny icons and decoration graphics (smaller than 48 px), which are not extracted."
        : "This PDF contains no embedded raster images to extract. It may be pure text and vector graphics.",
    );
  }

  const warnings = new Set<string>();
  const files: ExtractedImageFile[] = [];
  const seen = new Set<string>();
  let duplicatesRemoved = 0;
  let extracted = 0;

  for (let index = 0; index < pictures.length; index += 1) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Image extraction was cancelled.");
    }
    const image = pictures[index];
    onProgress?.({
      phase: "processing",
      percent: 6 + Math.round((index / pictures.length) * 84),
      message: `Extracting image ${index + 1} of ${pictures.length}…`,
    });

    try {
      // Duplicate guard: identical image objects are stored once.
      const digest = await sha256Hex(image.stream.getContents());
      if (digest) {
        if (seen.has(digest)) {
          duplicatesRemoved += 1;
          continue;
        }
        seen.add(digest);
      }

      const pixels = await decodeToPixels(image);
      if (!pixels) {
        unsupported += 1;
        warnings.add(
          `One image used an unsupported encoding (${image.filters.join(" → ") || "none"}${image.colorSpace ? ` / ${image.colorSpace}` : image.iccComponents ? ` / ICCBased ${image.iccComponents}` : ""}) and was skipped.`,
        );
        continue;
      }

      let output: { bytes: Uint8Array; width: number; height: number } | null =
        null;
      let source: ExtractedImageFile["source"] = "jpeg-passthrough";

      const isPlainJpeg =
        image.filters.length === 1 && image.filters[0] === "/DCTDecode";
      const isFlateJpeg =
        image.filters.length === 2 &&
        image.filters[0] === "/FlateDecode" &&
        image.filters[1] === "/DCTDecode";
      const isJpegImage = isPlainJpeg || isFlateJpeg;

      if (
        isJpegImage &&
        !image.hasSMask &&
        image.decodeInvert !== true &&
        image.bitsPerComponent === 8
      ) {
        // JPEG passthrough: the actual JPEG bytes leave the document
        // untouched (inflated first when the stream wraps them in Flate).
        const jpeg = isPlainJpeg
          ? image.stream.getContents()
          : await inflateFlate(image.stream.getContents());
        output = {
          bytes: jpeg,
          width: image.width,
          height: image.height,
        };
        source = "jpeg-passthrough";
      } else {
        const smask = image.hasSMask
          ? await decodeSMaskAlpha(image).catch(() => null)
          : null;
        if (smask) {
          // Bake transparency into PNG alpha: scale the mask over the pixels.
          const merged = await compositeSMask(pixels, smask);
          if (merged) {
            output = await pixelsToPng(merged);
            source = "masked-converted";
          }
        } else {
          if (image.hasSMask) {
            warnings.add(
              "One image had a transparency mask that could not be decoded; it was exported without transparency.",
            );
          }
          output = await pixelsToPng(pixels);
          source = "lossless-converted";
        }
      }

      if (!output) {
        unsupported += 1;
        warnings.add("One image could not be decoded and was skipped.");
        continue;
      }

      const isPng = source !== "jpeg-passthrough";
      const extension = isPng ? "png" : "jpg";
      const name = `${sanitizeBaseName(options.baseName)}-image-${String(
        extracted + 1,
      ).padStart(3, "0")}.${extension}`;
      files.push({
        name,
        bytes: output.bytes,
        mimeType: isPng ? "image/png" : "image/jpeg",
        size: output.bytes.byteLength,
        width: output.width,
        height: output.height,
        source,
      });
      extracted += 1;
    } catch {
      unsupported += 1;
      warnings.add("One image could not be decoded and was skipped.");
    }
  }

  if (files.length === 0) {
    throw new ConversionError(
      "no-images",
      "None of the embedded images could be decoded. They may use an encoding this browser cannot read (for example JPEG 2000 or CCITT fax scans).",
    );
  }

  onProgress?.({
    phase: "finalizing",
    percent: 92,
    message: "Building the ZIP archive…",
  });

  const entries: Record<string, Uint8Array> = {};
  for (const output of files) entries[output.name] = output.bytes;
  const archiveBytes = await new Promise<Uint8Array>((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => {
      if (error) {
        reject(
          new ConversionError(
            "archive-failed",
            "The image ZIP archive could not be created.",
            error.message,
          ),
        );
        return;
      }
      resolve(data);
    });
  });

  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "Image extraction complete.",
  });

  if (smallSkipped > 0) {
    warnings.add(
      `${smallSkipped} tiny graphic${smallSkipped === 1 ? "" : "s"} below ${MIN_PICTURE_SIDE} px (icons and decorations) ${smallSkipped === 1 ? "was" : "were"} not extracted.`,
    );
  }

  return {
    files,
    archive: {
      name: `${sanitizeBaseName(options.baseName)}-extracted-images.zip`,
      bytes: archiveBytes,
      mimeType: "application/zip",
      size: archiveBytes.byteLength,
    },
    warnings: [...warnings],
    summary: {
      imagesFound: images.length,
      imagesExtracted: extracted,
      duplicatesRemoved,
      unsupportedSkipped: unsupported,
      smallSkipped,
    },
  };
}

/** Multiply the base pixels' alpha by the soft mask, scaled to the base size. */
async function compositeSMask(
  base: DecodedPixels,
  mask: { data: Uint8ClampedArray; width: number; height: number },
): Promise<DecodedPixels | null> {
  const baseCanvas = new OffscreenCanvas(base.width, base.height);
  const baseContext = baseCanvas.getContext("2d");
  if (!baseContext) return null;
  baseContext.putImageData(
    new ImageData(base.data as unknown as ImageDataArray, base.width, base.height),
    0,
    0,
  );

  const maskCanvas = new OffscreenCanvas(mask.width, mask.height);
  const maskContext = maskCanvas.getContext("2d");
  if (!maskContext) return null;
  const maskRgba = new Uint8ClampedArray(mask.width * mask.height * 4);
  for (let index = 0; index < mask.width * mask.height; index += 1) {
    // destination-in only uses the source alpha channel.
    maskRgba[index * 4 + 3] = mask.data[index];
  }
  maskContext.putImageData(
    new ImageData(maskRgba, mask.width, mask.height),
    0,
    0,
  );

  baseContext.globalCompositeOperation = "destination-in";
  baseContext.drawImage(maskCanvas as unknown as CanvasImageSource, 0, 0, base.width, base.height);
  baseContext.globalCompositeOperation = "source-over";

  return {
    data: baseContext.getImageData(0, 0, base.width, base.height).data,
    width: base.width,
    height: base.height,
  };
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
