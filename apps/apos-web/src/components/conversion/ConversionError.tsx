import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import type { ConversionError } from "@/core/conversion/conversion-errors";

export function ConversionErrorPanel({ error }: { error: ConversionError }) {
  return (
    <Card className="border-danger/30 bg-danger-soft/50">
      <div className="flex items-start gap-2.5">
        <Icon name="AlertTriangle" className="mt-0.5 size-4 shrink-0 text-danger" />
        <div className="min-w-0">
          <p className="text-[14px] font-medium text-text">{error.message}</p>
          {error.detail ? (
            <p className="mt-1 break-words text-[12.5px] leading-relaxed text-muted">
              {error.detail}
            </p>
          ) : null}
          {error.warnings.length > 0 ? (
            <ul className="mt-1.5 space-y-1">
              {error.warnings.map((warning, index) => (
                <li
                  key={`${warning.code}-${index}`}
                  className="text-[12px] leading-relaxed text-muted"
                >
                  {warning.message}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-1 font-mono text-[11.5px] text-faint">
            Code: {error.code}
          </p>
        </div>
      </div>
    </Card>
  );
}
