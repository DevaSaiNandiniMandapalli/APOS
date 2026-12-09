import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, toProcessingInput, type SelectedPdf } from "@/core/pdf/selected-pdf";
import {
  validateBlankPageCount,
  validateBlankPageSize,
  type BlankPageOrientation,
  type BlankPagePosition,
  type BlankPageSize,
} from "@/core/pdf/page-ops";
import {
  PageCountPreview,
  PageOpsFileCard,
  PageOpsPrivacyNote,
} from "./PageOpsShared";

type PositionMode = BlankPagePosition["mode"];

function positionFor(mode: PositionMode, targetPage: number): BlankPagePosition {
  if (mode === "start") return { mode: "start" };
  if (mode === "end") return { mode: "end" };
  return { mode, pageIndex: targetPage - 1 };
}

export function AddBlankPagesTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [count, setCount] = useState(1);
  const [positionMode, setPositionMode] = useState<PositionMode>("end");
  const [targetPage, setTargetPage] = useState(1);
  const [size, setSize] = useState<BlankPageSize>("A4");
  const [orientation, setOrientation] = useState<BlankPageOrientation>("portrait");
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const pageCount = selected?.pageCount ?? 0;
  const resultingPages = pageCount + count;

  const blankDimensions = useMemo(() => {
    try {
      return validateBlankPageSize(size, orientation);
    } catch {
      return null;
    }
  }, [size, orientation]);

  const positionError = useMemo(() => {
    if (positionMode !== "before" && positionMode !== "after") return null;
    if (!Number.isInteger(targetPage) || targetPage < 1 || targetPage > pageCount) {
      return `Choose a reference page between 1 and ${pageCount}.`;
    }
    return null;
  }, [positionMode, targetPage, pageCount]);

  const countError = useMemo(() => {
    try {
      validateBlankPageCount(count);
      return null;
    } catch (cause) {
      return cause instanceof Error ? cause.message : "Choose a valid blank-page count.";
    }
  }, [count]);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      setTargetPage(1);
      setPositionMode("end");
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
    setCount(1);
    setPositionMode("end");
    setTargetPage(1);
    setSize("A4");
    setOrientation("portrait");
  };

  const chooseReferencePage = (pageNumber: number) => {
    setTargetPage(pageNumber);
    if (positionMode !== "before" && positionMode !== "after") {
      setPositionMode("before");
    }
  };

  const addBlankPages = async () => {
    if (!selected) return;
    if (countError) {
      setFileError(toConversionError(new Error(countError)));
      return;
    }
    if (positionError) {
      setFileError(toConversionError(new Error(positionError)));
      return;
    }
    if (!blankDimensions) {
      setFileError(toConversionError(new Error("Choose a supported page size and orientation.")));
      return;
    }
    if (resultingPages > PROCESSING_LIMITS.maxPageOpsOutput) {
      setFileError(
        toConversionError(
          new Error(
            `This operation would produce ${resultingPages} pages. The limit is ${PROCESSING_LIMITS.maxPageOpsOutput}.`,
          ),
        ),
      );
      return;
    }
    try {
      const input = await toProcessingInput(selected);
      await run("add-blank-pages", [input], {
        count,
        position: positionFor(positionMode, targetPage),
        size,
        orientation,
      });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Add Blank PDF Pages"
      description="Insert genuinely empty pages at the beginning, end or next to a chosen page, with a selectable paper size and orientation."
      icon="FilePlus2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)}, {PROCESSING_LIMITS.maxBlankPages} blank pages
          and {PROCESSING_LIMITS.maxPageOpsOutput} output pages. Blank pages contain no content.
        </>
      }
      aside={
        <>
          <PageOpsPrivacyNote />
          <Card>
            <h2 className="text-[13px] font-semibold text-text">What is inserted</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              APOS creates a new empty PDF page with the selected dimensions. It
              does not screenshot, flatten or copy an existing page.
            </p>
          </Card>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Page sizes</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              A4, A3, Letter and Legal are supported in portrait or landscape.
              Dimensions are in PDF points (1/72 inch).
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="PDF with blank pages is ready"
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
          description="The file is read locally. No upload is required."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to add blank pages"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading PDF.</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <PageOpsFileCard selected={selected} onReplace={clearAll} disabled={running} />
          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold text-text">Reference pages</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Click a page to use it as the Before/After reference. The position controls below remain the source of truth.
                </p>
              </div>
              <Badge tone="neutral">{pageCount} pages</Badge>
            </div>
            <PdfThumbnailGrid
              file={selected.file}
              maxPages={PROCESSING_LIMITS.maxThumbnails}
              selected={new Set([targetPage])}
              onToggle={chooseReferencePage}
              compact
              label="Click a page to use as the insertion reference"
            />
          </Card>
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="text-[10.5px] font-medium text-faint">Number of blank pages</span>
                <input
                  type="number"
                  min={1}
                  max={PROCESSING_LIMITS.maxBlankPages}
                  value={count}
                  disabled={running}
                  onChange={(event) => setCount(Math.max(1, Math.min(PROCESSING_LIMITS.maxBlankPages, Number(event.target.value) || 1)))}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                  aria-label="Number of blank pages"
                />
              </label>
              <label className="block">
                <span className="text-[10.5px] font-medium text-faint">Insert position</span>
                <select
                  value={positionMode}
                  disabled={running}
                  onChange={(event) => setPositionMode(event.target.value as PositionMode)}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                  aria-label="Insert position"
                >
                  <option value="start">Beginning</option>
                  <option value="end">End</option>
                  <option value="before">Before a page</option>
                  <option value="after">After a page</option>
                </select>
              </label>
              {positionMode === "before" || positionMode === "after" ? (
                <label className="block">
                  <span className="text-[10.5px] font-medium text-faint">Reference page</span>
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={targetPage}
                    disabled={running}
                    onChange={(event) => setTargetPage(Number(event.target.value) || 1)}
                    className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                    aria-label="Reference page"
                  />
                </label>
              ) : (
                <div className="hidden lg:block" />
              )}
              <label className="block">
                <span className="text-[10.5px] font-medium text-faint">Page size</span>
                <select
                  value={size}
                  disabled={running}
                  onChange={(event) => setSize(event.target.value as BlankPageSize)}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                  aria-label="Blank page size"
                >
                  <option value="A4">A4</option>
                  <option value="A3">A3</option>
                  <option value="LETTER">Letter</option>
                  <option value="LEGAL">Legal</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10.5px] font-medium text-faint">Orientation</span>
                <select
                  value={orientation}
                  disabled={running}
                  onChange={(event) => setOrientation(event.target.value as BlankPageOrientation)}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                  aria-label="Blank page orientation"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
              The reference page is only used for Before/After placement. The
              blank page is inserted at the chosen boundary.
            </p>
          </Card>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
            <PageCountPreview before={pageCount} after={resultingPages} action="After adding blank pages" />
            <Card className="bg-surface-2">
              <p className="text-[10.5px] font-medium text-faint">Blank-page preview</p>
              {blankDimensions ? (
                <div className="mt-2 flex items-center gap-3">
                  <div
                    className="flex shrink-0 items-center justify-center rounded-[4px] border border-border bg-white shadow-sm"
                    style={{
                      width: orientation === "portrait" ? 70 : 100,
                      height: orientation === "portrait" ? 100 : 70,
                    }}
                    aria-label="Blank page preview"
                  />
                  <div className="text-[11px] leading-relaxed text-muted">
                    <p className="font-medium text-text">
                      {size} · {orientation}
                    </p>
                    <p>
                      {Math.round(blankDimensions[0])} × {Math.round(blankDimensions[1])} pt
                    </p>
                    <p className="text-faint">Genuinely empty page</p>
                  </div>
                </div>
              ) : null}
            </Card>
          </div>
          {positionError ? <ConversionErrorPanel error={toConversionError(new Error(positionError))} /> : null}
          {countError ? <ConversionErrorPanel error={toConversionError(new Error(countError))} /> : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void addBlankPages()}
              disabled={running || Boolean(countError) || Boolean(positionError) || resultingPages > PROCESSING_LIMITS.maxPageOpsOutput}
              className={buttonClasses("primary", "md")}
            >
              <Icon name="FilePlus2" className="size-4" />
              Add blank pages
            </button>
            {resultingPages > PROCESSING_LIMITS.maxPageOpsOutput ? (
              <p className="text-[11.5px] text-danger">
                The result would exceed the {PROCESSING_LIMITS.maxPageOpsOutput}-page output limit.
              </p>
            ) : null}
          </div>
        </>
      )}
    </ToolShell>
  );
}
