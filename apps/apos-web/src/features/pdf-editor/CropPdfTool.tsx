import { useState, type ReactNode } from "react";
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
import { PdfPageSelection } from "@/components/pdf-editor/PdfPageSelection";
import { PageNavigation, PdfEditorToolbar, ZoomControls } from "@/components/pdf-editor/PdfEditorChrome";
import { PdfDocumentViewer } from "@/components/pdf-editor/PdfDocumentViewer";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import type { CropOptions } from "@/core/pdf/pdf-editor-types";

export function CropPdfTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [pages, setPages] = useState<Set<number>>(new Set());
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [top, setTop] = useState(24);
  const [bottom, setBottom] = useState(24);
  const [left, setLeft] = useState(24);
  const [right, setRight] = useState(24);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const page = selected?.inspection.pages[pageNumber - 1];
  const pageDisplay = page
    ? page.rotation % 180 === 0
      ? { width: page.width, height: page.height }
      : { width: page.height, height: page.width }
    : { width: 595, height: 842 };

  const cropWidth = Math.max(0, pageDisplay.width - left - right);
  const cropHeight = Math.max(0, pageDisplay.height - top - bottom);
  const invalidCrop = cropWidth < 20 || cropHeight < 20;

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

  const resetMargins = () => {
    setTop(0);
    setBottom(0);
    setLeft(0);
    setRight(0);
  };

  const applyPreset = (value: number) => {
    setTop(value);
    setBottom(value);
    setLeft(value);
    setRight(value);
  };

  const exportPdf = async () => {
    if (!selected) return;
    if (pages.size === 0) {
      setFileError(toConversionError(new Error("Select at least one page to crop.")));
      return;
    }
    if (top + bottom + left + right === 0) {
      setFileError(toConversionError(new Error("Set at least one crop margin.")));
      return;
    }
    if (invalidCrop) {
      setFileError(
        toConversionError(new Error("Crop margins must leave at least 20 × 20 pt.")),
      );
      return;
    }
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      const options: CropOptions = {
        pages: [...pages].sort((a, b) => a - b).map((pageIndex) => pageIndex - 1),
        top,
        bottom,
        left,
        right,
      };
      await run("crop", [input], options);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const cropOverlay = (scale: number): ReactNode => {
    const topPx = top * scale;
    const bottomPx = bottom * scale;
    const leftPx = left * scale;
    const rightPx = right * scale;
    const box = {
      left: leftPx,
      top: topPx,
      width: Math.max(0, cropWidth * scale),
      height: Math.max(0, cropHeight * scale),
    };
    return (
      <>
        <div
          className="pointer-events-none absolute bg-black/40"
          style={{ left: 0, top: 0, right: 0, height: topPx }}
        />
        <div
          className="pointer-events-none absolute bg-black/40"
          style={{ left: 0, bottom: 0, right: 0, height: bottomPx }}
        />
        <div
          className="pointer-events-none absolute bg-black/40"
          style={{ top: topPx, bottom: bottomPx, left: 0, width: leftPx }}
        />
        <div
          className="pointer-events-none absolute bg-black/40"
          style={{ top: topPx, bottom: bottomPx, right: 0, width: rightPx }}
        />
        <div
          className="pointer-events-none absolute border-2 border-accent"
          style={box}
        />
      </>
    );
  };

  return (
    <ToolShell
      title="Crop PDF"
      description="Set a new CropBox on all or selected pages without rasterizing content. The MediaBox and page content remain intact."
      icon="Scissors"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxEditorPages} pages. Crop margins are measured in
          the page's displayed orientation.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Page boxes</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              Crop updates the <strong className="text-text">CropBox</strong>, the
              region viewers display and print. The{" "}
              <strong className="text-text">MediaBox</strong> and underlying page
              content are preserved, so the crop is lossless. TrimBox, BleedBox
              and ArtBox are left unchanged in this phase.
            </p>
          </Card>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Rotation-aware</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              Top, bottom, left and right insets are applied in the displayed page
              orientation, then converted to unrotated PDF coordinates. Rotated
              and mixed-size pages are supported.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="Cropped PDF is ready"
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
          description="The page preview and crop boundary are rendered locally."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to crop"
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

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
            <Card className="order-2 xl:order-1">
              <h2 className="text-[14px] font-semibold text-text">Pages</h2>
              <div className="mt-2">
                <PdfThumbnailGrid
                  file={selected.file}
                  maxPages={80}
                  selected={pages}
                  onToggle={(pageNum) =>
                    setPages((current) => {
                      const next = new Set(current);
                      if (next.has(pageNum)) next.delete(pageNum);
                      else next.add(pageNum);
                      return next;
                    })
                  }
                  compact
                  label="Click pages to crop"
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
                renderOverlay={(view) => cropOverlay(view.scale)}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                <span>
                  Page {pageNumber} of {pageCount || selected.pageCount} ·{" "}
                  {pages.size} page(s) selected
                </span>
                <span className={invalidCrop ? "text-danger" : ""}>
                  Crop {Math.round(cropWidth)} × {Math.round(cropHeight)} pt
                </span>
              </div>
            </div>
            <Card className="order-3">
              <h2 className="text-[14px] font-semibold text-text">Crop margins</h2>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  ["Top", top, setTop],
                  ["Bottom", bottom, setBottom],
                  ["Left", left, setLeft],
                  ["Right", right, setRight],
                ].map(([label, value, setter]) => (
                  <label key={String(label)} className="block">
                    <span className="text-[11.5px] font-medium text-faint">
                      {String(label)} (pt)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={2000}
                      value={value as number}
                      onChange={(event) =>
                        (setter as (value: number) => void)(
                          Math.max(0, Number(event.target.value) || 0),
                        )
                      }
                      className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {[0, 12, 24, 36, 48].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => applyPreset(value)}
                    className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11.5px]")}
                  >
                    {value === 0 ? "Reset" : `${value} pt`}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
                Values are applied in the displayed orientation. The selected
                CropBox is shown by the red boundary; the dark area is excluded.
              </p>
              <button
                type="button"
                onClick={resetMargins}
                className={buttonClasses("secondary", "sm", "mt-2 h-8 w-full")}
              >
                Reset crop
              </button>
            </Card>
          </div>

          <Card>
            <PdfPageSelection
              pageCount={pageCount || selected.pageCount}
              selected={pages}
              onChange={setPages}
              label="Crop pages"
              disabled={running}
            />
          </Card>

          <ConversionPrivacyDisclosure mode="browser" />

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Apply the CropBox
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  The original MediaBox is preserved. Export produces a new PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportPdf()}
                disabled={running || pages.size === 0 || invalidCrop}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Scissors" className="size-4" />
                Export cropped PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
