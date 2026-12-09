import { Link, useParams } from "react-router-dom";
import { studioById, studios } from "@/lib/studios";
import { toolsForStudio } from "@/lib/tools";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { ToolCard } from "@/components/tools/ToolCard";
import { NotFoundPage } from "./NotFound";

export function StudioDetailPage() {
  const { studioId } = useParams<{ studioId: string }>();
  const studio = studioId ? studioById.get(studioId as never) : undefined;

  if (!studio) {
    return <NotFoundPage />;
  }

  const studioTools = toolsForStudio(studio.id);
  const index = studios.findIndex((item) => item.id === studio.id);
  const next = studios[(index + 1) % studios.length];

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-[13px] text-faint">
        <Link to="/studios" className="hover:text-text">
          Studios
        </Link>
        <Icon name="ChevronRight" className="size-3" />
        <span className="text-muted">{studio.name}</span>
      </nav>

      <div className="rounded-[14px] border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[11px] border border-accent/25 bg-accent-soft text-accent">
            <Icon name={studio.icon} className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] font-medium text-faint">
                STUDIO {String(studio.number).padStart(2, "0")}
              </span>
              <Badge tone="neutral">
                {studioTools.length} {studioTools.length === 1 ? "tool" : "tools"}
              </Badge>
            </div>
            <h1 className="mt-1 text-[27px] font-semibold leading-tight text-text sm:text-[31px]">
              {studio.name}
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-muted">
              {studio.description}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <PageHeader title="Tools in this studio" className="mb-4" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {studioTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between border-t border-border pt-4">
        <Link
          to="/studios"
          className="text-[13.5px] font-medium text-muted hover:text-text"
        >
          ← All studios
        </Link>
        <Link
          to={`/studios/${next.id}`}
          className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline"
        >
          Next: {next.name}
          <Icon name="ChevronRight" className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
