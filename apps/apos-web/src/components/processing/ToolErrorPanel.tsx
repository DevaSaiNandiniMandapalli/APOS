import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import type { ProcessingError } from "@/core/engine/processing-errors";

export function ToolErrorPanel({ error }: { error: ProcessingError }) {
  return (
    <Card className="border-danger/30 bg-danger-soft/50">
      <div className="flex items-start gap-2.5">
        <Icon name="AlertTriangle" className="mt-0.5 size-4 shrink-0 text-danger" />
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-text">{error.message}</p>
          {error.detail ? (
            <p className="mt-1 break-words text-[11.5px] leading-relaxed text-muted">
              {error.detail}
            </p>
          ) : null}
          <p className="mt-1 text-[11px] text-faint">Code: {error.code}</p>
        </div>
      </div>
    </Card>
  );
}
