import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { studios } from "@/lib/studios";
import { searchTools, toolStats } from "@/lib/tools";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ToolCard } from "@/components/tools/ToolCard";

export function ToolsPage() {
  const [query, setQuery] = useState("");
  const [studioFilter, setStudioFilter] = useState<string>("all");

  const results = useMemo(() => {
    const base = searchTools(query);
    if (studioFilter === "all") return base;
    return base.filter((tool) => tool.studioId === studioFilter);
  }, [query, studioFilter]);

  return (
    <div>
      <PageHeader
        eyebrow="Tool directory"
        title="All tools"
        description={`${toolStats.total} tools across ${studios.length} studios. Every entry states its real status: planned, in development, conditional or available.`}
      />

      <div className="sticky top-14 z-10 -mx-4 mb-4 border-b border-border bg-bg/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-2.5">
          <div className="relative">
            <Icon
              name="Search"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, format or tag..."
              aria-label="Search tools"
              className="h-10 w-full rounded-[9px] border border-border bg-surface pl-9 pr-3 text-[14.5px] text-text outline-none transition-colors placeholder:text-faint focus:border-accent/50"
            />
          </div>

          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            <button
              type="button"
              onClick={() => setStudioFilter("all")}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
                studioFilter === "all"
                  ? "border-accent/30 bg-accent-soft text-accent"
                  : "border-border bg-surface text-muted hover:text-text",
              )}
            >
              All studios
            </button>
            {studios.map((studio) => (
              <button
                key={studio.id}
                type="button"
                onClick={() => setStudioFilter(studio.id)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
                  studioFilter === studio.id
                    ? "border-accent/30 bg-accent-soft text-accent"
                    : "border-border bg-surface text-muted hover:text-text",
                )}
              >
                {studio.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13.5px] text-muted">
          {results.length} {results.length === 1 ? "tool" : "tools"}
          {query ? ` matching “${query}”` : ""}
        </p>
        {studioFilter !== "all" || query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStudioFilter("all");
            }}
            className="text-[13px] font-medium text-accent hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon={<Icon name="Search" className="size-5" />}
          title="No tools match those filters"
          description="Try a different search term or select another studio."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {results.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
}
