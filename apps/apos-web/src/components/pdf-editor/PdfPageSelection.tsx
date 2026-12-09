import { useEffect, useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { parseRangeList } from "@/core/pdf/page-ranges";
import { toConversionError } from "@/core/conversion/conversion-errors";

interface PdfPageSelectionProps {
  pageCount: number;
  selected: Set<number>;
  onChange: (selected: Set<number>) => void;
  label?: string;
  disabled?: boolean;
}

export function PdfPageSelection({
  pageCount,
  selected,
  onChange,
  label = "Pages",
  disabled = false,
}: PdfPageSelectionProps) {
  const [range, setRange] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"all" | "first" | "last" | "range" | "custom">(
    "all",
  );

  useEffect(() => {
    if (mode === "all" && selected.size !== pageCount) {
      setMode("custom");
    }
  }, [mode, pageCount, selected.size]);

  const apply = (next: Set<number>, nextMode: typeof mode) => {
    setMode(nextMode);
    onChange(next);
    setError(null);
  };

  const applyRange = () => {
    try {
      const parsed = parseRangeList(range, pageCount).flat();
      const unique = [...new Set(parsed)];
      if (unique.length === 0) {
        setError("Select at least one page.");
        return;
      }
      apply(new Set(unique), "range");
    } catch (cause) {
      setError(toConversionError(cause).message);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12.5px] font-medium text-text">{label}</span>
        <button
          type="button"
          onClick={() =>
            apply(
              new Set(Array.from({ length: pageCount }, (_, index) => index + 1)),
              "all",
            )
          }
          disabled={disabled}
          className={buttonClasses(
            mode === "all" ? "secondary" : "ghost",
            "sm",
            "h-8 px-2 text-[12px]",
          )}
        >
          All pages
        </button>
        <button
          type="button"
          onClick={() => apply(new Set([1]), "first")}
          disabled={disabled || pageCount === 0}
          className={buttonClasses(
            mode === "first" ? "secondary" : "ghost",
            "sm",
            "h-8 px-2 text-[12px]",
          )}
        >
          First page
        </button>
        <button
          type="button"
          onClick={() => apply(new Set([pageCount]), "last")}
          disabled={disabled || pageCount === 0}
          className={buttonClasses(
            mode === "last" ? "secondary" : "ghost",
            "sm",
            "h-8 px-2 text-[12px]",
          )}
        >
          Last page
        </button>
        <span className="ml-1 text-[12px] text-faint">
          {selected.size} of {pageCount} selected
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-end gap-1.5">
        <label className="min-w-[150px] flex-1">
          <span className="text-[11.5px] text-faint">Custom range</span>
          <input
            value={range}
            onChange={(event) => setRange(event.target.value)}
            placeholder="1-3, 5, 8"
            disabled={disabled}
            className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-2 font-mono text-[12px] text-text outline-none focus:border-accent/50"
          />
        </label>
        <button
          type="button"
          onClick={applyRange}
          disabled={disabled || !range.trim()}
          className={buttonClasses("secondary", "sm", "h-8 px-2 text-[12px]")}
        >
          <Icon name="ListChecks" className="size-3.5" />
          Apply range
        </button>
        <button
          type="button"
          onClick={() => apply(new Set(), "custom")}
          disabled={disabled}
          className={buttonClasses("ghost", "sm", "h-8 px-2 text-[12px]")}
        >
          Clear
        </button>
      </div>
      {error ? <p className="mt-1 text-[11.5px] text-danger">{error}</p> : null}
    </div>
  );
}
