import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import type { ConversionProgress } from "@/core/conversion/conversion-types";

export function ConversionProgressPanel({
  progress,
  onCancel,
  running = true,
}: {
  progress: ConversionProgress;
  onCancel?: () => void;
  running?: boolean;
}) {
  const cancelled = progress.phase === "cancelled";
  return (
    <Card>
      <div className="flex items-start gap-3">
        <Icon
          name={cancelled ? "X" : "LoaderCircle"}
          className={
            cancelled
              ? "mt-0.5 size-4 shrink-0 text-muted"
              : "mt-0.5 size-4 shrink-0 animate-spin text-accent"
          }
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-medium text-text">{progress.message}</p>
            <span className="text-[12px] tabular-nums text-muted">
              {progress.percent}%
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] capitalize text-faint">
              {progress.phase}
            </span>
            {onCancel && running ? (
              <button
                type="button"
                onClick={onCancel}
                className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11.5px]")}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
