import { useEffect, useMemo, useState } from "react";
import { getDocument } from "@/core/pdf/pdfjs";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { formatRotation, PROCESSING_LIMITS } from "@/core/engine/processing-limits";

export interface PdfThumbnail {
  pageNumber: number;
  src: string;
  width: number;
  height: number;
}

interface PdfThumbnailGridProps {
  file: File | null;
  maxPages?: number;
  selected?: Set<number>;
  onToggle?: (pageNumber: number) => void;
  rotations?: Record<number, number>;
  rotationLabels?: Record<number, number>;
  onRotate?: (pageNumber: number) => void;
  compact?: boolean;
  label?: string;
}

export function PdfThumbnailGrid({
  file,
  maxPages = PROCESSING_LIMITS.maxThumbnails,
  selected,
  onToggle,
  rotations = {},
  rotationLabels,
  onRotate,
  compact = false,
  label = "PDF pages",
}: PdfThumbnailGridProps) {
  const [thumbnails, setThumbnails] = useState<PdfThumbnail[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setThumbnails([]);
      setPageCount(0);
      setStatus("idle");
      setError(null);
      return;
    }
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;
    setStatus("loading");
    setError(null);
    setThumbnails([]);

    const load = async () => {
      try {
        const buffer = await file.arrayBuffer();
        loadingTask = getDocument({
          data: new Uint8Array(buffer),
        });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        setPageCount(pdf.numPages);
        const limit = Math.min(pdf.numPages, Math.max(1, maxPages));
        const rendered: PdfThumbnail[] = [];
        for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNumber);
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min(0.5, 190 / base.width, 250 / base.height);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas rendering is unavailable.");
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          rendered.push({
            pageNumber,
            src: canvas.toDataURL("image/jpeg", 0.78),
            width: Math.round(base.width),
            height: Math.round(base.height),
          });
          if (!cancelled && (pageNumber === limit || pageNumber % 4 === 0)) {
            setThumbnails([...rendered]);
          }
        }
        if (!cancelled) setStatus("ready");
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : String(cause);
        if (/password|encrypt/i.test(message)) {
          setError("This PDF is password-protected and cannot be previewed.");
        } else {
          setError("The PDF preview could not be rendered.");
        }
        setStatus("error");
      }
    };

    void load();
    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [file, maxPages]);

  const note = useMemo(() => {
    if (!file || status !== "ready" || pageCount <= maxPages) return null;
    return `Preview shows the first ${maxPages} of ${pageCount} pages. Processing still uses the pages you choose.`;
  }, [file, status, pageCount, maxPages]);

  if (!file) return null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {status === "loading" ? (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-faint">
            <Icon name="LoaderCircle" className="size-3.5 animate-spin" />
            Rendering preview…
          </span>
        ) : null}
      </div>

      {status === "error" ? (
        <p className="rounded-[8px] border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-muted">
          {error}
        </p>
      ) : null}

      {status === "loading" && thumbnails.length === 0 ? (
        <div className={compact ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"}>
          {Array.from({ length: compact ? 2 : 4 }, (_, index) => (
            <div
              key={index}
              className="aspect-[3/4] animate-pulse rounded-[8px] border border-border bg-surface-2"
            />
          ))}
        </div>
      ) : null}

      {thumbnails.length > 0 ? (
        <div
          className={cn(
            "grid gap-2",
            compact
              ? "grid-cols-2"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
          )}
        >
          {thumbnails.map((thumb) => {
            const isSelected = selected?.has(thumb.pageNumber) ?? false;
            const rotation = rotations[thumb.pageNumber] ?? 0;
            const labelRotation =
              rotationLabels?.[thumb.pageNumber] ?? rotation;
            return (
              <div
                key={thumb.pageNumber}
                className={cn(
                  "group relative rounded-[8px] border bg-surface p-1.5 transition-colors",
                  isSelected
                    ? "border-accent bg-accent-soft/40"
                    : "border-border hover:border-border-strong",
                )}
              >
                {onToggle ? (
                  <button
                    type="button"
                    onClick={() => onToggle(thumb.pageNumber)}
                    aria-pressed={isSelected}
                    aria-label={`Page ${thumb.pageNumber}${isSelected ? ", selected" : ""}`}
                    className="block w-full overflow-hidden rounded-[5px] border border-border bg-white text-left"
                  >
                    <img
                      src={thumb.src}
                      alt={`Page ${thumb.pageNumber} preview`}
                      className="block h-auto w-full"
                      style={{ transform: `rotate(${rotation}deg)` }}
                      loading="lazy"
                    />
                  </button>
                ) : (
                  <div className="block w-full overflow-hidden rounded-[5px] border border-border bg-white">
                    <img
                      src={thumb.src}
                      alt={`Page ${thumb.pageNumber} preview`}
                      className="block h-auto w-full"
                      style={{ transform: `rotate(${rotation}deg)` }}
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                  <span className="text-[11.5px] font-medium text-muted">
                    Page {thumb.pageNumber}
                  </span>
                  {labelRotation ? (
                    <span className="text-[11px] text-accent">
                      {formatRotation(labelRotation)}
                    </span>
                  ) : null}
                </div>
                {onRotate ? (
                  <button
                    type="button"
                    onClick={() => onRotate(thumb.pageNumber)}
                    className="absolute right-1 top-1 inline-flex size-7 items-center justify-center rounded-[5px] border border-border bg-surface/95 text-muted shadow-sm transition-colors hover:text-accent"
                    aria-label={`Rotate page ${thumb.pageNumber} 90 degrees`}
                    title="Rotate 90°"
                  >
                    <Icon name="RotateCw" className="size-3.5" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {note ? <p className="mt-2 text-[12.5px] text-faint">{note}</p> : null}
      {status === "ready" && pageCount > 0 && !note ? (
        <p className="mt-2 text-[12.5px] text-faint">
          {pageCount} page{pageCount === 1 ? "" : "s"} rendered locally.
        </p>
      ) : null}
    </div>
  );
}
