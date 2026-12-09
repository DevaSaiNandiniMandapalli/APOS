import { useEffect, useRef, useState } from "react";
import { zip } from "fflate";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import {
  ConversionNote,
  OptionField,
  SegmentedOptions,
} from "@/components/conversion/ConversionOptions";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type {
  ConversionProgress,
  ConversionWarning,
} from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { sanitizeBaseName, uniqueName } from "@/core/files/file-naming";
import {
  IMAGE_FORMAT_LABELS,
  IMAGE_LIMITS,
  type ImageInfo,
  type ImageOperation,
  type ImageOptions,
  type ImageOutput,
  type ImageOutputFormat,
} from "@/core/image/image-types";
import {
  defaultOutputFormat,
  inspectImage,
  processImage,
} from "@/core/image/image-engine";

interface ImageEntry {
  id: string;
  file: File;
  name: string;
  size: number;
  info: ImageInfo;
  previewUrl: string;
}

interface ImageResult {
  outputs: ImageOutput[];
  archive?: { name: string; bytes: Uint8Array; size: number };
  warnings: ConversionWarning[];
  summary: Record<string, unknown>;
}

const TOOL_META: Record<
  ImageOperation,
  { title: string; description: string; icon: string; action: string }
> = {
  convert: {
    title: "Image Converter",
    description:
      "Convert PNG, JPEG, WebP, GIF and BMP images in your browser. Transparency is preserved where the output format supports it.",
    icon: "Image",
    action: "Convert images",
  },
  compress: {
    title: "Image Compressor",
    description:
      "Re-encode images with optional downscaling and quality control, then report the actual size change in both directions.",
    icon: "Boxes",
    action: "Compress images",
  },
  resize: {
    title: "Image Resize",
    description:
      "Resize images by exact pixels or percentage with aspect-ratio control. Processing stays in this browser tab.",
    icon: "Scale",
    action: "Resize images",
  },
};

function archiveImages(entries: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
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
}

