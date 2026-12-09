import { Link } from "react-router-dom";
import { useDevMode } from "@/lib/devmode";
import { useDevStatus } from "@/lib/useDevStatus";
import { studios } from "@/lib/studios";
import { toolStats, tools } from "@/lib/tools";
import { acquiredProjects } from "@/lib/projects";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { SectionHeading } from "@/components/ui/PageHeader";
import { StatusDot } from "@/components/ui/StatusDot";
import { StudioCard } from "@/components/tools/StudioCard";
import { ToolCard } from "@/components/tools/ToolCard";
import { buttonClasses } from "@/components/ui/Button";

function Stat({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="apos-card-lift relative rounded-[var(--radius-card)] border border-border bg-surface p-4">
      <span
        className="absolute inset-x-4 top-0 h-[2px] rounded-full bg-gradient-to-r from-accent/60 via-accent/20 to-transparent"
        aria-hidden="true"
      />
      <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-faint">
        {label}
      </p>
      <p
        className={
          accent
            ? "mt-1.5 text-[27px] font-semibold leading-none tabular-nums text-accent"
            : "mt-1.5 text-[27px] font-semibold leading-none tabular-nums text-text"
        }
      >
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[12.5px] text-faint">{hint}</p> : null}
    </div>
  );
}

export function OverviewPage() {
  const { devMode } = useDevMode();
  const { status, error } = useDevStatus(8000, devMode);
  const featured = [
    "merge-pdf",
    "split-pdf",
    "compress-pdf",
    "pdf-to-word",
    "ocr-pdf",
    "protect-pdf",
  ]
    .map((id) => tools.find((tool) => tool.id === id))
    .filter((tool): tool is NonNullable<typeof tool> => Boolean(tool));

  const runningProjects =
    status?.projects.filter((project) => project.state === "running").length ?? 0;

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[16px] border border-border bg-surface">
        <div className="apos-grid-bg absolute inset-0 opacity-70" aria-hidden="true" />
        <div
          className="apos-glow-drift absolute -right-24 -top-24 size-72 rounded-full bg-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-32 -left-20 size-64 rounded-full bg-accent/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative px-5 py-8 sm:px-8 sm:py-12 lg:px-10 lg:py-14">
          <div className="max-w-2xl">
            <div className="apos-rise mb-4 flex flex-wrap items-center gap-2">
              <Badge tone="accent">{toolStats.available} tools available</Badge>
              <Badge tone="neutral">Local-first</Badge>
              <Badge tone="neutral">No account required</Badge>
            </div>
            <p className="apos-rise apos-rise-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-accent">
              Advanced Professional Office Suite
            </p>
            <h1 className="apos-rise apos-rise-1 mt-2 text-[clamp(28px,7.5vw,46px)] font-semibold leading-[1.08] tracking-tight">
              <span className="apos-gradient-text">
                Your private document workspace.
              </span>
            </h1>
            <p className="apos-rise apos-rise-2 mt-3 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16.5px]">
              Process, convert, edit and organize documents without an account
              and without uploading them to a third party. APOS is built on
              inspected open-source foundations, with browser-local processing
              wherever the operation allows it.
            </p>
            <div className="apos-rise apos-rise-3 mt-6 flex flex-wrap items-center gap-2.5">
              <Link to="/tools" className={buttonClasses("primary", "md")}>
                <Icon name="Grid2x2" className="size-4" />
                Browse all tools
              </Link>
              <Link to="/studios" className={buttonClasses("secondary", "md")}>
                <Icon name="Boxes" className="size-4" />
                Explore studios
              </Link>
            </div>
          </div>

          <dl className="apos-rise apos-rise-3 relative mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-4">
            <Stat label="Studios" value={studios.length} hint="Product structure" />
            <Stat label="Tools" value={toolStats.total} hint="Directory baseline" />
            <Stat
              label="Implemented"
              value={toolStats.available}
              hint="Real, tested APOS tools"
              accent
            />
            <Stat
              label="Acquired"
              value={acquiredProjects.length}
              hint="Upstream repositories"
            />
          </dl>
        </div>
      </section>

      {/* Honest status notice */}
      <div className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-border bg-surface-2 px-3.5 py-3">
        <Icon name="Info" className="mt-0.5 size-4 shrink-0 text-muted" />
        <p className="text-[13.5px] leading-relaxed text-muted">
          <span className="font-medium text-text">Honest availability:</span>{" "}
          {toolStats.available} tools are Available across fifteen studios,
          including PDF essentials, conversion, editing, forms, organization,
          security, repair, OCR, images, documents, spreadsheets, presentations,
          automation, utility and developer tools. {toolStats.conditional} tool
          remains Conditional because LibreOffice is not installed.{" "}
          {toolStats.planned} tool remains Planned because no approved
          translation provider exists. APOS does not mark a tool Available until
          it performs its real operation and passes tests.
        </p>
      </div>

      {/* Studios */}
      <section className="mt-8">
        <SectionHeading
          title="Studios"
          description="Fifteen focused areas, each with its own tool set."
          action={
            <Link
              to="/studios"
              className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline"
            >
              All studios
              <Icon name="ChevronRight" className="size-3.5" />
            </Link>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {studios.slice(0, 8).map((studio) => (
            <StudioCard key={studio.id} studio={studio} />
          ))}
        </div>
      </section>

      {/* Featured tools */}
      <section className="mt-8">
        <SectionHeading
          title="Core operations"
          description="The everyday tools the directory is built around."
          action={
            <Link
              to="/tools"
              className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline"
            >
              All {toolStats.total} tools
              <Icon name="ChevronRight" className="size-3.5" />
            </Link>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </section>

      {/* Full tool directory: everything one click away, no search required. */}
      <section className="mt-8">
        <SectionHeading
          title="Everything APOS can do"
          description="Every tool is one click away — pick one and start working."
          action={
            <Link
              to="/tools"
              className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline"
            >
              Open tool browser
              <Icon name="ChevronRight" className="size-3.5" />
            </Link>
          }
        />
        <div className="space-y-4">
          {studios.map((studio) => {
            const studioTools = tools.filter((tool) => tool.studioId === studio.id);
            if (studioTools.length === 0) return null;
            return (
              <div
                key={studio.id}
                className="rounded-[12px] border border-border bg-surface p-4"
              >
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
        </div>
      </section>

      {/* Development summary */}
      {devMode ? (
        <section className="mt-8">
          <SectionHeading
            title="Development environment"
            description="Live status of the acquired upstream projects."
            action={
              <Link
                to="/development/dashboard"
                className="inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline"
              >
                Open dashboard
                <Icon name="ChevronRight" className="size-3.5" />
              </Link>
            }
          />
          <Card padded={false} className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Icon name="Activity" className="size-4 text-muted" />
                <span className="text-[14px] font-medium text-text">
                  {error
                    ? "Status API unavailable"
                    : `${runningProjects} of ${acquiredProjects.length} projects running`}
                </span>
              </div>
              <span className="text-[12.5px] text-faint">
                {error ? error : "Source: local APOS API"}
              </span>
            </div>
            <ul className="divide-y divide-border">
              {acquiredProjects.map((project) => {
                const live = status?.projects.find((p) => p.id === project.id);
                return (
                  <li
                    key={project.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
                  >
                    <span className="w-28 shrink-0 text-[14px] font-medium text-text">
                      {project.name}
                    </span>
                    <StatusDot state={live?.state ?? "unknown"} />
                    <span className="ml-auto font-mono text-[12.5px] text-faint">
                      {project.url ?? "not runnable here"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : null}

      {/* Privacy */}
      <section className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            icon: "ShieldCheck",
            title: "Local by default",
            body: "Browser-side processing is preferred. Server engines are opt-in and clearly labelled.",
          },
          {
            icon: "FileText",
            title: "No permanent storage",
            body: "Uploaded documents are never kept as a library. Temporary workspaces are cleaned up.",
          },
          {
            icon: "Scale",
            title: "Licensed foundations",
            body: "Every upstream dependency is audited. AGPL components stay isolated until approved.",
          },
        ].map((item) => (
          <Card key={item.title}>
            <span className="flex size-9 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
              <Icon name={item.icon} className="size-[18px]" />
            </span>
            <h3 className="mt-3 text-[14.5px] font-semibold text-text">
              {item.title}
            </h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
              {item.body}
            </p>
          </Card>
        ))}
      </section>
    </div>
  );
}
