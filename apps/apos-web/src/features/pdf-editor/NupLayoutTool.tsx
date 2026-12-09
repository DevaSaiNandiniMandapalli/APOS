import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { ConversionNote, OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { EditorStatusCard, PageNavigation } from "@/components/pdf-editor/PdfEditorChrome";
import { usePdfThumbnails } from "@/components/pdf-preview/usePdfThumbnails";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import type { NupOptions, NupPaper } from "@/core/pdf/pdf-editor-types";

const N_VALUES = [2, 4, 6, 8, 9, 16] as const;
type NValue = (typeof N_VALUES)[number];

const PAPER_POINTS: Record<Exclude<NupPaper, "CUSTOM">, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  LETTER: [612, 792],
  LEGAL: [612, 1008],
};

function defaultGrid(n: NValue, orientation: "portrait" | "landscape") {
  if (n === 2) return orientation === "landscape" ? [2, 1] : [1, 2];
  if (n === 4) return [2, 2];
  if (n === 6) return orientation === "landscape" ? [3, 2] : [2, 3];
  if (n === 8) return orientation === "landscape" ? [4, 2] : [2, 4];
  if (n === 9) return [3, 3];
  return [4, 4];
}

export function NupLayoutTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [pagesPerSheet, setPagesPerSheet] = useState<NValue>(4);
  const [paper, setPaper] = useState<NupPaper>("A4");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("landscape");
  const [customWidth, setCustomWidth] = useState(595.28);
  const [customHeight, setCustomHeight] = useState(841.89);
  const [columns, setColumns] = useState(2);
  const [rows, setRows] = useState(2);
  const [order, setOrder] = useState<"row" | "column">("row");
  const [margin, setMargin] = useState(18);
  const [gutter, setGutter] = useState(8);
  const [scaling, setScaling] = useState<"contain" | "stretch">("contain");
  const [background, setBackground] = useState("#ffffff");
  const [sheet, setSheet] = useState(1);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();
  const { thumbnails, pageCount } = usePdfThumbnails(selected?.file ?? null, 80);

  const thumbnailMap = useMemo(
    () => new Map(thumbnails.map((thumb) => [thumb.pageNumber - 1, thumb.src])),
    [thumbnails],
  );

  const [paperWidth, paperHeight] = useMemo(() => {
    const [w, h] =
      paper === "CUSTOM" ? [customWidth, customHeight] : PAPER_POINTS[paper];
    return orientation === "landscape" ? [h, w] : [w, h];
  }, [paper, customWidth, customHeight, orientation]);

  const slots = pagesPerSheet;
  const totalPages = pageCount || selected?.pageCount || 0;
  const sheetCount = Math.max(1, Math.ceil(totalPages / slots));

  useEffect(() => {
    const [nextColumns, nextRows] = defaultGrid(pagesPerSheet, orientation);
    setColumns(nextColumns);
    setRows(nextRows);
  }, [pagesPerSheet, orientation]);

  useEffect(() => {
    if (sheet > sheetCount) setSheet(1);
  }, [sheet, sheetCount]);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const inspected = await inspectSelectedPdf(file);
      if (inspected.pageCount > PROCESSING_LIMITS.maxNupPages) {
        throw new Error(
          `N-up supports at most ${PROCESSING_LIMITS.maxNupPages} pages in this build.`,
        );
      }
      setSelected(inspected);
      setSheet(1);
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
    setFileError(null);
    setSheet(1);
  };

  const exportPdf = async () => {
    if (!selected) return;
    if (columns * rows !== pagesPerSheet) {
      setFileError(
        toConversionError(
          new Error("Grid rows × columns must equal pages per sheet."),
        ),
      );
      return;
    }
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      const options: NupOptions = {
        pagesPerSheet,
        paper,
        orientation,
        customWidth,
        customHeight,
        columns,
        rows,
        order,
        margin,
        gutter,
        scaling,
        background,
      };
      await run("nup", [input], options);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const cellRects = useMemo(() => {
    const cellWidth =
      (paperWidth - margin * 2 - gutter * (columns - 1)) / columns;
    const cellHeight =
      (paperHeight - margin * 2 - gutter * (rows - 1)) / rows;
    const widthPct = (cellWidth / paperWidth) * 100;
    const heightPct = (cellHeight / paperHeight) * 100;
    const rects: Array<{ x: number; y: number; width: number; height: number }> = [];
    for (let slot = 0; slot < slots; slot += 1) {
      const row = order === "column" ? slot % rows : Math.floor(slot / columns);
      const column = order === "column" ? Math.floor(slot / rows) : slot % columns;
      rects.push({
        x: ((margin + column * (cellWidth + gutter)) / paperWidth) * 100,
        y: ((margin + row * (cellHeight + gutter)) / paperHeight) * 100,
        width: widthPct,
        height: heightPct,
      });
    }
    return rects;
  }, [margin, gutter, columns, rows, slots, order, paperWidth, paperHeight]);

  return (
    <ToolShell
      title="N-up Layout"
      description="Place 2–16 source pages on each output sheet with vector page embedding, configurable paper, grid and order."
      icon="Grid2x2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxNupPages} source pages. Output is vector PDF
          embedding, not page screenshots.
        </>
      }
      aside={
        <EditorStatusCard title="Imposition">
          N-up embeds original PDF pages into a new sheet layout. Text and vector
          content remain selectable; the source pages are not rasterized. Partial
          final sheets are kept with empty slots.
        </EditorStatusCard>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="N-up PDF is ready"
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
          description="Thumbnails and layout are generated locally."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to impose"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading PDF…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-semibold text-text">
                    Sheet preview
                  </h2>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {sheetCount} output sheet{sheetCount === 1 ? "" : "s"} ·{" "}
                    {pagesPerSheet} pages per sheet
                  </p>
                </div>
                <PageNavigation
                  pageNumber={sheet}
                  pageCount={sheetCount}
                  onChange={setSheet}
                  itemLabel="Sheet"
                />
              </div>
              <div
                className="relative mx-auto mt-3 w-full max-w-[720px] overflow-hidden rounded-[4px] border border-border shadow-sm"
                style={{
                  aspectRatio: `${paperWidth} / ${paperHeight}`,
                  backgroundColor: background,
                }}
              >
                {cellRects.map((rect, slot) => {
                  const pageIndex = (sheet - 1) * slots + slot;
                  if (pageIndex >= totalPages) return null;
                  const thumb = thumbnailMap.get(pageIndex);
                  return (
                    <div
                      key={slot}
                      className="absolute flex items-center justify-center overflow-hidden rounded-[2px] border border-dashed border-border-strong/50 bg-white/70"
                      style={{
                        left: `${rect.x}%`,
                        top: `${rect.y}%`,
                        width: `${rect.width}%`,
                        height: `${rect.height}%`,
                      }}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={`Source page ${pageIndex + 1}`}
                          className={`h-full w-full ${scaling === "stretch" ? "object-fill" : "object-contain"}`}
                          loading="lazy"
                        />
                      ) : (
                        <span className="text-[10px] text-faint">Page {pageIndex + 1}</span>
                      )}
                      <span className="absolute bottom-0.5 right-1 rounded bg-black/65 px-1 text-[8px] text-white">
                        {pageIndex + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[10.5px] text-faint">
                Preview shows the first 80 thumbnails. All pages are processed in
                source order; pages without a thumbnail use a placeholder.
              </p>
            </Card>

            <Card>
              <h2 className="text-[13px] font-semibold text-text">Layout</h2>
              <div className="mt-2 space-y-2.5">
                <OptionField label="Pages per sheet">
                  <SegmentedOptions
                    label="Pages per sheet"
                    value={String(pagesPerSheet)}
                    onChange={(value) => setPagesPerSheet(Number(value) as NValue)}
                    options={N_VALUES.map((value) => ({
                      value: String(value),
                      label: `${value}-up`,
                    }))}
                  />
                </OptionField>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Columns</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={columns}
                      onChange={(event) => setColumns(Math.max(1, Number(event.target.value) || 1))}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Rows</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={rows}
                      onChange={(event) => setRows(Math.max(1, Number(event.target.value) || 1))}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                </div>
                {columns * rows !== pagesPerSheet ? (
                  <p className="text-[10.5px] text-danger">
                    Grid must contain exactly {pagesPerSheet} cells.
                  </p>
                ) : null}
                <OptionField label="Paper">
                  <SegmentedOptions
                    label="Paper size"
                    value={paper}
                    onChange={setPaper}
                    options={[
                      { value: "A4", label: "A4" },
                      { value: "A3", label: "A3" },
                      { value: "LETTER", label: "Letter" },
                      { value: "LEGAL", label: "Legal" },
                      { value: "CUSTOM", label: "Custom" },
                    ]}
                  />
                </OptionField>
                {paper === "CUSTOM" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Width (pt)</span>
                      <input
                        type="number"
                        min={72}
                        value={customWidth}
                        onChange={(event) => setCustomWidth(Number(event.target.value) || 72)}
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Height (pt)</span>
                      <input
                        type="number"
                        min={72}
                        value={customHeight}
                        onChange={(event) => setCustomHeight(Number(event.target.value) || 72)}
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                ) : null}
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
                <OptionField label="Page order">
                  <SegmentedOptions
                    label="Page order"
                    value={order}
                    onChange={setOrder}
                    options={[
                      { value: "row", label: "Left → right" },
                      { value: "column", label: "Top → bottom" },
                    ]}
                  />
                </OptionField>
                <OptionField label="Scaling">
                  <SegmentedOptions
                    label="Scaling"
                    value={scaling}
                    onChange={setScaling}
                    options={[
                      { value: "contain", label: "Contain" },
                      { value: "stretch", label: "Stretch" },
                    ]}
                  />
                </OptionField>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Margin (pt)</span>
                    <input
                      type="number"
                      min={0}
                      max={150}
                      value={margin}
                      onChange={(event) => setMargin(Math.max(0, Number(event.target.value) || 0))}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Gutter (pt)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={gutter}
                      onChange={(event) => setGutter(Math.max(0, Number(event.target.value) || 0))}
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="text-[10.5px] font-medium text-faint">Background</span>
                  <input
                    type="color"
                    value={background}
                    onChange={(event) => setBackground(event.target.value)}
                    className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface p-1"
                    aria-label="Sheet background colour"
                  />
                </label>
                <ConversionNote>
                  The output keeps partial final sheets. Mixed source page sizes
                  are fitted individually; preserve readability by using contain
                  and a modest grid.
                </ConversionNote>
              </div>
            </Card>
          </div>

          <ConversionPrivacyDisclosure mode="browser" />

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Generate the N-up PDF
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {totalPages} source page(s) → {sheetCount} output sheet(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportPdf()}
                disabled={
                  running ||
                  totalPages === 0 ||
                  columns * rows !== pagesPerSheet
                }
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Grid2x2" className="size-4" />
                Export N-up PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
