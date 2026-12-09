import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export function PdfEditorToolbar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5 rounded-[9px] border border-border bg-surface px-2 py-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function UndoRedoButtons({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo}
        className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
      >
        <Icon name="Undo2" className="size-3.5" />
        Undo
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
        aria-label="Redo"
        title="Redo (Ctrl+Y)"
      >
        <Icon name="Redo2" className="size-3.5" />
        Redo
      </button>
    </div>
  );
}

export function ZoomControls({
  zoom,
  onZoom,
  fitWidth,
  onFitWidth,
}: {
  zoom: number;
  onZoom: (zoom: number) => void;
  fitWidth: boolean;
  onFitWidth: (fit: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onZoom(Math.max(0.4, zoom - 0.15))}
        className={buttonClasses("ghost", "sm", "size-8 p-0")}
        aria-label="Zoom out"
      >
        <Icon name="Minus" className="size-3.5" />
      </button>
      <span className="w-12 text-center text-[11px] tabular-nums text-muted">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        onClick={() => onZoom(Math.min(3, zoom + 0.15))}
        className={buttonClasses("ghost", "sm", "size-8 p-0")}
        aria-label="Zoom in"
      >
        <Icon name="Plus" className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onFitWidth(!fitWidth)}
        aria-pressed={fitWidth}
        className={buttonClasses(
          fitWidth ? "secondary" : "ghost",
          "sm",
          "h-8 px-2 text-[11px]",
        )}
      >
        Fit width
      </button>
    </div>
  );
}

export function PageNavigation({
  pageNumber,
  pageCount,
  onChange,
  itemLabel = "Page",
}: {
  pageNumber: number;
  pageCount: number;
  onChange: (page: number) => void;
  itemLabel?: string;
}) {
  const safeCount = Math.max(1, pageCount);
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, pageNumber - 1))}
        disabled={pageNumber <= 1}
        className={buttonClasses("ghost", "sm", "size-8 p-0")}
        aria-label="Previous page"
      >
        <Icon name="ChevronLeft" className="size-3.5" />
      </button>
      <label className="flex items-center gap-1 text-[11px] text-muted">
        <span className="sr-only">{itemLabel}</span>
        <input
          type="number"
          min={1}
          max={safeCount}
          value={pageNumber}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isInteger(next)) {
              onChange(Math.min(safeCount, Math.max(1, next)));
            }
          }}
          className="h-8 w-12 rounded-[5px] border border-border bg-surface px-1.5 text-center text-[11px] text-text outline-none focus:border-accent/50"
          aria-label={`${itemLabel} number`}
        />
        <span>/ {safeCount}</span>
      </label>
      <button
        type="button"
        onClick={() => onChange(Math.min(safeCount, pageNumber + 1))}
        disabled={pageNumber >= safeCount}
        className={buttonClasses("ghost", "sm", "size-8 p-0")}
        aria-label="Next page"
      >
        <Icon name="ChevronRight" className="size-3.5" />
      </button>
    </div>
  );
}

export function EditorStatusCard({
  title,
  children,
  tone = "neutral",
}: {
  title: string;
  children: ReactNode;
  tone?: "neutral" | "warning";
}) {
  return (
    <Card
      className={
        tone === "warning" ? "border-warning/30 bg-warning-soft/40" : undefined
      }
    >
      <h2 className="text-[13px] font-semibold text-text">{title}</h2>
      <div className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
        {children}
      </div>
    </Card>
  );
}
