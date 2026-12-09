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
import { parseRangeList } from "@/core/pdf/page-ranges";

export function ExtractPagesTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [ranges, setRanges] = useState("1-3");
  const [loadingFile, setLoadingFile] = useState(false);
  const [selectionError, setSelectionError] =
    useState<ProcessingError | null>(null);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const selectedSet = useMemo(() => new Set(order), [order]);

  const addFile = async (incoming: File[]) => {
    const file = incoming[0];
    if (!file) return;
    setLoadingFile(true);
    setSelectionError(null);
    reset();
    setOrder([]);
    try {
      setSelected(await inspectSelectedPdf(file));
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
      setSelected(null);
    } finally {
      setLoadingFile(false);
    }
  };

  const togglePage = (page: number) => {
    setSelectionError(null);
    setOrder((current) =>
      current.includes(page)
        ? current.filter((item) => item !== page)
        : [...current, page],
    );
  };

  const applyRanges = () => {
    if (!selected) return;
    try {
      const pages = parseRangeList(ranges, selected.pageCount).flat();
      const unique = [...new Set(pages)];
      if (unique.length > PROCESSING_LIMITS.maxExtractPages) {
        throw new ProcessingError(
          "page-limit",
          `Extract supports at most ${PROCESSING_LIMITS.maxExtractPages} pages.`,
        );
      }
      setOrder(unique);
      setSelectionError(null);
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
    }
  };

  const selectAll = () => {
    if (!selected) return;
    if (selected.pageCount > PROCESSING_LIMITS.maxExtractPages) {
      setSelectionError(
        new ProcessingError(
          "page-limit",
          `This PDF has ${selected.pageCount} pages; extract supports ${PROCESSING_LIMITS.maxExtractPages}. Select a smaller range.`,
        ),
      );
      return;
    }
    setOrder(Array.from({ length: selected.pageCount }, (_, i) => i + 1));
  };

  const move = (index: number, delta: number) => {
    setOrder((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleExtract = async () => {
    if (!selected) return;
    if (order.length === 0) {
      setSelectionError(
        new ProcessingError("no-pages", "Select at least one page to extract."),
      );
      return;
    }
    setSelectionError(null);
    try {
      const input = await toProcessingInput(selected);
      await run("extract", [input], {
        pages: order.map((page) => page - 1),
      });
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
    }
  };

  const handleReset = () => {
    setSelected(null);
    setOrder([]);
    setSelectionError(null);
    reset();
  };

  return (
    <ToolShell
      title="Extract Pages"
      description="Select individual pages and put them into one new PDF, in the order you choose. This is not a split: you get a single output."
      icon="Copy"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">Extract vs split</h2>
          <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li><strong className="text-text">Extract</strong> creates one PDF from selected pages.</li>
            <li><strong className="text-text">Split</strong> creates multiple PDFs from rules.</li>
            <li>Page order in the selection list becomes output order.</li>
            <li>Up to {PROCESSING_LIMITS.maxExtractPages} pages per extraction.</li>
          </ul>
        </Card>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={handleReset}
          title="Extracted PDF is ready"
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
        description="The full page structure is inspected locally before selection."
      >
        {!selected ? (
          <PdfDropzone
            onFiles={(incoming) => void addFile(incoming)}
            disabled={loadingFile || running}
            title="Drop a PDF to extract from"
            hint="Choose a PDF from your device"
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
            <Icon name="FileText" className="size-4 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-text">
                {selected.name}
              </p>
              <p className="text-[11px] text-faint">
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
          <p className="mt-2 text-[11.5px] text-muted">Reading PDF…</p>
        ) : null}
      </ToolStep>

      {selected ? (
        <>
          <ToolStep
            step={2}
            title="Select pages"
            description="Click page previews to add or remove them. You can also apply a page range."
          >
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1">
                <span className="text-[11.5px] font-medium text-text">
                  Page range
                </span>
                <input
                  value={ranges}
                  onChange={(event) => setRanges(event.target.value)}
                  placeholder="1-3, 5, 8"
                  className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[12px] text-text outline-none focus:border-accent/50"
                />
              </label>
              <button
                type="button"
                onClick={applyRanges}
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="ListChecks" className="size-3.5" />
                Apply range
              </button>
              <button
                type="button"
                onClick={selectAll}
                className={buttonClasses("ghost", "sm")}
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrder([]);
                  setSelectionError(null);
                }}
                className={buttonClasses("ghost", "sm")}
              >
                Deselect all
              </button>
            </div>
            <p className="mt-2 text-[11.5px] text-muted">
              {order.length} of {selected.pageCount} pages selected.
            </p>

            {selected.pageCount <= PROCESSING_LIMITS.maxThumbnails ? (
              <div className="mt-4">
                <PdfThumbnailGrid
                  file={selected.file}
                  selected={selectedSet}
                  onToggle={togglePage}
                  label="Click pages to select them"
                />
              </div>
            ) : (
              <p className="mt-3 text-[11.5px] text-faint">
                Preview is hidden for PDFs over {PROCESSING_LIMITS.maxThumbnails} pages.
                Use page ranges to select pages.
              </p>
            )}
          </ToolStep>

          <ToolStep
            step={3}
            title="Order the selected pages"
            description="This order becomes the output page order. Use the arrows; touch-friendly."
          >
            {order.length === 0 ? (
              <p className="text-[12px] text-faint">No pages selected yet.</p>
            ) : (
              <ol className="space-y-1.5">
                {order.map((page, index) => (
                  <li
                    key={page}
                    className="flex items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-1.5"
                  >
                    <span className="w-6 text-[11px] tabular-nums text-faint">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-[12px] text-text">
                      Source page {page}
                    </span>
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      className={buttonClasses("ghost", "sm", "size-7 p-0")}
                      aria-label={`Move source page ${page} up`}
                    >
                      <Icon name="ArrowUp" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === order.length - 1}
                      className={buttonClasses("ghost", "sm", "size-7 p-0")}
                      aria-label={`Move source page ${page} down`}
                    >
                      <Icon name="ArrowDown" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePage(page)}
                      className={buttonClasses("ghost", "sm", "size-7 p-0 text-danger")}
                      aria-label={`Remove source page ${page}`}
                    >
                      <Icon name="X" className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </ToolStep>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Generate extracted PDF
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  One output; the original remains unchanged.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleExtract()}
                disabled={running || order.length === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Copy" className="size-4" />
                Extract {order.length || ""} pages
              </button>
            </div>
          </Card>
        </>
      ) : null}
    </ToolShell>
  );
}
