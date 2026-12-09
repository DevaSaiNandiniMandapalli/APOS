import { acquiredProjects } from "@/lib/projects";
import { projectBuilds } from "@/lib/buildStatus";
import { licenseAudits } from "@/lib/audit";
import { useDevStatus } from "@/lib/useDevStatus";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusDot } from "@/components/ui/StatusDot";
import { buttonClasses } from "@/components/ui/Button";

const licenseTone = {
  permissive: "success",
  "review-required": "warning",
  restricted: "danger",
} as const;

const stepTone: Record<string, BadgeTone> = {
  ok: "success",
  partial: "warning",
  failed: "danger",
  blocked: "danger",
  skipped: "neutral",
};

export function AcquiredProjectsPage() {
  const { status, error, loading, refresh, lastUpdated } = useDevStatus(5000);

  return (
    <div>
      <PageHeader
        eyebrow="Development"
        title="Acquired projects"
        description="Five independent MIT-licensed repositories cloned under acquisitions/. They keep their own Git history, licence and attribution, and are never merged into APOS."
        actions={
          <button
            type="button"
            onClick={refresh}
            className={buttonClasses("secondary", "sm")}
          >
            <Icon name="RefreshCw" className="size-3.5" />
            Refresh
          </button>
        }
      />

      {error ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-warning/30 bg-warning-soft px-3.5 py-3">
          <Icon name="AlertTriangle" className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-[13px] font-medium text-text">
              Live status unavailable
            </p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {error} Start it with <code className="font-mono">npm run dev:api</code>{" "}
              or <code className="font-mono">npm run dev:all</code>.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {acquiredProjects.map((project) => {
          const live = status?.projects.find((item) => item.id === project.id);
          const state = live?.state ?? (loading ? "starting" : "unknown");
          const build = projectBuilds.find((item) => item.projectId === project.id);
          const audit = licenseAudits.find((item) => item.projectId === project.id);
          return (
            <Card key={project.id} className="flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-semibold text-text">
                      {project.name}
                    </h2>
                    <Badge tone={licenseTone[project.licenseStatus]}>
                      {project.license}
                    </Badge>
                    <StatusDot state={state} />
                  </div>
                  <a
                    href={project.repoUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted hover:text-accent"
                  >
                    {project.repoUrl.replace("https://github.com/", "github.com/")}
                    <Icon name="ExternalLink" className="size-3" />
                  </a>
                </div>
                {project.url ? (
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={buttonClasses("secondary", "sm")}
                  >
                    Open
                    <Icon name="ExternalLink" className="size-3.5" />
                  </a>
                ) : (
                  <Badge tone="warning">Not runnable here</Badge>
                )}
              </div>

              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                {project.purpose}
              </p>

              <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-[12px] sm:grid-cols-2">
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Source</dt>
                  <dd className="min-w-0 truncate font-mono text-[11.5px] text-text">
                    {project.directory}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Local URL</dt>
                  <dd className="min-w-0 truncate font-mono text-[11.5px] text-text">
                    {project.url ?? "—"}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Run mode</dt>
                  <dd className="text-text">{project.runMode}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Tools</dt>
                  <dd className="text-text">{project.toolCount} observed</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Build</dt>
                  <dd className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {build ? (
                      <>
                        <Badge tone={stepTone[build.build.status] ?? "neutral"}>
                          {build.build.status}
                        </Badge>
                        <span className="truncate text-[11.5px] text-muted">
                          {build.build.label}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted">not recorded</span>
                    )}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Verify</dt>
                  <dd className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {build ? (
                      <>
                        <Badge tone={stepTone[build.verify.status] ?? "neutral"}>
                          {build.verify.status}
                        </Badge>
                        <span className="truncate text-[11.5px] text-muted">
                          {build.verify.label}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted">not recorded</span>
                    )}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-faint">Dependencies</dt>
                  <dd className="min-w-0 truncate text-text">
                    {audit
                      ? `${audit.totalPackages} package(s), ${audit.flagged.length} flagged`
                      : "not audited"}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex flex-wrap gap-1">
                {project.stack.map((item) => (
                  <Badge key={item} tone="neutral">
                    {item}
                  </Badge>
                ))}
              </div>

              <div className="mt-3 rounded-[8px] border border-border bg-surface-2 px-3 py-2">
                <p className="text-[11.5px] leading-relaxed text-muted">
                  <span className="font-medium text-text">Local note: </span>
                  {project.localNote}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11.5px] text-faint">
                <span className="inline-flex items-center gap-1">
                  <Icon name="Check" className="size-3.5 text-success" />
                  Cloned with history
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Icon name="Check" className="size-3.5 text-success" />
                  LICENSE preserved
                </span>
                {lastUpdated ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      checked{" "}
                      {new Date(lastUpdated).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                  </>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
