import { useMemo, useState } from "react";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import {
  PROCESSING_LIMITS,
  formatBytes,
  formatPageSize,
} from "@/core/engine/processing-limits";
import {
  ProcessingError,
  toProcessingError,
} from "@/core/engine/processing-errors";
import { inspectSelectedPdf } from "@/core/pdf/selected-pdf";
import type { PdfInspection } from "@/core/pdf/pdf-inspector";

interface CounterEntry {
  id: string;
  name: string;
  size: number;
  status: "loading" | "ready" | "error";
  inspection?: PdfInspection;
  error?: ProcessingError;
}

export function PageCounterTool() {
  const [entries, setEntries] = useState<CounterEntry[]>([]);
  const [selectionError, setSelectionError] =
    useState<ProcessingError | null>(null);

  const totalPages = useMemo(
    () =>
      entries.reduce(
        (sum, entry) => sum + (entry.inspection?.pageCount ?? 0),
        0,
      ),
    [entries],
  );
  const totalSize = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.size, 0),
    [entries],
  );

  const addFiles = async (incoming: File[]) => {
    setSelectionError(null);
    const room = PROCESSING_LIMITS.maxMergeFiles - entries.length;
    if (room <= 0) {
      setSelectionError(
        new ProcessingError(
          "too-many-files",
          `Page Counter accepts at most ${PROCESSING_LIMITS.maxMergeFiles} PDFs at a time.`,
        ),
      );
      return;
    }
    const batch = incoming.slice(0, room);
    const temporary = batch.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      size: file.size,
      status: "loading" as const,
    }));
    setEntries((current) => [...current, ...temporary]);

    for (let index = 0; index < batch.length; index += 1) {
      const file = batch[index];
      const temp = temporary[index];
      try {
        const selected = await inspectSelectedPdf(file);
        setEntries((current) =>
          current.map((entry) =>
            entry.id === temp.id
              ? {
                  ...entry,
                  status: "ready",
                  inspection: selected.inspection,
                }
              : entry,
          ),
        );
      } catch (cause) {
        setEntries((current) =>
          current.map((entry) =>
            entry.id === temp.id
              ? {
                  ...entry,
                  status: "error",
                  error: toProcessingError(cause),
                }
              : entry,
          ),
        );
      }
    }
  };

  return (
    <ToolShell
      title="Page Counter"
      description="Inspect PDF structure and report page counts, page sizes, versions and file sizes. Nothing is uploaded."
      icon="Hash"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">What is read</h2>
          <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li>PDF header/version.</li>
            <li>Page tree and page dimensions.</li>
            <li>File size from the selected file.</li>
            <li>Encrypted files produce a clear error, not a fake count.</li>
          </ul>
        </Card>
      }
    >
      {selectionError ? <ToolErrorPanel error={selectionError} /> : null}

      <ToolStep
        step={1}
        title="Choose PDFs"
        description="You can inspect several PDFs at once. Each is read independently."
      >
        <PdfDropzone
          multiple
          onFiles={(incoming) => void addFiles(incoming)}
          title="Drop PDFs to count"
          hint="Choose one or more PDFs from your device"
        />
      </ToolStep>

      {entries.length > 0 ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-text">
                Document summary
              </h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {entries.length} file{entries.length === 1 ? "" : "s"} ·{" "}
                {totalPages} page{totalPages === 1 ? "" : "s"} ·{" "}
                {formatBytes(totalSize)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEntries([])}
              className={buttonClasses("ghost", "sm")}
            >
              Clear
            </button>
          </div>

          <ul className="mt-3 space-y-2">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="rounded-[9px] border border-border bg-surface-2 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium text-text">
                      {entry.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-faint">
                      {formatBytes(entry.size)}
                      {entry.inspection
                        ? ` · PDF ${entry.inspection.pdfVersion}`
                        : ""}
                    </p>
                  </div>
                  {entry.status === "loading" ? (
                    <Badge tone="neutral">Reading…</Badge>
                  ) : entry.status === "error" ? (
                    <Badge tone="danger">Could not read</Badge>
                  ) : (
                    <Badge tone="success">
                      {entry.inspection?.pageCount} pages
                    </Badge>
                  )}
                </div>

                {entry.error ? (
                  <p className="mt-2 text-[11.5px] text-danger">
                    {entry.error.message}
                  </p>
                ) : null}

                {entry.inspection ? (
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-4">
                    <div>
                      <dt className="text-faint">Pages</dt>
                      <dd className="font-medium text-text">
                        {entry.inspection.pageCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-faint">Dimensions</dt>
                      <dd className="truncate text-text">
                        {entry.inspection.dimensions.join(", ")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-faint">First page</dt>
                      <dd className="text-text">
                        {entry.inspection.pages[0]
                          ? formatPageSize(
                              entry.inspection.pages[0].width,
                              entry.inspection.pages[0].height,
                            )
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-faint">Rotation</dt>
                      <dd className="text-text">
                        {entry.inspection.pages[0]
                          ? `${entry.inspection.pages[0].rotation}°`
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card>
          <div className="flex items-center gap-2 text-[12px] text-muted">
            <Icon name="Info" className="size-4" />
            Add a PDF to see its page count and structure.
          </div>
        </Card>
      )}
    </ToolShell>
  );
}
