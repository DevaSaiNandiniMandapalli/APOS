import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import type { SelectedPdf } from "@/core/pdf/selected-pdf";
import { formatBytes } from "@/core/engine/processing-limits";

export function PageOpsFileCard({
  selected,
  onReplace,
  disabled,
}: {
  selected: SelectedPdf;
  onReplace: () => void;
  disabled?: boolean;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
          <Icon name="FileText" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium text-text">
            {selected.name}
          </p>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {formatBytes(selected.size)} · {selected.pageCount} page
            {selected.pageCount === 1 ? "" : "s"} · PDF {selected.pdfVersion}
          </p>
        </div>
        <button
          type="button"
          onClick={onReplace}
          disabled={disabled}
          className={buttonClasses("ghost", "sm", "h-8 px-2 text-[12.5px]")}
        >
          Replace file
        </button>
      </div>
    </Card>
  );
}

export function PageSelectionToolbar({
  pageCount,
  selectedCount,
  onSelectAll,
  onClear,
  disabled,
  previewLimit,
}: {
  pageCount: number;
  selectedCount: number;
  onSelectAll: () => void;
  onClear: () => void;
  disabled?: boolean;
  previewLimit?: number;
}) {
  return (
    <Card className="bg-surface-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={selectedCount > 0 ? "accent" : "neutral"}>
              {selectedCount} selected
            </Badge>
            <span className="text-[13px] text-muted">
              of {pageCount} page{pageCount === 1 ? "" : "s"}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-faint">
            Click a thumbnail to select or deselect a page.
            {previewLimit && pageCount > previewLimit
              ? ` The preview shows the first ${previewLimit} pages; Select all still selects every page.`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onSelectAll}
            disabled={disabled}
            className={buttonClasses("secondary", "sm", "h-8")}
          >
            Select all
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={disabled || selectedCount === 0}
            className={buttonClasses("ghost", "sm", "h-8")}
          >
            Clear selection
          </button>
        </div>
      </div>
    </Card>
  );
}

export function PageOpsPrivacyNote() {
  return (
    <Card className="border-success/20 bg-success-soft/30">
      <div className="flex items-start gap-2.5">
        <Icon name="ShieldCheck" className="mt-0.5 size-4 shrink-0 text-success" />
        <p className="text-[12.5px] leading-relaxed text-muted">
          The PDF stays in this browser tab. APOS does not upload it, call an
          external service, or keep a server-side copy.
        </p>
      </div>
    </Card>
  );
}

export function PageCountPreview({
  before,
  after,
  action,
}: {
  before: number;
  after: number;
  action: string;
}) {
  const delta = after - before;
  const invalid = after < 1;
  return (
    <Card className={invalid ? "border-danger/30 bg-danger-soft/40" : "bg-surface-2"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[13px] font-medium text-text">{action}</p>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {before} page{before === 1 ? "" : "s"} → {after} page
            {after === 1 ? "" : "s"} ({delta >= 0 ? "+" : ""}
            {delta})
          </p>
        </div>
        {invalid ? (
          <Badge tone="danger">Keep at least one page</Badge>
        ) : (
          <Badge tone="success">Valid result</Badge>
        )}
      </div>
    </Card>
  );
}