export function ImageStudioTool({ operation }: { operation: ImageOperation }) {
  const meta = TOOL_META[operation];
  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [adding, setAdding] = useState(false);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [result, setResult] = useState<ImageResult | null>(null);
  const [outputFormat, setOutputFormat] = useState<ImageOutputFormat>("png");
  const [quality, setQuality] = useState(82);
  const [maxDimensionPercent, setMaxDimensionPercent] = useState(100);
  const [resizeMode, setResizeMode] = useState<"dimensions" | "percentage">(
    "dimensions",
  );
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(800);
  const [percentage, setPercentage] = useState(100);
  const [maintainAspect, setMaintainAspect] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const entryUrlsRef = useRef<string[]>([]);

  const clearResultUrl = () => {
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = null;
  };

  useEffect(
    () => () => {
      abortRef.current?.abort();
      clearResultUrl();
      for (const url of entryUrlsRef.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const addFiles = async (files: File[]) => {
    setFileError(null);
    setError(null);
    setResult(null);
    clearResultUrl();
    const room = IMAGE_LIMITS.maxBatchFiles - entries.length;
    if (room <= 0) {
      setFileError(
        new ConversionError(
          "too-many-files",
          `Image Studio accepts at most ${IMAGE_LIMITS.maxBatchFiles} images per batch.`,
        ),
      );
      return;
    }
    const existingBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
    const incomingBytes = files.slice(0, room).reduce((sum, file) => sum + file.size, 0);
    if (existingBytes + incomingBytes > IMAGE_LIMITS.maxBatchBytes) {
      setFileError(
        new ConversionError(
          "total-too-large",
          "The selected images exceed the 150 MB batch limit.",
        ),
      );
      return;
    }
    setAdding(true);
    const additions: ImageEntry[] = [];
    try {
      for (const file of files.slice(0, room)) {
        try {
          const info = await inspectImage(file);
          const previewUrl = URL.createObjectURL(file);
          entryUrlsRef.current.push(previewUrl);
          additions.push({
            id: crypto.randomUUID(),
            file,
            name: file.name,
            size: file.size,
            info,
            previewUrl,
          });
        } catch (cause) {
          setFileError(toConversionError(cause));
        }
      }
      if (additions.length > 0) {
        setEntries((current) => [...current, ...additions]);
        if (entries.length === 0) {
          setOutputFormat(defaultOutputFormat(additions[0].info.format));
          setWidth(additions[0].info.width);
          setHeight(additions[0].info.height);
        }
      }
    } finally {
      setAdding(false);
    }
  };

  const removeEntry = (id: string) => {
    setEntries((current) => {
      const removed = current.find((entry) => entry.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
        entryUrlsRef.current = entryUrlsRef.current.filter(
          (url) => url !== removed.previewUrl,
        );
      }
      return current.filter((entry) => entry.id !== id);
    });
    setResult(null);
    setError(null);
  };

  const reset = () => {
    abortRef.current?.abort();
    clearResultUrl();
    for (const url of entryUrlsRef.current) URL.revokeObjectURL(url);
    entryUrlsRef.current = [];
    setEntries([]);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
    setAdding(false);
  };

  const buildOptions = (): ImageOptions => ({
    operation,
    outputFormat,
    quality: quality / 100,
    maxDimensionPercent,
    resizeMode,
    width,
    height,
    percentage,
    maintainAspect,
  });

  const run = async () => {
    if (entries.length === 0) {
      setFileError(
        new ConversionError("no-images", "Add at least one image to process."),
      );
      return;
    }
    if (operation === "resize" && resizeMode === "dimensions") {
      if (width < 1 || height < 1) {
        setFileError(
          new ConversionError(
            "invalid-dimensions",
            "Width and height must be positive pixel values.",
          ),
        );
        return;
      }
    }
    setFileError(null);
    setError(null);
    setResult(null);
    clearResultUrl();
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const outputs: ImageOutput[] = [];
    const warnings = new Set<string>();
    let originalBytes = 0;
    let outputBytes = 0;
    try {
      for (let index = 0; index < entries.length; index += 1) {
        if (controller.signal.aborted) {
          throw new ConversionError("cancelled", "Image processing was cancelled.");
        }
        const entry = entries[index];
        setProgress({
          phase: "processing",
          percent: Math.round((index / entries.length) * 90) + 5,
          message: `Processing ${index + 1} of ${entries.length}: ${entry.name}`,
        });
        const processed = await processImage(
          entry.file,
          buildOptions(),
          controller.signal,
        );
        for (const message of processed.warnings) warnings.add(message);
        originalBytes += entry.size;
        outputBytes += processed.output.bytes.byteLength;
        outputs.push(processed.output);
      }
      const usedNames = new Set<string>();
      const renamed = outputs.map((output) => ({
        ...output,
        name: uniqueName(output.name, usedNames),
      }));
      let archive: ImageResult["archive"];
      if (renamed.length > 1) {
        setProgress({
          phase: "finalizing",
          percent: 96,
          message: "Building the ZIP archive.",
        });
        const record: Record<string, Uint8Array> = {};
        for (const output of renamed) record[output.name] = output.bytes;
        const bytes = await archiveImages(record);
        archive = {
          name: `${sanitizeBaseName(entries[0].name.replace(/\.[^.]+$/, ""))}-images.zip`,
          bytes,
          size: bytes.byteLength,
        };
      }
      let objectUrl: string | undefined;
      if (renamed.length === 1) {
        objectUrl = URL.createObjectURL(
          new Blob([renamed[0].bytes as BlobPart], { type: renamed[0].mimeType }),
        );
        resultUrlRef.current = objectUrl;
      }
      const saved = originalBytes - outputBytes;
      setResult({
        outputs: renamed,
        archive,
        warnings: [...warnings].map((message, index) => ({
          code: `image-warning-${index}`,
          message,
        })),
        summary: {
          files: renamed.length,
          originalBytes,
          outputBytes,
          bytesSaved: saved,
          percentChange:
            originalBytes > 0
              ? Math.round((saved / originalBytes) * 10000) / 100
              : 0,
          outputLarger: outputBytes > originalBytes,
          format: outputFormat.toUpperCase(),
          quality:
            outputFormat === "png" ? "lossless" : `${quality}%`,
          batchArchive: archive?.name ?? null,
        },
      });
      setProgress({
        phase: "completed",
        percent: 100,
        message: "Image processing complete.",
      });
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress((current) =>
      current
        ? { ...current, phase: "cancelled", message: "Image processing cancelled." }
        : null,
    );
  };

  const outputOptions = [
    { value: "png", label: "PNG" },
    { value: "jpeg", label: "JPEG" },
    { value: "webp", label: "WebP" },
  ] as const;

  return (
    <ToolShell
      title={meta.title}
      description={meta.description}
      icon={meta.icon}
      mode="browser"
      limits={
        <>
          Up to {IMAGE_LIMITS.maxBatchFiles} images,{" "}
          {formatBytes(IMAGE_LIMITS.maxBatchBytes)} per batch and{" "}
          {IMAGE_LIMITS.maxDimension} px per side. Image data never leaves this
          browser tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Supported formats
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Input: PNG, JPEG, WebP, GIF (first frame), BMP. Output: PNG, JPEG,
              WebP. TIFF, HEIC and SVG are rejected because no audited browser
              decoder is bundled.
            </p>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Transparency and orientation
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              PNG and WebP can preserve alpha. JPEG has no alpha channel, so
              transparent pixels are flattened onto white. EXIF orientation is
              applied before resizing and encoding.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name:
                result.outputs.length === 1
                  ? result.outputs[0].name
                  : result.archive?.name ?? "images.zip",
              mimeType:
                result.outputs.length === 1
                  ? result.outputs[0].mimeType
                  : "application/zip",
              size:
                result.outputs.length === 1
                  ? result.outputs[0].bytes.byteLength
                  : result.archive?.size ?? 0,
              objectUrl:
                result.outputs.length === 1
                  ? (resultUrlRef.current ?? undefined)
                  : undefined,
              files:
                result.outputs.length > 1
                  ? result.outputs.map((output) => ({
                      name: output.name,
                      mimeType: output.mimeType,
                      bytes: output.bytes,
                      size: output.bytes.byteLength,
                    }))
                  : undefined,
              archive: result.archive
                ? {
                    name: result.archive.name,
                    mimeType: "application/zip",
                    bytes: result.archive.bytes,
                    size: result.archive.size,
                  }
                : undefined,
            }}
            onReset={reset}
            title={`${result.outputs.length} image${result.outputs.length === 1 ? "" : "s"} ready`}
          />
          <ConversionSummary summary={result.summary} title="Image result" />
          <div className="mt-2 flex flex-wrap gap-2">
            {result.outputs.map((output) => (
              <Badge key={output.name} tone="neutral">
                {output.name} · {output.width}×{output.height}
              </Badge>
            ))}
          </div>
          <ConversionWarnings warnings={result.warnings} />
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {entries.length === 0 ? (
        <ToolStep
          step={1}
          title="Choose images"
          description="Drop one or more images. APOS checks the binary signature, decodes the image locally and rejects files that do not match their extension."
        >
          <ConversionDropzone
            accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,image/png,image/jpeg,image/webp,image/gif,image/bmp"
            onFiles={(files) => void addFiles(files)}
            multiple
            disabled={adding || running}
            title="Drop images to process"
            hint="PNG, JPEG, WebP, GIF or BMP · browser-local"
            note="Batch ZIP for multiple outputs · no upload"
            icon={meta.icon}
            inputLabel="Choose images"
          />
          {adding ? (
            <p className="mt-2 text-[12.5px] text-muted">Reading image metadata…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-text">
                  {entries.length} image{entries.length === 1 ? "" : "s"} selected
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  {formatBytes(entries.reduce((sum, entry) => sum + entry.size, 0))}{" "}
                  total · {IMAGE_LIMITS.maxBatchFiles - entries.length} slots left
                </p>
              </div>
              <button
                type="button"
                onClick={reset}
                className={buttonClasses("ghost", "sm")}
              >
                Replace images
              </button>
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="min-w-0 rounded-[8px] border border-border bg-surface-2 p-2"
                >
                  <div className="flex items-start gap-2">
                    <img
                      src={entry.previewUrl}
                      alt={entry.name}
                      className="size-14 shrink-0 rounded-[5px] border border-border bg-white object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-text">
                        {entry.name}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-faint">
                        {entry.info.width}×{entry.info.height} ·{" "}
                        {IMAGE_FORMAT_LABELS[entry.info.format]} ·{" "}
                        {formatBytes(entry.size)}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.id)}
                        disabled={running}
                        className="mt-1 text-[11.5px] font-medium text-danger hover:underline disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <ToolStep
            step={2}
            title={meta.action}
            description="Choose the output settings. Browser canvas encoding is used; no image is sent to an external service."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OptionField label="Output format">
                <SegmentedOptions
                  label="Output format"
                  value={outputFormat}
                  onChange={(value) => setOutputFormat(value as ImageOutputFormat)}
                  options={outputOptions.slice()}
                />
              </OptionField>
              {operation !== "resize" || outputFormat !== "png" ? (
                <OptionField
                  label="Encoding quality"
                  hint={
                    outputFormat === "png"
                      ? "PNG is lossless; quality does not apply."
                      : "Lower quality produces a smaller lossy file."
                  }
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={quality}
                      onChange={(event) => setQuality(Number(event.target.value))}
                      disabled={running || outputFormat === "png"}
                      className="min-w-0 flex-1 accent-[var(--color-accent)]"
                      aria-label="Image quality"
                    />
                    <span className="w-10 text-right text-[12px] tabular-nums text-muted">
                      {outputFormat === "png" ? "—" : `${quality}%`}
                    </span>
                  </div>
                </OptionField>
              ) : null}
              {operation === "compress" ? (
                <OptionField
                  label="Maximum dimension"
                  hint="Downscale before encoding. 100% keeps the current dimensions."
                >
                  <SegmentedOptions
                    label="Maximum image dimension"
                    value={String(maxDimensionPercent)}
                    onChange={(value) => setMaxDimensionPercent(Number(value))}
                    options={[
                      { value: "100", label: "100%" },
                      { value: "75", label: "75%" },
                      { value: "50", label: "50%" },
                      { value: "25", label: "25%" },
                    ]}
                  />
                </OptionField>
              ) : null}
              {operation === "resize" ? (
                <>
                  <OptionField label="Resize method">
                    <SegmentedOptions
                      label="Resize method"
                      value={resizeMode}
                      onChange={(value) =>
                        setResizeMode(value as "dimensions" | "percentage")
                      }
                      options={[
                        { value: "dimensions", label: "Pixels" },
                        { value: "percentage", label: "Percentage" },
                      ]}
                    />
                  </OptionField>
                  {resizeMode === "dimensions" ? (
                    <>
                      <OptionField label="Width (px)">
                        <input
                          type="number"
                          min={1}
                          max={IMAGE_LIMITS.maxOutputDimension}
                          value={width}
                          onChange={(event) => setWidth(Number(event.target.value))}
                          disabled={running}
                          aria-label="Resize width"
                          className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                        />
                      </OptionField>
                      <OptionField label="Height (px)">
                        <input
                          type="number"
                          min={1}
                          max={IMAGE_LIMITS.maxOutputDimension}
                          value={height}
                          onChange={(event) => setHeight(Number(event.target.value))}
                          disabled={running}
                          aria-label="Resize height"
                          className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                        />
                      </OptionField>
                      <label className="flex items-center gap-2 pt-6 text-[12.5px] text-text">
                        <input
                          type="checkbox"
                          checked={maintainAspect}
                          onChange={(event) => setMaintainAspect(event.target.checked)}
                          disabled={running}
                          className="size-3.5 accent-[var(--color-accent)]"
                        />
                        Keep aspect ratio
                      </label>
                    </>
                  ) : (
                    <OptionField label="Scale percentage">
                      <input
                        type="number"
                        min={1}
                        max={400}
                        value={percentage}
                        onChange={(event) => setPercentage(Number(event.target.value))}
                        disabled={running}
                        aria-label="Scale percentage"
                        className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                      />
                    </OptionField>
                  )}
                </>
              ) : null}
            </div>
            <ConversionNote>
              {operation === "compress"
                ? "The result reports actual bytes saved or growth. PNG may not shrink; lossy quality applies only to JPEG and WebP."
                : operation === "resize"
                  ? "Dimensions are applied to every selected image. Aspect ratio is preserved when enabled."
                  : "Alpha is preserved for PNG/WebP. JPEG output flattens transparency onto white."}
            </ConversionNote>
          </ToolStep>

          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[11.5px] text-faint">
              Images are decoded and re-encoded by your browser. No image bytes
              are sent to APOS or any external service.
            </p>
          </ConversionPrivacyDisclosure>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">{meta.action}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {entries.length} image(s) · {outputFormat.toUpperCase()} output
                  {entries.length > 1 ? " · ZIP included" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || entries.length === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name={meta.icon} className="size-4" />
                {meta.action}
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
