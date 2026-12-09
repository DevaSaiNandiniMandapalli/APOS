import { useMemo, useState } from "react";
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
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, toProcessingInput, type SelectedPdf } from "@/core/pdf/selected-pdf";
import {
  buildDuplicateOrder,
  DUPLICATE_PLACEMENT_LABELS,
  type DuplicatePlacement,
} from "@/core/pdf/page-ops";
import {
  PageCountPreview,
  PageOpsFileCard,
  PageOpsPrivacyNote,
  PageSelectionToolbar,
} from "./PageOpsShared";

function placementFor(
  mode: DuplicatePlacement["mode"],
  targetPage: number,
): DuplicatePlacement {
  if (mode === "after-each") return { mode: "after-each" };
  if (mode === "at-end") return { mode: "at-end" };
  return { mode, pageIndex: targetPage - 1 };
}

export function DuplicatePagesTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [copies, setCopies] = useState(1);
  const [placementMode, setPlacementMode] = useState<DuplicatePlacement["mode"]>("after-each");
  const [targetPage, setTargetPage] = useState(1);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const pageCount = selected?.pageCount ?? 0;
  const orderedSelection = useMemo(
    () => [...selectedPages].sort((left, right) => left - right),
    [selectedPages],
  );

  const preview = useMemo(() => {
    if (!selected || orderedSelection.length === 0) return null;
    try {
      const order = buildDuplicateOrder(pageCount, {
        pages: orderedSelection.map((pageNumber) => pageNumber - 1),
        copies,
        placement: placementFor(placementMode, targetPage),
      });
      return { order, error: null as string | null };
    } catch (cause) {
      return {
        order: null,
        error: cause instanceof Error ? cause.message : "The duplication settings are invalid.",
      };
    }
  }, [selected, pageCount, orderedSelection, copies, placementMode, targetPage]);

  const resultingPages = preview?.order?.length ?? pageCount;
  const invalid = Boolean(preview?.error);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      setSelectedPages(new Set());
      setTargetPage(1);
    } catch (cause) {
      setSelected(null);
      setSelectedPages(new Set());
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    reset();
    setSelected(null);
    setSelectedPages(new Set());
    setFileError(null);
    setCopies(1);
    setPlacementMode("after-each");
    setTargetPage(1);
  };

  const togglePage = (pageNumber: number) => {
    setSelectedPages((current) => {
      const next = new Set(current);
      if (next.has(pageNumber)) next.delete(pageNumber);
      else next.add(pageNumber);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedPages(new Set(Array.from({ length: pageCount }, (_, index) => index + 1)));
  };

  const duplicateSelected = async () => {
    if (!selected) return;
    if (orderedSelection.length === 0) {
      setFileError(toConversionError(new Error("Select at least one page to duplicate.")));
      return;
    }
    if (!preview?.order) {
      setFileError(toConversionError(new Error(preview?.error ?? "The duplication settings are invalid.")));
      return;
    }
    if (preview.order.length > PROCESSING_LIMITS.maxPageOpsOutput) {
      setFileError(
        toConversionError(
          new Error(
            `This operation would produce ${preview.order.length} pages. The limit is ${PROCESSING_LIMITS.maxPageOpsOutput}.`,
          ),
        ),
      );
      return;
    }
    try {
      const input = await toProcessingInput(selected);
      await run("duplicate-pages", [input], {
        pages: orderedSelection.map((pageNumber) => pageNumber - 1),
        copies,
        placement: placementFor(placementMode, targetPage),
      });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Duplicate PDF Pages"
      description="Duplicate selected pages, choose where the copies go, preview the resulting order, and download a rebuilt PDF."
      icon="Copy"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)}, {PROCESSING_LIMITS.maxDuplicateCopies} copies per selected page
          and {PROCESSING_LIMITS.maxPageOpsOutput} output pages. The source document is never changed.
        </>
      }
      aside={
        <>
          <PageOpsPrivacyNote />
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Order matters</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              The preview is the exact page order that will be written. Duplicated
              pages are independent copies, not links to the source page.
            </p>
          </Card>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Placement</h2>
            <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
              <li>After each selected page keeps each copy next to its source.</li>
              <li>At the end appends all copies in selected-page order.</li>
              <li>Before/after a chosen page inserts the copies at that boundary.</li>
            </ul>
          </Card>
        </>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="PDF with duplicated pages is ready"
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
            title="Drop a PDF to duplicate pages"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading PDF.</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <PageOpsFileCard selected={selected} onReplace={clearAll} disabled={running} />
          <PageSelectionToolbar
            pageCount={pageCount}
            selectedCount={selectedPages.size}
            onSelectAll={selectAll}
            onClear={() => setSelectedPages(new Set())}
            disabled={running}
            previewLimit={PROCESSING_LIMITS.maxThumbnails}
          />
          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold text-text">Choose pages to duplicate</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Select one page, several pages or all pages. Non-consecutive selections are supported.
                </p>
              </div>
              <span className="text-[11px] text-faint">{selectedPages.size} selected</span>
            </div>
            <PdfThumbnailGrid
              file={selected.file}
              maxPages={PROCESSING_LIMITS.maxThumbnails}
              selected={selectedPages}
              onToggle={togglePage}
              compact
              label="Select pages to duplicate"
            />
          </Card>
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-[10.5px] font-medium text-faint">Extra copies per page</span>
                <input
                  type="number"
                  min={1}
                  max={PROCESSING_LIMITS.maxDuplicateCopies}
                  value={copies}
                  disabled={running}
                  onChange={(event) => setCopies(Math.max(1, Math.min(PROCESSING_LIMITS.maxDuplicateCopies, Number(event.target.value) || 1)))}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                  aria-label="Extra copies per page"
                />
              </label>
              <label className="block">
                <span className="text-[10.5px] font-medium text-faint">Insertion position</span>
                <select
                  value={placementMode}
                  disabled={running}
                  onChange={(event) => setPlacementMode(event.target.value as DuplicatePlacement["mode"])}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                  aria-label="Insertion position"
                >
                  {Object.entries(DUPLICATE_PLACEMENT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {placementMode === "before" || placementMode === "after" ? (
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
                <div className="hidden sm:block" />
              )}
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
              A “copy” means an additional occurrence of the selected page; the
              original page remains in its original position.
            </p>
          </Card>
          <PageCountPreview before={pageCount} after={resultingPages} action="After duplicating the selected pages" />
          {preview?.error ? <ConversionErrorPanel error={toConversionError(new Error(preview.error))} /> : null}
          {preview?.order ? (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-text">Expected page order</h2>
                <span className="text-[11px] text-faint">{preview.order.length} output pages</span>
              </div>
              <div className="mt-2 flex max-h-48 flex-wrap gap-1 overflow-auto rounded-[7px] border border-border bg-surface-2 p-2">
                {preview.order.map((sourceIndex, outputIndex) => (
                  <span
                    key={`${outputIndex}-${sourceIndex}`}
                    className="inline-flex min-w-8 items-center justify-center rounded-[5px] border border-border bg-surface px-1.5 py-0.5 text-[10.5px] text-muted"
                    title={`Output page ${outputIndex + 1} from source page ${sourceIndex + 1}`}
                  >
                    {sourceIndex + 1}
                  </span>
                ))}
              </div>
            </Card>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void duplicateSelected()}
              disabled={running || selectedPages.size === 0 || invalid || resultingPages > PROCESSING_LIMITS.maxPageOpsOutput}
              className={buttonClasses("primary", "md")}
            >
              <Icon name="Copy" className="size-4" />
              Duplicate selected pages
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
