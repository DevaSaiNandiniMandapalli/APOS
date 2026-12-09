import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  BATCH_LIMITS,
  archiveOutputs,
  classifyBatchFile,
  runBatchConversion,
  type BatchItem,
  type BatchOutput,
  type BatchRunResult,
} from "@/core/automation/batch-convert";

type QueueStatus = "pending" | "processing" | "success" | "failed" | "skipped";

interface QueueItem extends BatchItem {
  status: QueueStatus;
  error?: string;
  output?: BatchOutput;
}

const STATUS_TONES: Record<QueueStatus, "neutral" | "warning" | "success" | "danger"> = {
  pending: "neutral",
  processing: "warning",
  success: "success",
  failed: "danger",
  skipped: "neutral",
};

export function BatchConvertTool() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [adding, setAdding] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<BatchRunResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const addFiles = async (files: File[]) => {
    if (running) return;
    setFileError(null);
    setError(null);
    setResult(null);
    const room = BATCH_LIMITS.maxFiles - queue.length;
    if (room <= 0) {
      setFileError(
        new ConversionError(
          "too-many-files",
          `Batch Convert accepts at most ${BATCH_LIMITS.maxFiles} files.`,
        ),
      );
      return;
    }
    const incoming = files.slice(0, room);
    const total = queue.reduce((sum, item) => sum + item.size, 0) +
      incoming.reduce((sum, file) => sum + file.size, 0);
    if (total > BATCH_LIMITS.maxTotalBytes) {
      setFileError(
        new ConversionError(
          "total-too-large",
          "The batch exceeds the 200 MB total limit.",
        ),
      );
      return;
    }
    setAdding(true);
    try {
      const classified = await Promise.all(incoming.map((file) => classifyBatchFile(file)));
      setQueue((current) => [
        ...current,
        ...classified.map((item) => ({
          ...item,
          status: (item.kind === "unsupported" || item.kind === "pdf"
            ? "skipped"
            : "pending") as QueueStatus,
        })),
      ]);
    } catch (cause) {
      setFileError(toConversionError(cause));
    } finally {
      setAdding(false);
    }
  };

  const removeItem = (id: string) => {
    setQueue((current) => current.filter((item) => item.id !== id));
    setResult(null);
  };

  const reset = () => {
    abortRef.current?.abort();
    setQueue([]);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const mergeResult = (base: BatchRunResult | null, next: BatchRunResult): BatchRunResult => ({
    outputs: [...(base?.outputs ?? []), ...next.outputs],
    failures: [...(base?.failures ?? []), ...next.failures],
    skipped: [...(base?.skipped ?? []), ...next.skipped],
    archive: next.archive ?? base?.archive,
  });

  const runQueue = async (items: QueueItem[], base: BatchRunResult | null) => {
    if (items.length === 0) return;
    setError(null);
    if (!base) setResult(null);
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 2,
      message: "Preparing the batch queue.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setQueue((current) =>
        current.map((item) =>
          items.some((candidate) => candidate.id === item.id)
            ? { ...item, status: "processing", error: undefined }
            : item,
        ),
      );
      const next = await runBatchConversion(items, {
        signal: controller.signal,
        onProgress: (value) =>
          setProgress({
            phase: value.phase,
            percent: value.percent,
            message: `${value.name} · ${value.index + 1} of ${value.total}`,
          }),
      });
      setQueue((current) =>
        current.map((item) => {
          const output = next.outputs.find((entry) => entry.sourceId === item.id);
          if (output) return { ...item, status: "success", output };
          const failure = next.failures.find((entry) => entry.id === item.id);
          if (failure) return { ...item, status: "failed", error: failure.message };
          const skipped = next.skipped.find((entry) => entry.id === item.id);
          if (skipped) return { ...item, status: "skipped", reason: skipped.reason };
          return item;
        }),
      );
      const combined = mergeResult(base, next);
      if (combined.outputs.length > 1) {
        combined.archive = await archiveOutputs(combined.outputs);
      }
      setResult(combined);
      setProgress({
        phase: "completed",
        percent: 100,
        message: "Batch conversion complete.",
      });
    } catch (cause) {
      setQueue((current) =>
        current.map((item) =>
          item.status === "processing" ? { ...item, status: "pending" } : item,
        ),
      );
      setError(toConversionError(cause));
    } finally {
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const run = () => {
    const pending = queue.filter(
      (item) => item.status === "pending" || item.status === "processing",
    );
    if (pending.length === 0) {
      setFileError(
        new ConversionError("no-files", "Add at least one convertible file."),
      );
      return;
    }
    void runQueue(pending, null);
  };

  const retryFailed = () => {
    const failed = queue.filter((item) => item.status === "failed");
    if (failed.length === 0) return;
    setQueue((current) =>
      current.map((item) =>
        item.status === "failed"
          ? { ...item, status: "pending", error: undefined }
          : item,
      ),
    );
    void runQueue(failed, result);
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    setQueue((current) =>
      current.map((item) =>
        item.status === "processing" ? { ...item, status: "pending" } : item,
      ),
    );
    setProgress((current) =>
      current ? { ...current, phase: "cancelled", message: "Batch conversion cancelled." } : null,
    );
  };

  const outputs = result?.outputs ?? [];
  const succeeds = queue.filter((item) => item.status === "success").length;
  const failures = queue.filter((item) => item.status === "failed").length;
  const skipped = queue.filter((item) => item.status === "skipped").length;

  return (
    <ToolShell
      title="Batch Convert"
      description="Convert mixed queues of images, text, Markdown and Office files to PDF with per-file status, retry and ZIP download."
      icon="Workflow"
      mode="hybrid"
      limits={
        <>
          Up to {BATCH_LIMITS.maxFiles} files and{" "}
          {formatBytes(BATCH_LIMITS.maxTotalBytes)} per batch. Images, text and
          Markdown stay in the browser; DOCX/XLSX/PPTX use the local APOS
          service.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Queue behavior</h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>Each file becomes one PDF output.</li>
              <li>Failed files do not discard successful outputs.</li>
              <li>Retry failed files without redoing successes.</li>
              <li>Multiple successes download as a ZIP.</li>
              <li>PDFs are skipped because they are already PDF.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">Per-file modes</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Images and text are converted in this tab. Office files are sent
              only to the APOS online conversion service. No external
              conversion API or shell command is used.
            </p>
          </Card>
        </>
      }
    >
      {result && outputs.length > 0 ? (
        <>
          <ConversionDownload
            output={{
              name: result.archive?.name ?? outputs[0].name,
              mimeType: result.archive ? "application/zip" : "application/pdf",
              size: result.archive?.size ?? outputs[0].bytes.byteLength,
              files: outputs.map((output) => ({
                name: output.name,
                mimeType: "application/pdf",
                bytes: output.bytes,
                size: output.bytes.byteLength,
              })),
              archive: result.archive
                ? {
                    name: result.archive.name,
                    mimeType: "application/zip",
                    bytes: result.archive.bytes,
                    size: result.archive.size,
                  }
                : undefined,
            }}
            onReset={reset}
            title={`${outputs.length} converted PDF${outputs.length === 1 ? "" : "s"} ready`}
          />
          <ConversionSummary
            summary={{
              converted: outputs.length,
              failed: result.failures.length,
              skipped: result.skipped.length,
              queue: queue.length,
              zip: result.archive?.name ?? "not needed",
            }}
            title="Batch result"
          />
          {result.failures.length > 0 ? (
            <ConversionWarnings
              warnings={result.failures.map((failure, index) => ({
                code: `batch-failure-${index}`,
                message: `${failure.name}: ${failure.message}`,
              }))}
            />
          ) : null}
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {queue.length === 0 ? (
        <ToolStep
          step={1}
          title="Add files to the batch"
          description="PNG, JPEG, WebP, GIF, BMP, DOCX, XLSX, PPTX, TXT and Markdown are supported. PDFs are skipped as already converted."
        >
          <ConversionDropzone
            accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.docx,.xlsx,.pptx,.txt,.md,.markdown,.pdf"
            onFiles={(files) => void addFiles(files)}
            multiple
            disabled={adding || running}
            title="Drop files for batch conversion"
            hint={`Up to ${BATCH_LIMITS.maxFiles} files / 200 MB · per-file status`}
            note="Office files use the APOS online conversion service; other formats stay in this browser."
            icon="Workflow"
            inputLabel="Choose files for batch conversion"
          />
          {adding ? (
            <p className="mt-2 text-[12.5px] text-muted">Classifying files…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-text">Batch queue</h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  {queue.length} file(s) · {succeeds} converted · {failures} failed ·{" "}
                  {skipped} skipped
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={reset}
                  disabled={running}
                  className={buttonClasses("ghost", "sm")}
                >
                  Clear
                </button>
                <label
                  className={buttonClasses(
                    "secondary",
                    "sm",
                    running ? "pointer-events-none opacity-50" : "",
                  )}
                >
                  Add files
                  <input
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.docx,.xlsx,.pptx,.txt,.md,.markdown,.pdf"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length > 0) void addFiles(files);
                      event.currentTarget.value = "";
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {queue.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2"
                >
                  <Icon name="FileText" className="mt-0.5 size-4 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-text">{item.name}</p>
                    <p className="mt-0.5 text-[11.5px] text-faint">
                      {formatBytes(item.size)} · {item.kind.toUpperCase()} ·{" "}
                      {item.mode === "local-service"
                        ? "online service"
                        : item.mode === "browser"
                          ? "browser"
                          : "skipped"}
                    </p>
                    {item.error ? (
                      <p className="mt-0.5 text-[11.5px] text-danger">{item.error}</p>
                    ) : null}
                    {item.reason && item.status === "skipped" ? (
                      <p className="mt-0.5 text-[11.5px] text-muted">{item.reason}</p>
                    ) : null}
                    {item.output ? (
                      <p className="mt-0.5 text-[11.5px] text-success">
                        {item.output.name} · {item.output.pages} page(s)
                      </p>
                    ) : null}
                  </div>
                  <Badge tone={STATUS_TONES[item.status]}>{item.status}</Badge>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    disabled={running}
                    className="text-[11.5px] text-danger hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <ToolStep
            step={2}
            title="Run the queue"
            description="Each file is converted independently. A failure is recorded without discarding other outputs."
          >
            <ConversionNote>
              PDFs in the queue are reported as skipped, because copying a PDF is
              not a conversion. Use Merge PDF or other PDF tools when appropriate.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Convert queue to PDF</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {queue.filter((item) => item.status === "pending").length} pending ·{" "}
                  {formatBytes(queue.reduce((sum, item) => sum + item.size, 0))}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {failures > 0 ? (
                  <button
                    type="button"
                    onClick={retryFailed}
                    disabled={running}
                    className={buttonClasses("secondary", "md")}
                  >
                    <Icon name="RefreshCw" className="size-4" />
                    Retry failed ({failures})
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={run}
                  disabled={
                    running ||
                    queue.every((item) => item.status !== "pending")
                  }
                  className={buttonClasses("primary", "md")}
                >
                  <Icon name="Workflow" className="size-4" />
                  Convert batch
                </button>
              </div>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
