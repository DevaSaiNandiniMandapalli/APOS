import { useRef, useState, type DragEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell } from "@/components/processing/ToolShell";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { useConversionCapabilities, useServerConversion } from "@/core/conversion/useConversion";
import { formatBytes } from "@/core/engine/processing-limits";
import { localResultToOutput } from "./server-output";
import { useServerPdfFile } from "./useServerPdfFile";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { cn } from "@/lib/cn";

type WordMode = "flow" | "pages";

/**
 * iLovePDF-style flow: a centered hero with one big red "Select PDF file"
 * button on landing; after choosing a file, a light canvas with the file
 * card on the left and the option panel with the pinned red convert button
 * on the right.
 */
export function PdfToWordTool() {
  const { selected, addFiles, clear, loading, error: fileError } =
    useServerPdfFile();
  const [mode, setMode] = useState<WordMode>("flow");
  const {
    capabilities,
    loading: capabilityLoading,
    refresh,
  } = useConversionCapabilities();
  const { run, cancel, reset, running, progress, result, error } =
    useServerConversion();

  const capability = capabilities?.engines.find(
    (item) => item.id === "pdf-to-word",
  );
  const serviceReady = Boolean(capability?.available);
  const canRun = Boolean(selected) && !running && serviceReady && !loading;

  const handleFiles = (files: File[]) => {
    reset();
    void addFiles(files);
  };
  const handleReset = () => {
    clear();
    reset();
  };
  const handleConvert = async () => {
    if (!selected || !canRun) return;
    await run("pdf-to-word", selected.file, { mode });
  };

  return (
    <ToolShell mode="local-service" hideHeader>
      {result ? (
        <>
          <ConversionDownload
            output={localResultToOutput(result)}
            onReset={handleReset}
            title="Editable Word document is ready"
          />
          <ConversionSummary summary={result.summary as Record<string, unknown>} />
          <ConversionWarnings warnings={result.warnings} />
        </>
      ) : (
        <>
          {fileError ? <ConversionErrorPanel error={fileError} /> : null}
          {error ? <ConversionErrorPanel error={error} /> : null}
          {running && progress ? (
            <ConversionProgressPanel progress={progress} onCancel={cancel} />
          ) : null}

          {!selected ? (
            <HeroDropzone onFiles={handleFiles} disabled={running || loading} />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
              {/* Left: light canvas with the file card */}
              <div className="flex min-h-[420px] items-center justify-center rounded-[14px] border border-accent/15 bg-accent-soft/40 p-5">
                <div className="flex flex-col items-center">
                  <div className="w-52 overflow-hidden rounded-[10px] border border-border bg-surface shadow-[var(--shadow-sm)]">
                    <PdfThumbnailGrid
                      file={selected.file}
                      maxPages={1}
                      compact
                      label="First page preview"
                    />
                  </div>
                  <p className="mt-2.5 max-w-[260px] truncate text-[13px] font-medium text-text">
                    {selected.name}
                  </p>
                  <p className="text-[12px] text-faint">
                    {selected.pageCount} page{selected.pageCount === 1 ? "" : "s"} ·{" "}
                    {formatBytes(selected.size)}
                  </p>
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={running}
                    className={buttonClasses("ghost", "sm", "mt-2")}
                  >
                    Replace file
                  </button>
                </div>
              </div>

              {/* Right: option panel with the pinned convert button */}
              <div className="flex flex-col">
                <h2 className="text-[17px] font-bold text-text">PDF to Word</h2>
                <div className="mt-3 space-y-2.5">
                  <ModeRadioCard
                    value="flow"
                    active={mode === "flow"}
                    disabled={running}
                    onSelect={() => setMode("flow")}
                    title="No OCR"
                    description="Convert PDFs with selectable text into editable Word files."
                  />
                  <ModeRadioCard
                    value="pages"
                    active={mode === "pages"}
                    disabled={running}
                    onSelect={() => setMode("pages")}
                    title="Page-preserving"
                    description="Each source page starts a new Word section with the same page size."
                  />
                </div>
                <p className="mt-2.5 text-[12px] leading-relaxed text-faint">
                  {mode === "flow"
                    ? "Text, headings and tables are reconstructed in reading order. Page boundaries may shift as Word reflows the content."
                    : "Text stays editable and is not pinned to absolute coordinates."}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {capabilityLoading ? (
                    <span className="text-[12px] text-faint">
                      Checking the conversion service…
                    </span>
                  ) : serviceReady ? (
                    <Badge tone="success">Service online</Badge>
                  ) : (
                    <>
                      <Badge tone="warning">Service temporarily unavailable</Badge>
                      <button
                        type="button"
                        onClick={() => void refresh()}
                        className={buttonClasses("secondary", "sm")}
                      >
                        <Icon name="RefreshCw" className="size-3.5" />
                        Check again
                      </button>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleConvert()}
                  disabled={!canRun}
                  className={buttonClasses(
                    "primary",
                    "lg",
                    "mt-auto flex h-14 w-full items-center justify-between rounded-[10px] px-6 text-[17px] font-semibold",
                  )}
                >
                  Convert to WORD
                  <Icon name="ArrowRight" className="size-5" />
                </button>
                <p className="mt-2 text-center text-[11.5px] text-faint">
                  Uploaded over an encrypted connection, then deleted after
                  processing.
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
}

/** Landing hero: big title, one red select button, drag-and-drop anywhere. */
function HeroDropzone({
  onFiles,
  disabled,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dragDepth, setDragDepth] = useState(0);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFiles(Array.from(files));
    if (inputRef.current) inputRef.current.value = "";
  };
  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragDepth((depth) => depth + 1);
    setDragging(true);
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragDepth((depth) => Math.max(0, depth - 1));
    if (dragDepth <= 1) setDragging(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    setDragDepth(0);
    if (disabled) return;
    handleFiles(event.dataTransfer.files);
  };

  return (
    <div
      onDragEnter={onDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "relative mt-2 flex min-h-[440px] flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-4 py-10 text-center transition-colors sm:min-h-[520px]",
        dragging
          ? "border-accent bg-accent-soft/40"
          : "border-transparent bg-surface-2/40",
        disabled && "opacity-60",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        disabled={disabled}
        onChange={(event) => handleFiles(event.target.files)}
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label="Select a PDF file to convert to Word"
      />
      <h1 className="text-[clamp(30px,5.5vw,44px)] font-bold leading-[1.1] tracking-tight text-text">
        PDF to WORD Converter
      </h1>
      <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed text-muted">
        Convert your PDF to Word documents with editable text and tables.
      </p>
      <p className="mt-1.5 text-[12.5px] text-faint">
        Uploaded over an encrypted connection · deleted right after processing
      </p>
      {/* Visual button only: clicks pass through to the file input above. */}
      <span
        aria-hidden="true"
        className="pointer-events-none mt-8 inline-flex h-14 items-center justify-center rounded-[10px] bg-accent px-12 text-[18px] font-bold text-accent-contrast shadow-[var(--shadow-sm)]"
      >
        Select PDF file
      </span>
      <p className="mt-3 text-[13.5px] text-faint">or drop PDF here</p>
      <p className="mt-1 text-[11.5px] text-faint">
        PDF only · up to{" "}
        {Math.round(CONVERSION_LIMITS.localServiceMaxBytes / (1024 * 1024))} MB ·{" "}
        {CONVERSION_LIMITS.localServiceMaxPages} pages
      </p>
    </div>
  );
}

function ModeRadioCard({
  value,
  active,
  disabled,
  onSelect,
  title,
  description,
}: {
  value: WordMode;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
  title: string;
  description: string;
}) {
  return (
    <label
      key={value}
      className={
        "flex cursor-pointer items-start gap-3 rounded-[10px] border px-3.5 py-3 transition-colors " +
        (active
          ? "border-accent bg-accent-soft/30"
          : "border-border bg-surface hover:border-border-strong")
      }
    >
      <input
        type="radio"
        name="word-mode"
        value={value}
        checked={active}
        disabled={disabled}
        onChange={onSelect}
        className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
      />
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-text">
          {title}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted">
          {description}
        </span>
      </span>
    </label>
  );
}
