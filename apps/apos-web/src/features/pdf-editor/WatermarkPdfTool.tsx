import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import {
  SegmentedOptions,
  ToggleOption,
} from "@/components/conversion/ConversionOptions";
import { PdfPageSelection } from "@/components/pdf-editor/PdfPageSelection";
import {
  PageNavigation,
  PdfEditorToolbar,
  ZoomControls,
} from "@/components/pdf-editor/PdfEditorChrome";
import { PdfDocumentViewer } from "@/components/pdf-editor/PdfDocumentViewer";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import type {
  EditorAlignment,
  EditorFontId,
  WatermarkPosition,
  WatermarkTextOptions,
} from "@/core/pdf/pdf-editor-types";
import { validateImageFile } from "@/core/conversion/images-to-pdf";

const FONT_STACKS: Record<EditorFontId, string> = {
  helvetica: "Helvetica, Arial, sans-serif",
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};

const POSITIONS: Array<{ value: WatermarkPosition; label: string }> = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top centre" },
  { value: "top-right", label: "Top right" },
  { value: "middle-left", label: "Middle left" },
  { value: "center", label: "Centre" },
  { value: "middle-right", label: "Middle right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom centre" },
  { value: "bottom-right", label: "Bottom right" },
];

function measureLine(text: string, fontSize: number, family: EditorFontId): number {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return text.length * fontSize * 0.55;
  context.font = `${fontSize}px ${FONT_STACKS[family]}`;
  return context.measureText(text).width;
}

function anchor(
  position: WatermarkPosition,
  width: number,
  height: number,
  margin: number,
  pageWidth: number,
  pageHeight: number,
) {
  const horizontal = position.includes("left")
    ? "left"
    : position.includes("right")
      ? "right"
      : "center";
  const vertical = position.startsWith("top")
    ? "top"
    : position.startsWith("bottom")
      ? "bottom"
      : "middle";
  return {
    x:
      horizontal === "left"
        ? margin
        : horizontal === "right"
          ? pageWidth - margin - width
          : (pageWidth - width) / 2,
    y:
      vertical === "top"
        ? margin
        : vertical === "bottom"
          ? pageHeight - margin - height
          : (pageHeight - height) / 2,
    width,
    height,
  };
}

interface WatermarkPreviewProps {
  scale: number;
  pageWidth: number;
  pageHeight: number;
  kind: "text" | "image";
  text: string;
  font: EditorFontId;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  position: WatermarkPosition;
  margin: number;
  tiled: boolean;
  tileSpacing: number;
  align: EditorAlignment;
  imageUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  imageAspect: number;
  maintainAspect: boolean;
}

function WatermarkPreview(props: WatermarkPreviewProps) {
  const {
    scale,
    pageWidth,
    pageHeight,
    kind,
    text,
    font,
    fontSize,
    color,
    opacity,
    rotation,
    position,
    margin,
    tiled,
    tileSpacing,
    align,
    imageUrl,
    imageWidth,
    imageHeight,
    imageAspect,
    maintainAspect,
  } = props;

  const textMetrics = useMemo(() => {
    const lines = text.split(/\r?\n/);
    const widths = lines.map((line) => measureLine(line || " ", fontSize, font));
    return {
      lines,
      width: Math.max(20, ...widths) + 12,
      height: Math.max(1, lines.length) * fontSize * 1.3 + 8,
    };
  }, [text, fontSize, font]);

  if (kind === "image") {
    if (!imageUrl) return null;
    let width = imageWidth;
    let height = imageHeight;
    if (maintainAspect && width > 0) {
      height = width * imageAspect;
    } else {
      width = width > 0 ? width : 200;
      height = height > 0 ? height : 200;
    }
    const box = anchor(position, width, height, margin, pageWidth, pageHeight);
    return (
      <img
        src={imageUrl}
        alt="Watermark preview"
        className="pointer-events-none absolute"
        style={{
          left: box.x * scale,
          top: box.y * scale,
          width: box.width * scale,
          height: box.height * scale,
          opacity,
          transform: `rotate(${rotation}deg)`,
        }}
      />
    );
  }

  const box = anchor(
    position,
    textMetrics.width,
    textMetrics.height,
    margin,
    pageWidth,
    pageHeight,
  );
  if (tiled) {
    const spacing = Math.max(
      tileSpacing,
      textMetrics.width + 16,
      textMetrics.height + 16,
    );
    const columns = Math.max(1, Math.ceil(pageWidth / spacing));
    const rows = Math.max(1, Math.ceil(pageHeight / spacing));
    const tiles: ReactElement[] = [];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        tiles.push(
          <span
            key={`${row}-${column}`}
            className="pointer-events-none absolute whitespace-pre-wrap text-center"
            style={{
              left:
                ((column + 0.5) * (pageWidth / columns) -
                  textMetrics.width / 2) *
                scale,
              top:
                ((row + 0.5) * (pageHeight / rows) -
                  textMetrics.height / 2) *
                scale,
              width: textMetrics.width * scale,
              color,
              opacity,
              fontFamily: FONT_STACKS[font],
              fontSize: fontSize * scale,
              lineHeight: 1.2,
              transform: `rotate(${rotation}deg)`,
            }}
          >
            {text}
          </span>,
        );
      }
    }
    return <>{tiles}</>;
  }

  return (
    <div
      className="pointer-events-none absolute whitespace-pre-wrap"
      style={{
        left: box.x * scale,
        top: box.y * scale,
        width: box.width * scale,
        color,
        opacity,
        fontFamily: FONT_STACKS[font],
        fontSize: fontSize * scale,
        lineHeight: 1.2,
        textAlign: align,
        transform: `rotate(${rotation}deg)`,
      }}
    >
      {text}
    </div>
  );
}

