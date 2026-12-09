import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";

export function ConversionPreview({
  title,
  description,
  children,
  empty,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  empty?: string;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-text">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-[12px] text-muted">{description}</p>
          ) : null}
        </div>
        <Icon name="Eye" className="size-4 text-faint" />
      </div>
      <div className="mt-3">
        {children ?? (
          <p className="rounded-[8px] border border-dashed border-border-strong bg-surface-2 px-3 py-6 text-center text-[12.5px] text-faint">
            {empty ?? "No preview yet."}
          </p>
        )}
      </div>
    </Card>
  );
}
