import { projectBuilds, buildSummary, type StepStatus } from "@/lib/buildStatus";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";

const tone: Record<StepStatus, "success" | "danger" | "neutral" | "warning" | "info"> = {
  ok: "success",
  failed: "danger",
  skipped: "neutral",
  blocked: "danger",
  partial: "warning",
};

const label: Record<StepStatus, string> = {
  ok: "OK",
  failed: "Failed",
  skipped: "Skipped",
  blocked: "Blocked",
  partial: "Partial",
};

function Step({ step }: { step: { label: string; status: StepStatus; detail: string } }) {
  return (
    <div className="rounded-[8px] border border-border bg-surface-2 px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-text">{step.label}</span>
        <Badge tone={tone[step.status]}>{label[step.status]}</Badge>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{step.detail}</p>
    </div>
  );
}

export function BuildStatusPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Development"
        title="Build status"
        description="Recorded results of installing, building, running and verifying each acquired project on this machine."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Installed", value: buildSummary.installed },
          { label: "Built", value: buildSummary.built },
          { label: "Running", value: buildSummary.running },
          { label: "Verified", value: buildSummary.verified },
          { label: "Blocked", value: buildSummary.blocked },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[10px] border border-border bg-surface px-3.5 py-3"
          >
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-faint">
              {item.label}
            </p>
            <p className="mt-1 text-[23px] font-semibold tabular-nums text-text">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {projectBuilds.map((project) => (
          <Card key={project.projectId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-text">
                {project.projectName}
              </h2>
              <div className="flex flex-wrap gap-1">
                <Badge tone={tone[project.install.status]}>
                  install: {label[project.install.status]}
                </Badge>
                <Badge tone={tone[project.build.status]}>
                  build: {label[project.build.status]}
                </Badge>
                <Badge tone={tone[project.run.status]}>
                  run: {label[project.run.status]}
                </Badge>
                <Badge tone={tone[project.verify.status]}>
                  verify: {label[project.verify.status]}
                </Badge>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Step step={project.install} />
              <Step step={project.build} />
              <Step step={project.run} />
              <Step step={project.verify} />
            </div>

            {project.notes.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {project.notes.map((note) => (
                  <li
                    key={note}
                    className="flex items-start gap-1.5 text-[12.5px] leading-relaxed text-muted"
                  >
                    <Icon name="Info" className="mt-0.5 size-3.5 shrink-0 text-faint" />
                    {note}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}
