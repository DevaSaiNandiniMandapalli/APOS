import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { useTheme, type ThemeMode } from "@/lib/theme";

const options: { mode: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { mode: "light", label: "Light", Icon: Sun },
  { mode: "dark", label: "Dark", Icon: Moon },
  { mode: "system", label: "System", Icon: Monitor },
];

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { mode, setMode } = useTheme();

  if (compact) {
    const index = options.findIndex((option) => option.mode === mode);
    const next = options[(index + 1) % options.length];
    const Current = options[index]?.Icon ?? Monitor;
    return (
      <button
        type="button"
        onClick={() => setMode(next.mode)}
        aria-label={`Theme: ${mode}. Switch to ${next.label}.`}
        title={`Theme: ${mode}`}
        className="inline-flex size-9 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <Current className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex items-center gap-0.5 rounded-[9px] border border-border bg-surface-2 p-0.5"
    >
      {options.map(({ mode: value, label, Icon: OptionIcon }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setMode(value)}
            title={label}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium transition-colors",
              active
                ? "bg-surface text-text shadow-[var(--shadow-sm)]"
                : "text-muted hover:text-text",
            )}
          >
            <OptionIcon className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
