import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell } from "@/components/processing/ToolShell";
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
  COMPRESSION_MODES,
  type CompressionMode,
} from "@/core/pdf/compress-pdf";

export function CompressPdfTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [mode, setMode] = useState<CompressionMode>("balanced");
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const summary = result?.summary;
  const originalBytes = Number(summary?.originalBytes ?? selected?.size ?? 0);
  const outputBytes = Number(summary?.outputBytes ?? result?.files[0]?.bytes.byteLength ?? 0);
  const bytesSaved = Number(summary?.bytesSaved ?? originalBytes - outputBytes);
  const percentReduction = Number(summary?.percentReduction ?? 0);
  const durationMs = Number(summary?.durationMs ?? 0);
  const outputLarger = summary?.outputLarger === true || outputBytes > originalBytes;
  const noReduction = outputBytes >= originalBytes;
  const imagesOptimized = Number(summary?.imagesOptimized ?? 0);
  const imagesSkipped = Number(summary?.imagesSkipped ?? 0);
  const imagesDeduplicated = Number(summary?.imagesDeduplicated ?? 0);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      setSelected(await inspectSelectedPdf(file));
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
    setMode("balanced");
  };

  const compress = async () => {
    if (!selected) return;
    try {
      const input = await toProcessingInput(selected);
      await run("compress-pdf", [input], { mode });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const modeCards: Array<{
    id: CompressionMode;
    title: string;
    subtitle: string;
  }> = [
    { id: "high", title: "Extreme compression", subtitle: "Less quality, high compression" },
    { id: "balanced", title: "Recommended compression", subtitle: "Good quality, good compression" },
    { id: "low", title: "Less compression", subtitle: "High quality, targets 10%+" },
  ];

  return (
    <ToolShell
      title="Compress PDF"
      description="Reduce PDF size while keeping text, fonts and forms intact. The result is measured honestly, including when the output grows."
      icon="Minimize2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxPagesPerFile} pages. Every mode targets at
          least 10% reduction: lossless cleanup first, with automatic stronger
          passes when needed and the smallest verified result wins.
        </>
      }
    >
      {result ? (
        <div className="space-y-3">
          <Card
            className={
              outputLarger
                ? "border-warning/30 bg-warning-soft/40"
                : "border-success/30 bg-success-soft/40"
            }
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-text">
                  {outputLarger
                    ? "Output is larger than the source"
                    : noReduction
                      ? "No reduction achieved"
                      : "Compression result"}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {String(summary?.modeLabel ?? COMPRESSION_MODES[mode].label)} ·{" "}
                  {durationMs} ms ·{" "}
                  {imagesOptimized} image{imagesOptimized === 1 ? "" : "s"} optimized
                  {imagesSkipped > 0 ? `, ${imagesSkipped} skipped` : ""}
                  {imagesDeduplicated > 0
                    ? `, ${imagesDeduplicated} duplicate${imagesDeduplicated === 1 ? "" : "s"} removed`
                    : ""}
                </p>
              </div>
              <Badge tone={noReduction ? "warning" : "success"}>
                {noReduction ? "No reduction" : `${percentReduction}% smaller`}
              </Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Original</p>
                <p className="text-[13.5px] font-semibold text-text">{formatBytes(originalBytes)}</p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Compressed</p>
                <p className="text-[13.5px] font-semibold text-text">{formatBytes(outputBytes)}</p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Bytes saved</p>
                <p className="text-[13.5px] font-semibold text-text">
                  {bytesSaved > 0 ? `-${formatBytes(bytesSaved)}` : `+${formatBytes(Math.abs(bytesSaved))}`}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Reduction</p>
                <p className="text-[13.5px] font-semibold text-text">{percentReduction}%</p>
              </div>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              {outputLarger
                ? "The output is larger. The source was not modified; download only if the result is useful."
                : noReduction
                  ? "The output is the same size or not smaller. The source was not modified; download only if the result is useful."
                  : "The output was reopened and its page count and page dimensions were checked before download."}
            </p>
          </Card>
          <DownloadPanel
            files={result.files}
            onReset={clearAll}
            title="Compressed PDF is ready"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Left: soft preview zone with the file card */}
          <div className="flex min-h-[380px] items-center justify-center rounded-[14px] border border-accent/15 bg-accent-soft/40 p-5 sm:min-h-[460px]">
            {!selected ? (
              <div className="w-full max-w-md">
                <PdfDropzone
                  onFiles={(files) => void addFile(files)}
                  disabled={loadingFile || running}
                  title="Drop a PDF to compress"
                  hint="Choose a PDF from your device"
                />
                {loadingFile ? (
                  <p className="mt-2 text-center text-[12.5px] text-muted">Reading PDF.</p>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className="w-52 overflow-hidden rounded-[10px] border border-border bg-surface shadow-[var(--shadow-sm)]">
                  <PdfThumbnailGrid
                    file={selected.file}
                    maxPages={1}
                    compact
                    label="First page preview"
                  />
                </div>
                <p className="mt-2.5 max-w-[240px] truncate text-[13px] font-medium text-text">
                  {selected.name}
                </p>
                <p className="text-[12px] text-faint">
                  {formatBytes(selected.size)} · {selected.pageCount} page
                  {selected.pageCount === 1 ? "" : "s"}
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={running}
                  className={buttonClasses("ghost", "sm", "mt-2")}
                >
                  Replace file
                </button>
              </div>
            )}
          </div>

          {/* Right: settings + big action button */}
          <div className="flex flex-col">
            <h2 className="text-[16px] font-semibold text-text">Compression level</h2>
            <div className="mt-3 space-y-2.5">
              {modeCards.map((card) => {
                const active = mode === card.id;
                return (
                  <label
                    key={card.id}
                    className={
                      "flex cursor-pointer items-start gap-3 rounded-[10px] border px-3.5 py-3 transition-colors " +
                      (active
                        ? "border-accent bg-accent-soft/30"
                        : "border-border bg-surface hover:border-border-strong")
                    }
                  >
                    <input
                      type="radio"
                      name="compression-mode"
                      value={card.id}
                      checked={active}
                      disabled={running}
                      onChange={() => setMode(card.id)}
                      className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold text-text">
                        {card.title}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted">
                        {card.subtitle}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="mt-2.5 text-[12px] leading-relaxed text-faint">
              {COMPRESSION_MODES[mode].description}
            </p>

            <button
              type="button"
              onClick={() => void compress()}
              disabled={running || !selected}
              className={buttonClasses(
                "primary",
                "lg",
                "mt-auto flex h-14 w-full items-center justify-between rounded-[10px] px-6 text-[17px] font-semibold",
              )}
            >
              Compress PDF
              <Icon name="ArrowRight" className="size-5" />
            </button>
            <p className="mt-2 text-center text-[11.5px] text-faint">
              Runs in this browser tab; the source file is never uploaded or changed.
            </p>
          </div>
        </div>
      )}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}
    </ToolShell>
  );
}
