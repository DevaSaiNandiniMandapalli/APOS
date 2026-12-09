import { cn } from "@/lib/cn";
import type { ProcessState } from "@/lib/api";

const stateStyles: Record<ProcessState, { dot: string; label: string }> = {
  running: { dot: "bg-success", label: "Running" },
  starting: { dot: "bg-warning animate-pulse", label: "Starting" },
  stopped: { dot: "bg-faint", label: "Stopped" },
  error: { dot: "bg-danger", label: "Error" },
  blocked: { dot: "bg-warning", label: "Blocked" },
  unknown: { dot: "bg-border-strong", label: "Unknown" },
};

export function StatusDot({
  state,
  label,
  className,
}: {
  state: ProcessState;
  label?: string;
  className?: string;
}) {
  const style = stateStyles[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[12px] font-medium text-muted",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-full", style.dot)}
      />
      <span>{label ?? style.label}</span>
    </span>
  );
}

export function stateLabel(state: ProcessState): string {
  return stateStyles[state].label;
}
