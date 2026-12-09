import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

export function OptionField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const childArray = Children.toArray(children);
  const labelledChildren = Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const element = child as ReactElement<{ "aria-label"?: string }>;
    if (
      typeof element.type === "string" &&
      ["input", "select", "textarea"].includes(element.type) &&
      !element.props["aria-label"]
    ) {
      return cloneElement(element, { "aria-label": label });
    }
    return child;
  });
  const grouped = childArray.length > 1;
  return (
    <div {...(grouped ? { role: "group", "aria-label": label } : {})}>
      <p className="text-[12.5px] font-medium text-text">{label}</p>
      {hint ? <p className="mt-0.5 text-[11.5px] text-faint">{hint}</p> : null}
      <div className="mt-1.5">{labelledChildren}</div>
    </div>
  );
}

export function SegmentedOptions<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string; hint?: string; disabled?: boolean }>;
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          disabled={option.disabled}
          aria-pressed={value === option.value}
          className={cn(
            "rounded-[7px] border px-2 py-1.5 text-left transition-colors disabled:opacity-50",
            value === option.value
              ? "border-accent/40 bg-accent-soft text-accent"
              : "border-border bg-surface text-muted hover:border-border-strong hover:text-text",
          )}
        >
          <span className="block text-[12.5px] font-medium">{option.label}</span>
          {option.hint ? (
            <span className="mt-0.5 block text-[11px] opacity-80">
              {option.hint}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function ToggleOption({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 accent-[var(--color-accent)]"
      />
      <span>
        <span className="block text-[12.5px] font-medium text-text">{label}</span>
        {hint ? (
          <span className="mt-0.5 block text-[11.5px] leading-relaxed text-faint">
            {hint}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export function ConversionNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[7px] border border-border bg-surface-2 px-2.5 py-2 text-[11.5px] leading-relaxed text-muted">
      {children}
    </p>
  );
}
