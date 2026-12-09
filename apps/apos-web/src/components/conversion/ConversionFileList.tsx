import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { formatBytes } from "@/core/engine/processing-limits";
import { cn } from "@/lib/cn";

export interface ConversionFileItem {
  id: string;
  name: string;
  size: number;
  meta?: string;
  detail?: string;
  error?: string;
}

export function ConversionFileList({
  items,
  onRemove,
  empty,
  className,
}: {
  items: ConversionFileItem[];
  onRemove?: (id: string) => void;
  empty?: string;
  className?: string;
}) {
  if (items.length === 0) {
    return empty ? (
      <p className="text-[12.5px] text-faint">{empty}</p>
    ) : null;
  }
  return (
    <ul className={cn("space-y-1.5", className)}>
      {items.map((item) => (
        <li
          key={item.id}
          className="flex flex-wrap items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2"
        >
          <Icon name="FileText" className="size-4 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-text">
              {item.name}
            </p>
            <p className="text-[11.5px] text-faint">
              {formatBytes(item.size)}
              {item.meta ? ` · ${item.meta}` : ""}
            </p>
            {item.detail ? (
              <p className="mt-0.5 text-[11.5px] text-muted">{item.detail}</p>
            ) : null}
            {item.error ? (
              <p className="mt-0.5 text-[11.5px] text-danger">{item.error}</p>
            ) : null}
          </div>
          {onRemove ? (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className={buttonClasses("ghost", "sm", "size-7 p-0 text-danger")}
              aria-label={`Remove ${item.name}`}
            >
              <Icon name="X" className="size-3.5" />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
