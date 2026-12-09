import { useMemo, useState } from "react";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import {
  PROCESSING_LIMITS,
  formatBytes,
  formatPageSize,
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
import { validateTotalSize } from "@/core/files/file-validator";

export function MergePdfTool() {
  const [files, setFiles] = useState<SelectedPdf[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [selectionError, setSelectionError] =
    useState<ProcessingError | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const totalBytes = useMemo(
    () => files.reduce((sum, file) => sum + file.size, 0),
    [files],
  );
  const visibleError = selectionError ?? error;

  const addFiles = async (incoming: File[]) => {
    setSelectionError(null);
    const room = PROCESSING_LIMITS.maxMergeFiles - files.length;
    if (room <= 0) {
      setSelectionError(
        new ProcessingError(
          "too-many-files",
          `Merge accepts at most ${PROCESSING_LIMITS.maxMergeFiles} PDFs.`,
        ),
      );
      return;
    }

    setLoadingFiles(true);
    const next = [...files];
    try {
      for (const file of incoming.slice(0, room)) {
        try {
          const selected = await inspectSelectedPdf(file);
          next.push(selected);
          validateTotalSize(next);
        } catch (cause) {
          setSelectionError(toProcessingError(cause));
        }
      }
      setFiles(next);
    } finally {
      setLoadingFiles(false);
    }
  };

  const removeFile = (id: string) => {
    setFiles((current) => current.filter((file) => file.id !== id));
    reset();
  };

  const moveFile = (from: number, to: number) => {
    if (to < 0 || to >= files.length || from === to) return;
    setFiles((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setSelectionError(
        new ProcessingError(
          "no-pages",
          "Select at least two PDFs to merge.",
        ),
      );
      return;
    }
    setSelectionError(null);
    try {
      const inputs = [];
      for (const file of files) inputs.push(await toProcessingInput(file));
      await run("merge", inputs, {});
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
    }
  };

  const handleReset = () => {
    setFiles([]);
    setSelectionError(null);
    reset();
  };

  return (
    <ToolShell
      title="Merge PDF"
      description="Combine PDFs in the exact order you choose. Page content and orientation are preserved."
      icon="Files"
      aside={
        <Card>
          <h2 className="text-[14px] font-semibold text-text">Merge rules</h2>
          <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li>At least 2 PDFs, up to {PROCESSING_LIMITS.maxMergeFiles}.</li>
            <li>Total source size up to {formatBytes(PROCESSING_LIMITS.maxTotalBytes)}.</li>
            <li>All source files stay unchanged; APOS writes a new PDF.</li>
            <li>Reorder with drag and drop or the arrow buttons.</li>
          </ul>
        </Card>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={handleReset}
          title="Merged PDF is ready"
        />
      ) : null}

      {visibleError ? <ToolErrorPanel error={visibleError} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      <ToolStep
        step={1}
        title="Add PDFs"
        description="Files are validated by signature and page structure before they are added."
      >
        <PdfDropzone
          multiple
          onFiles={(incoming) => void addFiles(incoming)}
          disabled={loadingFiles || running}
          title="Drop PDFs to merge"
          hint="Choose two or more PDFs from your device"
        />
        {loadingFiles ? (
          <p className="mt-2 text-[12.5px] text-muted">Reading PDFs…</p>
        ) : null}
        {files.length > 0 ? (
          <p className="mt-2 text-[12.5px] text-faint">
            {files.length} file{files.length === 1 ? "" : "s"} ·{" "}
            {formatBytes(totalBytes)}
          </p>
        ) : null}
      </ToolStep>

      {files.length > 0 ? (
        <ToolStep
          step={2}
          title="Arrange the order"
          description="The list order is the output page order. Drag rows on desktop or use the arrow buttons on touch."
        >
          <ol className="space-y-2">
            {files.map((file, index) => (
              <li
                key={file.id}
                draggable={!running}
                onDragStart={(event) => {
                  setDragIndex(index);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", String(index));
                }}
                onDragEnd={() => setDragIndex(null)}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const raw = event.dataTransfer.getData("text/plain");
                  const from = raw === "" ? dragIndex : Number(raw);
                  if (typeof from === "number" && Number.isInteger(from)) {
                    moveFile(from, index);
                  }
                  setDragIndex(null);
                }}
                className="rounded-[9px] border border-border bg-surface p-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-surface-2 text-[12px] font-semibold text-muted">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium text-text">
                      {file.name}
                    </p>
                    <p className="mt-0.5 text-[12px] text-faint">
                      {file.pageCount} pages · {formatBytes(file.size)}
                      {file.inspection.pages[0]
                        ? ` · ${formatPageSize(
                            file.inspection.pages[0].width,
                            file.inspection.pages[0].height,
                          )}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveFile(index, index - 1)}
                      disabled={index === 0 || running}
                      className={buttonClasses("ghost", "sm", "size-8 p-0")}
                      aria-label={`Move ${file.name} up`}
                      title="Move up"
                    >
                      <Icon name="ArrowUp" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFile(index, index + 1)}
                      disabled={index === files.length - 1 || running}
                      className={buttonClasses("ghost", "sm", "size-8 p-0")}
                      aria-label={`Move ${file.name} down`}
                      title="Move down"
                    >
                      <Icon name="ArrowDown" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFile(file.id)}
                      disabled={running}
                      className={buttonClasses("ghost", "sm", "size-8 p-0 text-danger")}
                      aria-label={`Remove ${file.name}`}
                      title="Remove"
                    >
                      <Icon name="X" className="size-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 max-w-[220px]">
                  <PdfThumbnailGrid file={file.file} maxPages={1} compact label="First page" />
                </div>
              </li>
            ))}
          </ol>
        </ToolStep>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[14px] font-medium text-text">
              Generate the merged PDF
            </p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              The output is a new download. Nothing is overwritten.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleMerge()}
            disabled={files.length < 2 || running || loadingFiles}
            className={buttonClasses("primary", "md")}
          >
            <Icon name="GitMerge" className="size-4" />
            Merge {files.length || ""} PDFs
          </button>
        </div>
      </Card>
    </ToolShell>
  );
}
