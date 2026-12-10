import { useEffect, useRef, useState, type DragEvent } from "react";
import { getDocument } from "@/core/pdf/pdfjs";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { buttonClasses } from "@/components/ui/Button";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import type { SelectedPdf } from "@/core/pdf/selected-pdf";

export interface OfficeOption {
  value: string;
  title: string;
  description: string;
  badge?: string;
}

interface OfficeToolLayoutProps {
  toolTitle: string;
  landingTitle: string;
  landingHint: string;
  files: SelectedPdf[];
  onFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  loading: boolean;
  running: boolean;
  options: OfficeOption[];
  optionValue: string;
  onOptionChange: (value: string) => void;
  actionLabel: string;
  onAction: () => void;
  footerNote: string;
}

/**
 * iLovePDF-style two-pane tool layout: a light canvas holding the file cards
 * with an Add-more-files button, and a right panel with radio option cards
 * and the big convert button pinned at the bottom.
 */
export function OfficeToolLayout({
  toolTitle,
  landingTitle,
  landingHint,
  files,
  onFiles,
  onRemove,
  onClear,
  loading,
  running,
  options,
  optionValue,
  onOptionChange,
  actionLabel,
  onAction,
  footerNote,
}: OfficeToolLayoutProps) {
  if (files.length === 0) {
    return (
      <LandingDropzone
        title={landingTitle}
        hint={landingHint}
        disabled={running || loading}
        onFiles={onFiles}
      />
    );
  }
  return (
    <div className="grid overflow-hidden rounded-[12px] border border-border lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Left: light canvas with the file cards */}
      <div className="relative min-h-[460px] bg-surface-2/50 p-8">
        <div className="flex flex-wrap items-start justify-center gap-6">
          {files.map((item) => (
            <FileCard
              key={item.id}
              item={item}
              disabled={running}
              onRemove={() => onRemove(item.id)}
            />
          ))}
        </div>
        <label
          title="Add more files"
          className={cn(
            "absolute right-5 top-5 flex size-12 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-contrast shadow-[var(--shadow-sm)] transition-transform hover:scale-105",
            running && "pointer-events-none opacity-50",
          )}
        >
          <input
            type="file"
            accept=".pdf,application/pdf"
            multiple
            disabled={running || loading}
            onChange={(event) => {
              onFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            aria-label="Add more PDF files"
          />
          <Icon name="Plus" className="size-6" />
        </label>
        <button
          type="button"
          onClick={onClear}
          disabled={running}
          className={buttonClasses("ghost", "sm", "absolute bottom-4 left-1/2 -translate-x-1/2")}
        >
          Start over
        </button>
      </div>

      {/* Right: options panel with the pinned convert button */}
      <div className="flex flex-col border-t border-border bg-surface p-5 lg:border-l lg:border-t-0">
        <h2 className="text-center text-[19px] font-bold tracking-tight text-text">
          {toolTitle}
        </h2>
        <div className="mt-4 space-y-3" role="radiogroup" aria-label={toolTitle}>
          {options.map((option) => (
            <OptionRadioCard
              key={option.value}
              option={option}
              active={optionValue === option.value}
              disabled={running}
              onSelect={() => onOptionChange(option.value)}
            />
          ))}
        </div>
        <div className="mt-auto pt-8">
          <button
            type="button"
            onClick={onAction}
            disabled={running || loading}
            className={cn(
              buttonClasses("primary", "lg"),
              "flex h-14 w-full items-center justify-center gap-2.5 rounded-[10px] text-[17px] font-bold",
            )}
          >
            {running ? (
              <>
                <Icon name="LoaderCircle" className="size-5 animate-spin" />
                Converting…
              </>
            ) : (
              <>
                {actionLabel}
                <Icon name="ArrowRight" className="size-5" />
              </>
            )}
          </button>
          <p className="mt-2.5 text-center text-[11.5px] leading-relaxed text-faint">
            {footerNote}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Landing: one red select button, drop anywhere. */
function LandingDropzone({
  title,
  hint,
  disabled,
  onFiles,
}: {
  title: string;
  hint: string;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dragDepth, setDragDepth] = useState(0);

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list));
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
        "relative flex min-h-[440px] flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-4 py-12 text-center transition-colors sm:min-h-[500px]",
        dragging
          ? "border-accent bg-accent-soft/40"
          : "border-border bg-surface-2/40",
        disabled && "opacity-60",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        disabled={disabled}
        onChange={(event) => handleFiles(event.target.files)}
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label="Select PDF files"
      />
      <h2 className="text-[clamp(26px,4.5vw,36px)] font-bold leading-[1.15] tracking-tight text-text">
        {title}
      </h2>
      <p className="mx-auto mt-2.5 max-w-md text-[15px] leading-relaxed text-muted">
        {hint}
      </p>
      <span
        aria-hidden="true"
        className="pointer-events-none mt-8 inline-flex h-14 items-center justify-center rounded-[10px] bg-accent px-10 text-[17px] font-bold text-accent-contrast shadow-[var(--shadow-sm)]"
      >
        Select PDF files
      </span>
      <p className="mt-3 text-[13.5px] text-faint">or drop PDFs here</p>
      <p className="mt-1 text-[11.5px] text-faint">
        Up to {Math.round(CONVERSION_LIMITS.localServiceMaxBytes / (1024 * 1024))} MB
        and {CONVERSION_LIMITS.localServiceMaxPages} pages per file · up to 20 files
      </p>
    </div>
  );
}

/** White file card with a locally rendered first-page preview. */
function FileCard({
  item,
  disabled,
  onRemove,
}: {
  item: SelectedPdf;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <div className="w-44 overflow-hidden rounded-[8px] border border-border bg-white shadow-[var(--shadow-sm)]">
          <PageThumb file={item.file} />
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          className="absolute -right-2.5 -top-2.5 flex size-7 items-center justify-center rounded-full bg-accent text-accent-contrast shadow-md transition-transform hover:scale-110 disabled:opacity-50"
          aria-label={`Remove ${item.name}`}
          title="Remove file"
        >
          <Icon name="X" className="size-4" />
        </button>
      </div>
      <p className="mt-2 w-44 truncate text-center text-[12.5px] font-medium text-text" title={item.name}>
        {item.name}
      </p>
      <p className="text-[11px] text-faint">
        {item.pageCount} page{item.pageCount === 1 ? "" : "s"}
      </p>
    </div>
  );
}

/** Minimal first-page thumbnail rendered with pdf.js. */
function PageThumb({ file }: { file: File }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;
    const load = async () => {
      try {
        const buffer = new Uint8Array(await file.arrayBuffer());
        loadingTask = getDocument({ data: buffer });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        const page = await pdf.getPage(1);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(0.5, 176 / base.width, 230 / base.height);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const context = canvas.getContext("2d");
        if (!context) return;
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        if (cancelled) return;
        setSrc(canvas.toDataURL("image/jpeg", 0.8));
        page.cleanup();
        void loadingTask.destroy();
      } catch {
        if (!cancelled) setSrc(null);
      }
    };
    void load();
    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [file]);

  if (!src) {
    return (
      <div className="flex aspect-[3/4] items-center justify-center bg-surface-2">
        <Icon name="LoaderCircle" className="size-5 animate-spin text-faint" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={`First page of ${file.name}`}
      className="block h-auto w-full"
    />
  );
}

function OptionRadioCard({
  option,
  active,
  disabled,
  onSelect,
}: {
  option: OfficeOption;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-[10px] border px-4 py-3.5 transition-colors",
        active
          ? "border-accent bg-accent-soft/30"
          : "border-border bg-surface hover:border-border-strong",
        disabled && "cursor-default opacity-70",
      )}
    >
      <input
        type="radio"
        name="office-option"
        value={option.value}
        checked={active}
        disabled={disabled}
        onChange={onSelect}
        className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-bold text-text">{option.title}</span>
          {option.badge ? (
            <span className="rounded-[5px] border border-warning/40 bg-warning-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
              {option.badge}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">
          {option.description}
        </span>
      </span>
    </label>
  );
}
