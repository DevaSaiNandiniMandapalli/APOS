import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { ConversionNote, OptionField, SegmentedOptions, ToggleOption } from "@/components/conversion/ConversionOptions";
import { PdfPageSelection } from "@/components/pdf-editor/PdfPageSelection";
import { PageNavigation, PdfEditorToolbar, ZoomControls } from "@/components/pdf-editor/PdfEditorChrome";
import { PdfDocumentViewer } from "@/components/pdf-editor/PdfDocumentViewer";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import type {
  EditorAlignment,
  EditorFontId,
  PageNumberFormat,
  PageNumberOptions,
} from "@/core/pdf/pdf-editor-types";

const FONT_STACKS: Record<EditorFontId, string> = {
  helvetica: "Helvetica, Arial, sans-serif",
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};

const POSITIONS = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top centre" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom centre" },
  { value: "bottom-right", label: "Bottom right" },
] as const;

function numberLabel(
  number: number,
  total: number,
  format: PageNumberFormat,
  custom: string,
  prefix: string,
  suffix: string,
) {
  const value =
    format === "current"
      ? String(number)
      : format === "current-total"
        ? `${number} / ${total}`
        : (custom.trim() || "{n}")
            .replace(/\{n\}/g, String(number))
            .replace(/\{total\}/g, String(total))
            .replace(/\{page\}/g, String(number));
  return `${prefix}${value}${suffix}`;
}

