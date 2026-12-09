import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionNote, OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import {
  createPdfFromImages,
  validateImageFile,
  type ImageEncoding,
  type ImageFit,
  type ImageOrientation,
  type ImagePageSize,
} from "@/core/conversion/images-to-pdf";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";

interface ImageEntry {
  id: string;
  file: File;
  name: string;
  size: number;
  width: number;
  height: number;
  rotation: number;
  previewUrl: string;
}

export function ImagesToPdfTool() {
  const [images, setImages] = useState<ImageEntry[]>([]);
  const [adding, setAdding] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const [pageSize, setPageSize] = useState<ImagePageSize>("a4");
  const [orientation, setOrientation] = useState<ImageOrientation>("portrait");
  const [fit, setFit] = useState<ImageFit>("contain");
  const [margin, setMargin] = useState(24);
  const [encoding, setEncoding] = useState<ImageEncoding>("jpeg");
  const [quality, setQuality] = useState(90);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    name: string;
    pageCount: number;
    warnings: string[];
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const addFiles = async (incoming: File[]) => {
    setError(null);
    setResult(null);
    const room = CONVERSION_LIMITS.imagesToPdfMaxFiles - images.length;
    if (room <= 0) {
      setError(
        new ConversionError(
          "too-many-files",
          `Images to PDF accepts at most ${CONVERSION_LIMITS.imagesToPdfMaxFiles} images.`,
        ),
      );
      return;
    }
    const incomingBytes = incoming.reduce((sum, file) => sum + file.size, 0);
    const existingBytes = images.reduce((sum, image) => sum + image.size, 0);
    if (existingBytes + incomingBytes > CONVERSION_LIMITS.imagesTotalBytes) {
      setError(
        new ConversionError(
          "total-too-large",
          "The selected images exceed the 150 MB total limit.",
        ),
      );
      return;
    }

    setAdding(true);
    const additions: ImageEntry[] = [];
    try {
      for (const file of incoming.slice(0, room)) {
        try {
          const validation = await validateImageFile(file);
          const previewUrl = URL.createObjectURL(file);
          urlsRef.current.push(previewUrl);
          additions.push({
            id: crypto.randomUUID(),
            file,
            name: file.name,
            size: file.size,
            width: validation.width,
            height: validation.height,
            rotation: 0,
            previewUrl,
          });
        } catch (cause) {
          setError(toConversionError(cause));
        }
      }
      if (additions.length > 0) {
        setImages((current) => [...current, ...additions]);
      }
    } finally {
      setAdding(false);
    }
  };

  const removeImage = (id: string) => {
    setImages((current) => {
      const removed = current.find((image) => image.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
        urlsRef.current = urlsRef.current.filter(
          (url) => url !== removed.previewUrl,
        );
      }
      return current.filter((image) => image.id !== id);
    });
    setResult(null);
    setError(null);
  };

  const rotate = (id: string) => {
    setImages((current) =>
      current.map((image) =>
        image.id === id
          ? { ...image, rotation: (image.rotation + 90) % 360 }
          : image,
      ),
    );
    setResult(null);
  };

  const move = (index: number, delta: number) => {
    setImages((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setResult(null);
  };

  const resetAll = () => {
    abortRef.current?.abort();
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
    setImages([]);
    setResult(null);
    setError(null);
    setProgress(null);
    setRunning(false);
  };

  const generate = async () => {
    if (images.length === 0) {
      setError(new ConversionError("no-images", "Add at least one image."));
      return;
    }
    setError(null);
    setResult(null);
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 2,
      message: "Preparing images…",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const prepared = await createPdfFromImages(
        images.map((image) => ({
          file: image.file,
          name: image.name,
          rotation: image.rotation,
        })),
        {
          pageSize,
          orientation,
          fit,
          margin,
          encoding,
          quality: quality / 100,
          baseName: images[0].name,
        },
        { signal: controller.signal, onProgress: setProgress },
      );
      setResult(prepared);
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
        ? { ...current, phase: "cancelled", message: "Image conversion cancelled." }
        : null,
    );
  };

  return (
    <ToolShell
      title="Images to PDF"
      description="Combine PNG, JPEG and WebP images into a paginated PDF with page size, orientation, fit and margin controls."
      icon="Image"
      mode="browser"
      limits={
        <>
          Up to {CONVERSION_LIMITS.imagesToPdfMaxFiles} images, 25 MB each and
          150 MB total. TIFF and HEIC are not decoded in this build.
        </>
      }
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">Image rules</h2>
          <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li>PNG, JPEG and WebP are decoded by the browser.</li>
            <li>Rotation and fit are applied before PDF embedding.</li>
            <li>Contain preserves the whole image; cover crops to fill.</li>
            <li>Images are re-encoded; originals stay untouched.</li>
            <li>Canvas dimensions are capped at 6000 px per side.</li>
          </ul>
        </Card>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.name,
              mimeType: "application/pdf",
              size: result.bytes.byteLength,
              bytes: result.bytes,
            }}
            onReset={resetAll}
            title="Images to PDF is ready"
          />
          <ConversionSummary
            summary={{
              pagesGenerated: result.pageCount,
              images: images.length,
              pageSize,
              orientation,
              fit,
              encoding: encoding.toUpperCase(),
              outputSize: formatBytes(result.bytes.byteLength),
            }}
          />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `image-warning-${index}`,
              message,
            }))}
          />
        </>
      ) : (
        <>
          {error ? <ConversionErrorPanel error={error} /> : null}
          {running && progress ? (
            <ConversionProgressPanel progress={progress} onCancel={cancel} />
          ) : null}

          <ToolStep
            step={1}
            title="Add images"
            description="Choose multiple images. They are decoded locally for validation."
          >
            <ConversionDropzone
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              multiple
              onFiles={(files) => void addFiles(files)}
              disabled={adding || running}
              title="Drop images here"
              hint="PNG, JPEG or WebP · choose multiple files"
              note="The images are processed in this browser tab · originals unchanged"
              icon="Image"
              inputLabel="Choose image files"
            />
            {adding ? (
              <p className="mt-2 text-[11.5px] text-muted">
                Validating images…
              </p>
            ) : null}
          </ToolStep>

          {images.length > 0 ? (
            <>
              <ToolStep
                step={2}
                title="Arrange and rotate"
                description="Drag rows on desktop or use the arrow buttons. Rotation applies to the embedded image."
              >
                <ul className="space-y-2">
                  {images.map((image, index) => (
                    <li
                      key={image.id}
                      draggable={!running}
                      onDragStart={(event) => {
                        setDragging(index);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", String(index));
                      }}
                      onDragEnd={() => setDragging(null)}
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const raw = event.dataTransfer.getData("text/plain");
                        const from = raw === "" ? dragging : Number(raw);
                        if (
                          typeof from === "number" &&
                          Number.isInteger(from) &&
                          from >= 0 &&
                          from < images.length &&
                          from !== index
                        ) {
                          setImages((current) => {
                            const next = [...current];
                            const [moved] = next.splice(from, 1);
                            next.splice(index, 0, moved);
                            return next;
                          });
                          setResult(null);
                        }
                        setDragging(null);
                      }}
                      className="rounded-[9px] border border-border bg-surface p-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-surface-2 text-[11px] font-semibold text-muted">
                          {index + 1}
                        </span>
                        <img
                          src={image.previewUrl}
                          alt={`Preview of ${image.name}`}
                          className="size-14 shrink-0 rounded-[5px] border border-border bg-white object-contain"
                          style={{
                            transform: `rotate(${image.rotation}deg)`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-medium text-text">
                            {image.name}
                          </p>
                          <p className="text-[10.5px] text-faint">
                            {image.width} × {image.height} px ·{" "}
                            {formatBytes(image.size)} · {image.rotation}°
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => rotate(image.id)}
                            disabled={running}
                            className={buttonClasses("ghost", "sm", "size-8 p-0")}
                            aria-label={`Rotate ${image.name} 90 degrees`}
                            title="Rotate 90°"
                          >
                            <Icon name="RotateCw" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => move(index, -1)}
                            disabled={index === 0 || running}
                            className={buttonClasses("ghost", "sm", "size-8 p-0")}
                            aria-label={`Move ${image.name} up`}
                          >
                            <Icon name="ArrowUp" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => move(index, 1)}
                            disabled={index === images.length - 1 || running}
                            className={buttonClasses("ghost", "sm", "size-8 p-0")}
                            aria-label={`Move ${image.name} down`}
                          >
                            <Icon name="ArrowDown" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeImage(image.id)}
                            disabled={running}
                            className={buttonClasses(
                              "ghost",
                              "sm",
                              "size-8 p-0 text-danger",
                            )}
                            aria-label={`Remove ${image.name}`}
                          >
                            <Icon name="X" className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </ToolStep>

              <Card>
                <OptionField label="Page size">
                  <SegmentedOptions
                    label="Page size"
                    value={pageSize}
                    onChange={setPageSize}
                    options={[
                      { value: "a4", label: "A4" },
                      { value: "letter", label: "Letter" },
                      { value: "legal", label: "Legal" },
                      { value: "fit", label: "Fit image" },
                    ]}
                  />
                </OptionField>
                <div className="mt-3">
                  <OptionField label="Orientation">
                    <SegmentedOptions
                      label="Orientation"
                      value={orientation}
                      onChange={setOrientation}
                      options={[
                        { value: "portrait", label: "Portrait" },
                        { value: "landscape", label: "Landscape" },
                      ]}
                    />
                  </OptionField>
                </div>
                <div className="mt-3">
                  <OptionField
                    label="Image fit"
                    hint="Contain keeps the whole image; cover crops to fill the page area."
                  >
                    <SegmentedOptions
                      label="Image fit"
                      value={fit}
                      onChange={setFit}
                      options={[
                        { value: "contain", label: "Contain" },
                        { value: "cover", label: "Cover / fill" },
                      ]}
                    />
                  </OptionField>
                </div>
                <div className="mt-3">
                  <OptionField label="Margin">
                    <SegmentedOptions
                      label="Margin"
                      value={String(margin)}
                      onChange={(value) => setMargin(Number(value))}
                      options={[
                        { value: "0", label: "None" },
                        { value: "18", label: "Small" },
                        { value: "36", label: "Medium" },
                        { value: "54", label: "Large" },
                      ]}
                    />
                  </OptionField>
                </div>
                <div className="mt-3">
                  <OptionField
                    label="Image encoding"
                    hint="JPEG is smaller; PNG is lossless."
                  >
                    <SegmentedOptions
                      label="Image encoding"
                      value={encoding}
                      onChange={setEncoding}
                      options={[
                        { value: "jpeg", label: "JPEG" },
                        { value: "png", label: "PNG" },
                      ]}
                    />
                  </OptionField>
                </div>
                {encoding === "jpeg" ? (
                  <div className="mt-3">
                    <OptionField label={`JPEG quality: ${quality}%`}>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        step={5}
                        value={quality}
                        onChange={(event) => setQuality(Number(event.target.value))}
                        className="w-full accent-[var(--color-accent)]"
                        aria-label="JPEG quality"
                      />
                    </OptionField>
                  </div>
                ) : null}
                <div className="mt-3">
                  <ConversionNote>
                    {pageSize === "fit"
                      ? "Each page matches its image proportions (at 96 DPI) plus the chosen margin."
                      : "Each image is centered on its own page. Contain preserves the full image; cover fills the printable area by cropping."}
                  </ConversionNote>
                </div>
              </Card>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-medium text-text">
                      Create one PDF from {images.length} image
                      {images.length === 1 ? "" : "s"}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      The original image files are not modified.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void generate()}
                    disabled={running || adding || images.length === 0}
                    className={buttonClasses("primary", "md")}
                  >
                    <Icon name="FileText" className="size-4" />
                    Create PDF
                  </button>
                </div>
              </Card>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