export function WatermarkPdfTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [pages, setPages] = useState<Set<number>>(new Set());
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [kind, setKind] = useState<"text" | "image">("text");
  const [text, setText] = useState("CONFIDENTIAL");
  const [font, setFont] = useState<EditorFontId>("helvetica");
  const [fontSize, setFontSize] = useState(48);
  const [color, setColor] = useState("#B42318");
  const [opacity, setOpacity] = useState(0.18);
  const [rotation, setRotation] = useState(45);
  const [position, setPosition] = useState<WatermarkPosition>("center");
  const [margin, setMargin] = useState(36);
  const [tiled, setTiled] = useState(false);
  const [tileSpacing, setTileSpacing] = useState(180);
  const [align, setAlign] = useState<EditorAlignment>("center");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageBytes, setImageBytes] = useState<Uint8Array | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageWidth, setImageWidth] = useState(180);
  const [imageHeight, setImageHeight] = useState(135);
  const [imageAspect, setImageAspect] = useState(0.75);
  const [maintainAspect, setMaintainAspect] = useState(true);
  const imageUrlRef = useRef<string | null>(null);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  useEffect(
    () => () => {
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    },
    [],
  );

  const pageDisplay = selected
    ? (() => {
        const page = selected.inspection.pages[pageNumber - 1];
        if (!page) return { width: 595, height: 842 };
        return page.rotation % 180 === 0
          ? { width: page.width, height: page.height }
          : { width: page.height, height: page.width };
      })()
    : { width: 595, height: 842 };

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      setPageCount(inspected.pageCount);
      setPageNumber(1);
      setPages(new Set(Array.from({ length: inspected.pageCount }, (_, i) => i + 1)));
    } catch (cause) {
      setSelected(null);
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    reset();
    setSelected(null);
    setPages(new Set());
    setPageCount(0);
    setPageNumber(1);
    setFileError(null);
  };

  const selectImage = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileError(null);
    try {
      const validation = await validateImageFile(file);
      if (validation.format === "webp") {
        throw new Error("Watermark images must be PNG or JPEG.");
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
      const url = URL.createObjectURL(file);
      imageUrlRef.current = url;
      setImageFile(file);
      setImageBytes(bytes);
      setImageUrl(url);
      setImageWidth(180);
      setImageHeight(180 * (validation.height / validation.width));
      setImageAspect(validation.height / validation.width);
      setKind("image");
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const exportWatermark = async () => {
    if (!selected) return;
    if (pages.size === 0) {
      setFileError(
        toConversionError(new Error("Select at least one page for the watermark.")),
      );
      return;
    }
    if (kind === "image" && (!imageBytes || !imageFile)) {
      setFileError(toConversionError(new Error("Choose a PNG or JPEG watermark image.")));
      return;
    }
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      const pageIndices = [...pages].sort((a, b) => a - b).map((page) => page - 1);
      if (kind === "text") {
        const options: WatermarkTextOptions = {
          kind: "text",
          pages: pageIndices,
          text,
          font,
          fontSize,
          color,
          opacity,
          rotation,
          position,
          margin,
          tiled,
          tileSpacing,
          align,
        };
        await run("watermark", [input], options);
      } else if (imageBytes) {
        await run("watermark", [input], {
          kind: "image",
          pages: pageIndices,
          imageBytes,
          mimeType: imageFile?.type === "image/jpeg" ? "image/jpeg" : "image/png",
          imageWidth,
          imageHeight: maintainAspect ? imageWidth * imageAspect : imageHeight,
          maintainAspect,
          opacity,
          rotation,
          position,
          margin,
        });
      }
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Watermark PDF"
      description="Stamp real vector text or an embedded image across all or selected pages. The original page content is preserved."
      icon="ShieldCheck"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxEditorPages} pages. Text uses PDF standard fonts;
          image watermarks accept PNG/JPEG.
        </>
      }
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">Preview & export</h2>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Preview is drawn over the rendered page. Export draws the same
            watermark as vector text or an embedded image and validates the new
            PDF. The source file is never overwritten.
          </p>
        </Card>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="Watermarked PDF is ready"
        />
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!selected ? (
        <ToolStep
          step={1}
          title="Choose a PDF"
          description="The document is rendered locally. Nothing is uploaded."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to watermark"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading PDF…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <PdfEditorToolbar>
            <PageNavigation
              pageNumber={pageNumber}
              pageCount={pageCount || selected.pageCount}
              onChange={setPageNumber}
            />
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <ZoomControls
              zoom={zoom}
              onZoom={(next) => {
                setFitWidth(false);
                setZoom(next);
              }}
              fitWidth={fitWidth}
              onFitWidth={setFitWidth}
            />
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <button
              type="button"
              onClick={clearAll}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11px]")}
            >
              Replace file
            </button>
          </PdfEditorToolbar>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[230px_minmax(0,1fr)_320px]">
            <Card className="order-2 xl:order-1">
              <h2 className="text-[13px] font-semibold text-text">Pages</h2>
              <div className="mt-2">
                <PdfThumbnailGrid
                  file={selected.file}
                  maxPages={80}
                  selected={pages}
                  onToggle={(page) =>
                    setPages((current) => {
                      const next = new Set(current);
                      if (next.has(page)) next.delete(page);
                      else next.add(page);
                      return next;
                    })
                  }
                  compact
                  label="Click pages to include"
                />
              </div>
            </Card>

            <div className="order-1 min-w-0 xl:order-2">
              <PdfDocumentViewer
                file={selected.file}
                pageNumber={pageNumber}
                zoom={zoom}
                fitWidth={fitWidth}
                onPageCount={setPageCount}
                renderOverlay={(view) => (
                  <WatermarkPreview
                    scale={view.scale}
                    pageWidth={pageDisplay.width}
                    pageHeight={pageDisplay.height}
                    kind={kind}
                    text={text}
                    font={font}
                    fontSize={fontSize}
                    color={color}
                    opacity={opacity}
                    rotation={rotation}
                    position={position}
                    margin={margin}
                    tiled={tiled}
                    tileSpacing={tileSpacing}
                    align={align}
                    imageUrl={imageUrl}
                    imageWidth={imageWidth}
                    imageHeight={imageHeight}
                    imageAspect={imageAspect}
                    maintainAspect={maintainAspect}
                  />
                )}
              />
              <div className="mt-2 text-[11px] text-muted">
                Previewing page {pageNumber} of {pageCount || selected.pageCount} ·{" "}
                {pages.size} page(s) selected
              </div>
            </div>

            <Card className="order-3">
              <h2 className="text-[13px] font-semibold text-text">Watermark</h2>
              <div className="mt-2">
                <SegmentedOptions
                  label="Watermark type"
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "text", label: "Text" },
                    { value: "image", label: "Image" },
                  ]}
                />
              </div>

              {kind === "text" ? (
                <div className="mt-3 space-y-2.5">
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Text</span>
                    <input
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      aria-label="Watermark text"
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[11.5px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Font</span>
                      <select
                        value={font}
                        onChange={(event) => setFont(event.target.value as EditorFontId)}
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      >
                        <option value="helvetica">Helvetica</option>
                        <option value="times">Times</option>
                        <option value="courier">Courier</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">
                        Size ({fontSize}pt)
                      </span>
                      <input
                        type="number"
                        min={6}
                        max={240}
                        value={fontSize}
                        onChange={(event) =>
                          setFontSize(Math.max(6, Number(event.target.value) || 6))
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Colour</span>
                      <input
                        type="color"
                        value={color}
                        onChange={(event) => setColor(event.target.value)}
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface p-1"
                        aria-label="Watermark colour"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">
                        Opacity {Math.round(opacity * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={opacity}
                        onChange={(event) => setOpacity(Number(event.target.value))}
                        className="mt-2 w-full accent-[var(--color-accent)]"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Rotation</span>
                      <input
                        type="number"
                        min={-180}
                        max={180}
                        value={rotation}
                        onChange={(event) => setRotation(Number(event.target.value) || 0)}
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Position</span>
                      <select
                        value={position}
                        onChange={(event) =>
                          setPosition(event.target.value as WatermarkPosition)
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      >
                        {POSITIONS.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setRotation(45)}
                      className={buttonClasses("ghost", "sm", "h-7 px-2 text-[10.5px]")}
                    >
                      Diagonal 45°
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation(0)}
                      className={buttonClasses("ghost", "sm", "h-7 px-2 text-[10.5px]")}
                    >
                      Horizontal
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation(90)}
                      className={buttonClasses("ghost", "sm", "h-7 px-2 text-[10.5px]")}
                    >
                      Vertical
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Margin (pt)</span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={margin}
                        onChange={(event) =>
                          setMargin(Math.max(0, Number(event.target.value) || 0))
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Alignment</span>
                      <select
                        value={align}
                        onChange={(event) =>
                          setAlign(event.target.value as EditorAlignment)
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </label>
                  </div>
                  <ToggleOption
                    checked={tiled}
                    onChange={setTiled}
                    label="Repeated watermark pattern"
                    hint="Tile the text across each selected page."
                  />
                  {tiled ? (
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">
                        Tile spacing ({tileSpacing}pt)
                      </span>
                      <input
                        type="range"
                        min={60}
                        max={400}
                        step={10}
                        value={tileSpacing}
                        onChange={(event) => setTileSpacing(Number(event.target.value))}
                        className="mt-2 w-full accent-[var(--color-accent)]"
                      />
                    </label>
                  ) : null}
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {!imageFile ? (
                    <ConversionDropzone
                      accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                      onFiles={(files) => void selectImage(files)}
                      title="Add a watermark image"
                      hint="PNG or JPEG"
                      note="Image stays in this browser tab"
                      icon="Image"
                      inputLabel="Choose watermark image"
                    />
                  ) : (
                    <div className="rounded-[7px] border border-border bg-surface-2 p-2">
                      <img
                        src={imageUrl ?? ""}
                        alt="Selected watermark"
                        className="mx-auto max-h-24 object-contain"
                      />
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[10.5px] text-muted">
                          {imageFile.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
                            imageUrlRef.current = null;
                            setImageFile(null);
                            setImageBytes(null);
                            setImageUrl(null);
                          }}
                          className={buttonClasses("ghost", "sm", "h-7 px-2 text-[10.5px] text-danger")}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Width (pt)</span>
                      <input
                        type="number"
                        min={12}
                        value={imageWidth}
                        onChange={(event) =>
                          setImageWidth(Math.max(12, Number(event.target.value) || 12))
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Height (pt)</span>
                      <input
                        type="number"
                        min={12}
                        value={imageHeight}
                        disabled={maintainAspect}
                        onChange={(event) =>
                          setImageHeight(Math.max(12, Number(event.target.value) || 12))
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none disabled:opacity-60 focus:border-accent/50"
                      />
                    </label>
                  </div>
                  <ToggleOption
                    checked={maintainAspect}
                    onChange={setMaintainAspect}
                    label="Maintain aspect ratio"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Opacity</span>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={opacity}
                        onChange={(event) => setOpacity(Number(event.target.value))}
                        className="mt-2 w-full accent-[var(--color-accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Rotation</span>
                      <input
                        type="number"
                        min={-180}
                        max={180}
                        value={rotation}
                        onChange={(event) => setRotation(Number(event.target.value) || 0)}
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Position</span>
                    <select
                      value={position}
                      onChange={(event) =>
                        setPosition(event.target.value as WatermarkPosition)
                      }
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                    >
                      {POSITIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Margin (pt)</span>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={margin}
                      onChange={(event) =>
                        setMargin(Math.max(0, Number(event.target.value) || 0))
                      }
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                </div>
              )}
            </Card>
          </div>

          <Card>
            <PdfPageSelection
              pageCount={pageCount || selected.pageCount}
              selected={pages}
              onChange={setPages}
              label="Apply to"
              disabled={running}
            />
          </Card>

          <ConversionPrivacyDisclosure mode="browser" />

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Apply the watermark
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Generates a new PDF and validates it before download.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportWatermark()}
                disabled={
                  running ||
                  pages.size === 0 ||
                  (kind === "text" && !text.trim()) ||
                  (kind === "image" && !imageBytes)
                }
                className={buttonClasses("primary", "md")}
              >
                <Icon name="ShieldCheck" className="size-4" />
                Export watermarked PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
