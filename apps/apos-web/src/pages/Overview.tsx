import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { studios, studioById, type Studio } from "@/lib/studios";
import { toolStats, tools, type Tool } from "@/lib/tools";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

/** Short filter labels per studio, plus a theme-aware tile color. */
const STUDIO_STYLE: Record<
  Studio["id"],
  { label: string; tone: "accent" | "info" | "success" | "warning" | "danger" }
> = {
  "pdf-essentials": { label: "Organize", tone: "accent" },
  "pdf-conversion": { label: "Convert", tone: "info" },
  "pdf-editor": { label: "Edit", tone: "success" },
  "pdf-organizer": { label: "Layout", tone: "warning" },
  "pdf-security": { label: "Security", tone: "danger" },
  "pdf-repair": { label: "Optimize", tone: "info" },
  "image-studio": { label: "Images", tone: "accent" },
  "ocr-scanning": { label: "OCR", tone: "success" },
  "document-studio": { label: "Documents", tone: "info" },
  "spreadsheet-studio": { label: "Spreadsheets", tone: "success" },
  "presentation-studio": { label: "Presentations", tone: "warning" },
  "ai-studio": { label: "AI", tone: "accent" },
  "automation-studio": { label: "Automate", tone: "info" },
  "utility-studio": { label: "Utilities", tone: "warning" },
  "developer-studio": { label: "Developer", tone: "danger" },
};

const TONE_COLOR: Record<string, { background: string; color: string }> = {
  accent: { background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  info: { background: "var(--info-soft)", color: "var(--info)" },
  success: { background: "var(--color-success-soft)", color: "var(--color-success)" },
  warning: { background: "var(--color-warning-soft)", color: "var(--color-warning)" },
  danger: { background: "var(--color-danger-soft)", color: "var(--color-danger)" },
};

function ToolTile({ tool }: { tool: Tool }) {
  const studio = studioById.get(tool.studioId);
  const style = STUDIO_STYLE[tool.studioId];
  const muted = tool.status !== "available";
  return (
    <Link
      to={`/tools/${tool.id}`}
      title={tool.summary}
      className={cn(
        "group flex flex-col rounded-[10px] border bg-surface p-3.5 transition-all",
        muted
          ? "border-border/70 opacity-70 hover:opacity-100"
          : "border-border hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-sm)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2",
      )}
    >
      <span
        className="flex size-8 items-center justify-center rounded-[8px]"
        style={TONE_COLOR[style?.tone ?? "accent"]}
      >
        <Icon name={studio?.icon ?? "FileText"} className="size-4" />
      </span>
      <span className="mt-2.5 flex items-center gap-1.5">
        <span className="truncate text-[13.5px] font-semibold text-text">
          {tool.name}
        </span>
        {muted ? (
          <span
            className="size-1.5 shrink-0 rounded-full bg-warning"
            title={tool.status === "conditional" ? "Conditional" : "Planned"}
          />
        ) : null}
      </span>
      <span className="mt-1 line-clamp-2 text-[12px] leading-snug text-muted">
        {tool.summary}
      </span>
    </Link>
  );
}

/** iLovePDF-style home: heading, category pills, dense tool grid. */
export function OverviewPage() {
  const [category, setCategory] = useState<string>("all");

  const categories = useMemo(
    () =>
      studios
        .map((studio) => ({
          id: studio.id as string,
          label: STUDIO_STYLE[studio.id]?.label ?? studio.name,
        }))
        .filter((item) => tools.some((tool) => tool.studioId === item.id)),
    [],
  );

  const visible = useMemo(
    () =>
      category === "all"
        ? tools
        : tools.filter((tool) => tool.studioId === category),
    [category],
  );

  return (
    <div className="mx-auto max-w-6xl">
      {/* Hero */}
      <section className="pt-6 pb-5 text-center sm:pt-9">
        <h1 className="text-[clamp(24px,4.6vw,34px)] font-semibold leading-[1.15] tracking-tight text-text">
          Every tool you need to work with documents, in one place
        </h1>
        <p className="mx-auto mt-2.5 max-w-xl text-[14px] leading-relaxed text-muted">
          {toolStats.available} tools, free to use, no account needed. Pick one
          below and work privately — files are processed locally or deleted
          right after.
        </p>
      </section>

      {/* Category pills */}
      <div className="sticky top-[57px] z-10 -mx-2 bg-background/95 px-2 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={cn(
              "h-8 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors",
              category === "all"
                ? "border-accent bg-accent text-accent-contrast"
                : "border-border bg-surface text-muted hover:border-border-strong hover:text-text",
            )}
          >
            All
          </button>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={cn(
                "h-8 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors",
                category === item.id
                  ? "border-accent bg-accent text-accent-contrast"
                  : "border-border bg-surface text-muted hover:border-border-strong hover:text-text",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tool grid */}
      <section className="mt-3 grid grid-cols-2 gap-2.5 pb-10 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visible.map((tool) => (
          <ToolTile key={tool.id} tool={tool} />
        ))}
      </section>
    </div>
  );
}