export function PageNumbersTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [pages, setPages] = useState<Set<number>>(new Set());
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [startNumber, setStartNumber] = useState(1);
  const [offset, setOffset] = useState(0);
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [format, setFormat] = useState<PageNumberFormat>("current");
  const [customFormat, setCustomFormat] = useState("{n} / {total}");
  const [font, setFont] = useState<EditorFontId>("helvetica");
  const [fontSize, setFontSize] = useState(11);
  const [color, setColor] = useState("#333333");
  const [opacity, setOpacity] = useState(1);
  const [align, setAlign] = useState<EditorAlignment>("center");
  const [position, setPosition] = useState<(typeof POSITIONS)[number]["value"]>("bottom-center");
  const [margin, setMargin] = useState(28);
  const [skipCover, setSkipCover] = useState(false);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const orderedPages = useMemo(
    () =>
      [...pages]
        .sort((a, b) => a - b)
        .filter((page) => !skipCover || page !== 1),
    [pages, skipCover],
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

  useEffect(() => {
    if (!skipCover) return;
    setPages((current) => {
      if (!current.has(1)) return current;
      const next = new Set(current);
      next.delete(1);
      return next;
    });
  }, [skipCover]);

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

  const optionsForExport = (): PageNumberOptions | null => {
    if (!selected || orderedPages.length === 0) return null;
    return {
      pages: orderedPages.map((page) => page - 1),
      startNumber,
      offset,
      prefix,
      suffix,
      format,
      customFormat,
      font,
      fontSize,
      color,
      opacity,
      align,
      position,
      margin,
      totalPages: selected.pageCount,
    };
  };

  const exportPdf = async () => {
    if (!selected) return;
    const options = optionsForExport();
    if (!options) {
      setFileError(toConversionError(new Error("Select at least one page.")));
      return;
    }
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      await run("add-page-numbers", [input], options);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const previewOrdinal = orderedPages.indexOf(pageNumber);
  const previewText =
    previewOrdinal >= 0
      ? numberLabel(
          startNumber + previewOrdinal + offset,
          selected?.pageCount ?? 1,
          format,
          customFormat,
          prefix,
          suffix,
        )
      : "";

  const previewOverlay = (scale: number): ReactNode => {
    if (!previewText) return null;
    const textWidth = previewText.length * fontSize * 0.55;
    const x =
      align === "left"
        ? margin
        : align === "right"
          ? pageDisplay.width - margin - textWidth
          : (pageDisplay.width - textWidth) / 2;
    const baseline =
      position.startsWith("top")
        ? margin + fontSize
        : pageDisplay.height - margin;
    return (
      <span
        className="pointer-events-none absolute whitespace-nowrap"
        style={{
          left: x * scale,
          top: (baseline - fontSize) * scale,
          color,
          opacity,
          fontFamily: FONT_STACKS[font],
          fontSize: fontSize * scale,
          lineHeight: 1.2,
        }}
      >
        {previewText}
      </span>
    );
  };

  return (
    <ToolShell
      title="Add Page Numbers"
      description="Add real, selectable page numbers to all or selected pages with custom starts, formats and positions."
      icon="Hash"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxEditorPages} pages. Numbering respects each
          page's size and rotation.
        </>
      }
      aside={
        <Card>
          <h2 className="text-[14px] font-semibold text-text">Numbering logic</h2>
          <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
            <li>Start number applies to the first selected page.</li>
            <li>Offset is added to every selected page number.</li>
            <li>Total pages is the full document page count.</li>
            <li>Cover skip removes page 1 from the selection.</li>
            <li>Fonts are standard PDF fonts (WinAnsi).</li>
          </ul>
        </Card>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="Numbered PDF is ready"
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
          description="The PDF stays in this browser tab."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to number"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[12.5px] text-muted">Reading PDF…</p>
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
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[12px]")}
            >
              Replace file
            </button>
          </PdfEditorToolbar>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[230px_minmax(0,1fr)_310px]">
            <Card className="order-2 xl:order-1">
              <h2 className="text-[14px] font-semibold text-text">Pages</h2>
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
                  label="Click pages to number"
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
                renderOverlay={(view) => previewOverlay(view.scale)}
              />
              <div className="mt-2 text-[12px] text-muted">
                Page {pageNumber} of {pageCount || selected.pageCount} ·{" "}
                {pages.size} page(s) selected
              </div>
            </div>
            <Card className="order-3">
              <h2 className="text-[14px] font-semibold text-text">Numbering</h2>
              <div className="mt-2 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Start at</span>
                    <input
                      type="number"
                      value={startNumber}
                      aria-label="Starting number"
                      onChange={(event) => setStartNumber(Number(event.target.value) || 1)}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Offset</span>
                    <input
                      type="number"
                      value={offset}
                      aria-label="Numbering offset"
                      onChange={(event) => setOffset(Number(event.target.value) || 0)}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                </div>
                <OptionField label="Format">
                  <SegmentedOptions
                    label="Numbering format"
                    value={format}
                    onChange={setFormat}
                    options={[
                      { value: "current", label: "Current" },
                      { value: "current-total", label: "Current / total" },
                      { value: "custom", label: "Custom" },
                    ]}
                  />
                </OptionField>
                {format === "custom" ? (
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">
                      Custom format
                    </span>
                    <input
                      value={customFormat}
                      onChange={(event) => setCustomFormat(event.target.value)}
                      placeholder="{n} of {total}"
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-2 font-mono text-[12px] text-text outline-none focus:border-accent/50"
                    />
                    <span className="mt-0.5 block text-[11px] text-faint">
                      Use {"{n}"} and {"{total}"}.
                    </span>
                  </label>
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Prefix</span>
                    <input
                      value={prefix}
                      onChange={(event) => setPrefix(event.target.value)}
                      placeholder="Page "
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Suffix</span>
                    <input
                      value={suffix}
                      onChange={(event) => setSuffix(event.target.value)}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Font</span>
                    <select
                      value={font}
                      onChange={(event) => setFont(event.target.value as EditorFontId)}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    >
                      <option value="helvetica">Helvetica</option>
                      <option value="times">Times</option>
                      <option value="courier">Courier</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Size</span>
                    <input
                      type="number"
                      min={6}
                      max={72}
                      value={fontSize}
                      onChange={(event) => setFontSize(Math.max(6, Number(event.target.value) || 6))}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Colour</span>
                    <input
                      type="color"
                      value={color}
                      onChange={(event) => setColor(event.target.value)}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface p-1"
                      aria-label="Page number colour"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Opacity</span>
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
                    <span className="text-[11.5px] font-medium text-faint">Position</span>
                    <select
                      value={position}
                      onChange={(event) =>
                        setPosition(event.target.value as typeof position)
                      }
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    >
                      {POSITIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Alignment</span>
                    <select
                      value={align}
                      onChange={(event) => setAlign(event.target.value as EditorAlignment)}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>
                <label className="block">
                  <span className="text-[11.5px] font-medium text-faint">Margin (pt)</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={margin}
                    onChange={(event) => setMargin(Math.max(0, Number(event.target.value) || 0))}
                    className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                  />
                </label>
                <ToggleOption
                  checked={skipCover}
                  onChange={setSkipCover}
                  label="Skip cover page"
                  hint="Remove page 1 from the numbering selection."
                />
                <ConversionNote>
                  Numbering starts at the first selected page. If you select pages
                  sparsely, the preview and export use selection order.
                </ConversionNote>
              </div>
            </Card>
          </div>

          <Card>
            <PdfPageSelection
              pageCount={pageCount || selected.pageCount}
              selected={pages}
              onChange={setPages}
              label="Number pages"
              disabled={running}
            />
          </Card>

          <ConversionPrivacyDisclosure mode="browser" />

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Add page numbers
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Generates a new PDF and validates it before download.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportPdf()}
                disabled={running || pages.size === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Hash" className="size-4" />
                Export numbered PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
