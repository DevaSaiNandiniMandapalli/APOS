import { Card } from "@/components/ui/Card";

function labelFor(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/^./, (character) => character.toUpperCase());
}

function valueFor(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function ConversionSummary({
  summary,
  title = "Conversion summary",
}: {
  summary: Record<string, unknown>;
  title?: string;
}) {
  const entries = Object.entries(summary).filter(
    ([key]) => key !== "converter" && key !== "mode",
  );
  if (entries.length === 0) return null;
  return (
    <Card>
      <h2 className="text-[14px] font-semibold text-text">{title}</h2>
      <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {entries.map(([key, value]) => (
          <div
            key={key}
            className="flex items-start justify-between gap-3 rounded-[7px] bg-surface-2 px-2.5 py-1.5"
          >
            <dt className="text-[12.5px] text-faint">{labelFor(key)}</dt>
            <dd className="min-w-0 break-words text-right text-[13px] font-medium text-text">
              {valueFor(value)}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
