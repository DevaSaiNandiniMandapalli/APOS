import { useMemo, useState } from "react";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import {
  PROCESSING_LIMITS,
  formatBytes,
} from "@/core/engine/processing-limits";
import {
  ProcessingError,
  toProcessingError,
} from "@/core/engine/processing-errors";
import { usePdfJob } from "@/core/engine/usePdfJob";
import {
  inspectSelectedPdf,
  toProcessingInput,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";
import {
  everyNPages,
  formatRanges,
  parseBoundaries,
  parseRangeList,
} from "@/core/pdf/page-ranges";
import type { SplitOptions } from "@/core/pdf/pdf-processor";

type SplitMode = "every-page" | "ranges" | "every-n" | "boundaries";

const modes: Array<{ id: SplitMode; label: string; hint: string }> = [
  { id: "every-page", label: "Every page", hint: "One PDF per page" },
  { id: "ranges", label: "Custom ranges", hint: "Comma-separated outputs" },
  { id: "every-n", label: "Equal groups", hint: "Every N pages" },
  { id: "boundaries", label: "At boundaries", hint: "Split at page numbers" },
];

export function SplitPdfTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [mode, setMode] = useState<SplitMode>("every-page");
  const [ranges, setRanges] = useState("1-2, 3-5");
  const [pagesPerFile, setPagesPerFile] = useState(2);
  const [boundaries, setBoundaries] = useState("2, 5");
  const [loadingFile, setLoadingFile] = useState(false);
  const [selectionError, setSelectionError] =
    useState<ProcessingError | null>(null);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const preview = useMemo(() => {
    if (!selected) return { ranges: [] as number[][], error: null as string | null };
    try {
      let groups: number[][];
      if (mode === "every-page") groups = everyNPages(selected.pageCount, 1);
      else if (mode === "ranges") groups = parseRangeList(ranges, selected.pageCount);
      else if (mode === "every-n") groups = everyNPages(selected.pageCount, pagesPerFile);
      else groups = parseBoundaries(boundaries, selected.pageCount);
      return { ranges: groups, error: null };
    } catch (cause) {
      return {
        ranges: [] as number[][],
        error: cause instanceof Error ? cause.message : "Invalid split rule.",
      };
    }
  }, [selected, mode, ranges, pagesPerFile, boundaries]);

  const selectedPages = useMemo(
    () => new Set(preview.ranges.flat()),
    [preview.ranges],
  );

  const addFile = async (incoming: File[]) => {
    const file = incoming[0];
    if (!file) return;
    setLoadingFile(true);
    setSelectionError(null);
    reset();
    try {
      setSelected(await inspectSelectedPdf(file));
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
      setSelected(null);
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSplit = async () => {
    if (!selected) return;
    if (preview.error) {
      setSelectionError(new ProcessingError("invalid-page-range", preview.error));
      return;
    }
    setSelectionError(null);
    try {
      const input = await toProcessingInput(selected);
      const options: SplitOptions =
        mode === "every-page"
          ? { mode: "every-page" }
          : mode === "ranges"
            ? { mode: "ranges", ranges }
            : mode === "every-n"
              ? { mode: "every-n", pagesPerFile }
              : { mode: "boundaries", boundaries };
      await run("split", [input], options);
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
    }
  };

  const handleReset = () => {
    setSelected(null);
    setSelectionError(null);
    reset();
  };

  return (
    <ToolShell
      title="Split PDF"
      description="Divide one PDF into separate documents by page, range, equal groups, or boundary. Download the results individually or as a ZIP."
      icon="Scissors"
      aside={
        <Card>
          <h2 className="text-[14px] font-semibold text-text">Split rules</h2>
          <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li>Input is one PDF, unchanged.</li>
            <li>Every output contains at least one page.</li>
            <li>Ranges are 1-based and validated against the real page count.</li>
            <li>Up to {PROCESSING_LIMITS.maxSplitOutputs} outputs.</li>
          </ul>
        </Card>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          archive={result.archive}
          onReset={handleReset}
          title="Split PDFs are ready"
        />
      ) : null}
      {selectionError ? <ToolErrorPanel error={selectionError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      <ToolStep
        step={1}
        title="Choose a PDF"
        description="The page count and preview are read in this browser."
      >
        {!selected ? (
          <PdfDropzone
            onFiles={(incoming) => void addFile(incoming)}
            disabled={loadingFile || running}
            title="Drop one PDF to split"
            hint="Choose a PDF from your device"
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
            <Icon name="FileText" className="size-4 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-text">
                {selected.name}
              </p>
              <p className="text-[12px] text-faint">
                {selected.pageCount} pages · {formatBytes(selected.size)} ·{" "}
                {selected.dimensions.join(", ")}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              disabled={running}
              className={buttonClasses("ghost", "sm")}
            >
              Replace
            </button>
          </div>
        )}
        {loadingFile ? (
          <p className="mt-2 text-[12.5px] text-muted">Reading PDF…</p>
        ) : null}
      </ToolStep>

      {selected ? (
        <>
          <ToolStep
            step={2}
            title="Choose how to split"
            description="Each rule produces different outputs. Review the summary before processing."
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {modes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={cn(
                    "rounded-[8px] border px-2.5 py-2 text-left transition-colors",
                    mode === item.id
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-border bg-surface text-muted hover:border-border-strong hover:text-text",
                  )}
                  aria-pressed={mode === item.id}
                >
                  <span className="block text-[13px] font-semibold">
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-[11.5px] opacity-80">
                    {item.hint}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3">
              {mode === "ranges" ? (
                <label className="block">
                  <span className="text-[12.5px] font-medium text-text">
                    Output ranges
                  </span>
                  <input
                    value={ranges}
                    onChange={(event) => setRanges(event.target.value)}
                    placeholder="1-3, 4-6, 7"
                    className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[13px] text-text outline-none focus:border-accent/50"
                  />
                  <span className="mt-1 block text-[11.5px] text-faint">
                    Each comma-separated segment becomes one PDF.
                  </span>
                </label>
              ) : null}
              {mode === "every-n" ? (
                <label className="block max-w-[220px]">
                  <span className="text-[12.5px] font-medium text-text">
                    Pages per file
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={selected.pageCount}
                    value={pagesPerFile}
                    onChange={(event) => setPagesPerFile(Number(event.target.value))}
                    className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 text-[13px] text-text outline-none focus:border-accent/50"
                  />
                </label>
              ) : null}
              {mode === "boundaries" ? (
                <label className="block">
                  <span className="text-[12.5px] font-medium text-text">
                    Page boundaries
                  </span>
                  <input
                    value={boundaries}
                    onChange={(event) => setBoundaries(event.target.value)}
                    placeholder="2, 5"
                    className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[13px] text-text outline-none focus:border-accent/50"
                  />
                  <span className="mt-1 block text-[11.5px] text-faint">
                    “2, 5” creates pages 1–2, 3–5, and 6–end.
                  </span>
                </label>
              ) : null}
            </div>

            {preview.error ? (
              <p className="mt-3 rounded-[7px] border border-warning/30 bg-warning-soft px-2.5 py-2 text-[12.5px] text-muted">
                {preview.error}
              </p>
            ) : (
              <div className="mt-3 rounded-[8px] border border-border bg-surface-2 px-3 py-2">
                <p className="text-[12.5px] text-muted">
                  <span className="font-medium text-text">
                    {preview.ranges.length} output
                    {preview.ranges.length === 1 ? "" : "s"}
                  </span>{" "}
                  · pages{" "}
                  {preview.ranges
                    .map((range) => formatRanges([range])[0])
                    .join(", ")}
                </p>
              </div>
            )}

            {selected.pageCount <= PROCESSING_LIMITS.maxThumbnails ? (
              <div className="mt-4">
                <PdfThumbnailGrid
                  file={selected.file}
                  selected={selectedPages}
                  label="Preview and included pages"
                />
              </div>
            ) : (
              <p className="mt-3 text-[12.5px] text-faint">
                Preview is hidden for PDFs over {PROCESSING_LIMITS.maxThumbnails} pages.
                The rule still uses all {selected.pageCount} pages.
              </p>
            )}
          </ToolStep>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Generate split PDFs
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  A ZIP is always provided; individual files are also listed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSplit()}
                disabled={running || loadingFile || Boolean(preview.error)}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Scissors" className="size-4" />
                Split PDF
              </button>
            </div>
          </Card>
        </>
      ) : null}
    </ToolShell>
  );
}
