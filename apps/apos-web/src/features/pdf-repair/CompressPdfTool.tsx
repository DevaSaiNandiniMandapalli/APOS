import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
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
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, toProcessingInput, type SelectedPdf } from "@/core/pdf/selected-pdf";
import {
  COMPRESSION_MODES,
  type CompressionMode,
} from "@/core/pdf/compress-pdf";

const MODE_ORDER: CompressionMode[] = ["low", "balanced", "high"];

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

  const selectedDimensions = useMemo(() => {
    if (!selected || selected.dimensions.length === 0) return "—";
    const first = selected.dimensions[0];
    return selected.dimensions.length === 1
      ? first
      : `${first} + ${selected.dimensions.length - 1} more`;
  }, [selected]);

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

  return (
    <ToolShell
      title="Compress PDF"
      description="Reduce PDF size with a structural rewrite and conservative JPEG downsampling. The result is measured honestly, including when the output grows."
      icon="Minimize2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxPagesPerFile} pages. Images are re-encoded only
          when safely supported; text, fonts, forms and annotations are not
          rasterized.
        </>
      }
      aside={
        <>
          <ConversionPrivacyDisclosure mode="browser" />
          <Card>
            <h2 className="text-[14px] font-semibold text-text">What can change</h2>
            <ul className="mt-1.5 space-y-1 text-[12.5px] leading-relaxed text-muted">
              <li>Structural object streams are rewritten.</li>
              <li>Identical duplicate images are removed; every page still shows them.</li>
              <li>Large JPEG photos may be downsampled and re-encoded.</li>
              <li>Lossless Flate images may be converted to JPEG.</li>
              <li>CMYK, masked, indexed and unsupported images are skipped.</li>
              <li>Text, fonts, page size, forms, links and annotations are preserved.</li>
              <li>Existing digital signatures are invalidated by compression.</li>
              <li>Output size is measured; no reduction is guaranteed.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">Honest result</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              Already-compressed or small PDFs can grow after a rewrite. APOS
              reports the real bytes and warns you instead of claiming success.
            </p>
          </Card>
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
                  {COMPRESSION_MODES[mode].label} · {durationMs} ms ·{" "}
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
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!selected ? (
        <ToolStep
          step={1}
          title="Choose a PDF to compress"
          description="The file is read locally. No upload is required."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to compress"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? <p className="mt-2 text-[12.5px] text-muted">Reading PDF.</p> : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileText" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">{selected.name}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {formatBytes(selected.size)} · {selected.pageCount} pages · {selectedDimensions} · PDF {selected.pdfVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={clearAll}
                disabled={running}
                className={buttonClasses("ghost", "sm", "h-8 px-2 text-[12.5px]")}
              >
                Replace file
              </button>
            </div>
          </Card>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-text">Compression mode</h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  An image is replaced only when the re-encoded copy is at least 5% smaller; otherwise the original pixels stay.
                </p>
              </div>
              <Badge tone="neutral">{mode === "balanced" ? "Recommended" : mode === "high" ? "Smaller file" : "High quality"}</Badge>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MODE_ORDER.map((item) => {
                const definition = COMPRESSION_MODES[item];
                const active = mode === item;
                return (
                  <label
                    key={item}
                    className={
                      "cursor-pointer rounded-[8px] border px-3 py-2.5 " +
                      (active ? "border-accent bg-accent-soft/40" : "border-border bg-surface-2")
                    }
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="compression-mode"
                        value={item}
                        checked={active}
                        disabled={running}
                        onChange={() => setMode(item)}
                        className="size-4 accent-[var(--color-accent)]"
                      />
                      <span className="text-[13px] font-medium text-text">{definition.label}</span>
                    </span>
                    <span className="mt-1 block text-[11.5px] leading-relaxed text-muted">
                      {definition.description}
                    </span>
                  </label>
                );
              })}
            </div>
          </Card>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-text">File preview</h2>
              <span className="text-[12px] text-faint">First pages, rendered locally</span>
            </div>
            <div className="mt-2 max-w-xl">
              <PdfThumbnailGrid
                file={selected.file}
                maxPages={6}
                compact
                label="First pages"
              />
            </div>
          </Card>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void compress()}
              disabled={running}
              className={buttonClasses("primary", "lg", "min-w-[220px]")}
            >
              <Icon name="Minimize2" className="size-4" />
              Compress PDF
            </button>
            <span className="text-[12px] text-faint">
              Compression runs locally; the source file is never changed.
            </span>
          </div>
        </>
      )}
    </ToolShell>
  );
}
