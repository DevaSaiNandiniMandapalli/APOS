import { licenseAudits, licenseSummary } from "@/lib/audit";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";

const classTone = {
  permissive: "success",
  "attribution-required": "info",
  "weak-copyleft": "warning",
  "strong-copyleft": "danger",
  proprietary: "danger",
  unknown: "neutral",
} as const;

export function LicenseAuditPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Development"
        title="License audit"
        description="Upstream project licences and the dependency findings that decide what can be integrated into a distributable APOS build."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Projects audited", value: licenseSummary.projectsAudited },
          { label: "Clean", value: licenseSummary.cleanProjects },
          { label: "Review required", value: licenseSummary.reviewProjects },
          { label: "Packages scanned", value: licenseSummary.totalPackages },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[10px] border border-border bg-surface px-3.5 py-3"
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">
              {item.label}
            </p>
            <p className="mt-1 text-[22px] font-semibold tabular-nums text-text">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mb-4 rounded-[10px] border border-border bg-surface-2 px-3.5 py-3">
        <div className="flex items-start gap-2.5">
          <Icon name="Scale" className="mt-0.5 size-4 shrink-0 text-muted" />
          <p className="text-[12.5px] leading-relaxed text-muted">
            <span className="font-medium text-text">Policy: </span>
            AGPL and commercially restricted components stay isolated for
            research. They are not integrated into the distributable APOS
            product until the licensing implications are explicitly approved.
            Weak copyleft (MPL/LGPL) is acceptable only with the obligations
            documented.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {licenseAudits.map((audit) => (
          <Card key={audit.projectId}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[15px] font-semibold text-text">
                    {audit.projectName}
                  </h2>
                  <Badge
                    tone={
                      audit.projectLicenseStatus === "permissive"
                        ? "success"
                        : audit.projectLicenseStatus === "review-required"
                          ? "warning"
                          : "danger"
                    }
                  >
                    {audit.projectLicense}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[11.5px] text-faint">
                  {audit.ecosystem} · {audit.totalPackages} packages
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {Object.entries(audit.counts).map(([key, value]) => (
                  <Badge
                    key={key}
                    tone={classTone[key as keyof typeof classTone] ?? "neutral"}
                  >
                    {key}: {value}
                  </Badge>
                ))}
              </div>
            </div>

            <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
              {audit.verdict}
            </p>

            {audit.flagged.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {audit.flagged.map((dependency) => (
                  <li
                    key={`${dependency.name}-${dependency.version}`}
                    className="rounded-[8px] border border-border bg-surface-2 px-2.5 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11.5px] font-medium text-text">
                        {dependency.name}@{dependency.version}
                      </span>
                      <Badge
                        tone={
                          classTone[dependency.classification] ?? "neutral"
                        }
                      >
                        {dependency.license}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      {dependency.note}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-success">
                <Icon name="Check" className="size-3.5" />
                No flagged dependencies
              </p>
            )}

            <p className="mt-2.5 font-mono text-[10.5px] text-faint">
              Raw report: {audit.rawReport}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
