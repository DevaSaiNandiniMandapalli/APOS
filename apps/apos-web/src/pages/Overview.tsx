import { Link } from "react-router-dom";
import { studios } from "@/lib/studios";
import { toolStats, tools } from "@/lib/tools";
import { Icon } from "@/components/ui/Icon";

/**
 * Minimal home page: one hero line, one trust line, and the full tool
 * directory grouped by studio. Every tool is one click away - no search
 * needed, nothing else competing for attention.
 */
export function OverviewPage() {
  return (
    <div className="mx-auto max-w-5xl">
      {/* Hero */}
      <section className="pt-6 pb-8 text-center sm:pt-10">
        <h1 className="text-[clamp(30px,6vw,44px)] font-semibold leading-[1.1] tracking-tight text-text">
          Every document tool.
          <br />
          <span className="apos-gradient-text">One click away.</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted">
          {toolStats.available} tools for PDFs, conversion, images and office
          documents. Pick one below — no account, no searching.
        </p>
        <p className="mt-3 text-[12.5px] text-faint">
          Private · No account · Temporary files are deleted automatically
        </p>
      </section>

      {/* Full tool directory */}
      <section className="space-y-4 pb-10">
        {studios.map((studio) => {
          const studioTools = tools.filter((tool) => tool.studioId === studio.id);
          if (studioTools.length === 0) return null;
          return (
            <div key={studio.id} className="rounded-[12px] border border-border bg-surface p-4">
              <Link
                to={`/studios/${studio.id}`}
                className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-text hover:text-accent"
              >
                {studio.name}
                <Icon name="ChevronRight" className="size-3.5 text-faint" />
              </Link>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {studioTools.map((tool) => (
                  <Link
                    key={tool.id}
                    to={`/tools/${tool.id}`}
                    title={tool.summary}
                    className={
                      "inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1.5 text-[13px] transition-colors " +
                      (tool.status === "available"
                        ? "border-border bg-surface-2 text-text hover:border-accent/50 hover:bg-accent-soft/40"
                        : "border-border/70 bg-surface-2/50 text-faint hover:text-muted")
                    }
                  >
                    {tool.status !== "available" ? (
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-warning"
                        aria-hidden="true"
                        title={tool.status === "conditional" ? "Conditional" : "Planned"}
                      />
                    ) : null}
                    {tool.name}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
