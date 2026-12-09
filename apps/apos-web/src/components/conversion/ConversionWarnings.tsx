import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import type { ConversionWarning } from "@/core/conversion/conversion-types";

export function ConversionWarnings({
  warnings,
}: {
  warnings: ConversionWarning[];
}) {
  if (warnings.length === 0) return null;
  return (
    <Card className="border-warning/30 bg-warning-soft/40">
      <div className="flex items-start gap-2.5">
        <Icon
          name="AlertTriangle"
          className="mt-0.5 size-4 shrink-0 text-warning"
        />
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-text">
            Conversion warnings
          </h2>
          <ul className="mt-1.5 space-y-1.5">
            {warnings.map((warning, index) => (
              <li
                key={`${warning.code}-${index}`}
                className="text-[12.5px] leading-relaxed text-muted"
              >
                {warning.message}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
