import { inventories, inventoryTotals } from "@/lib/inventory";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";

const statusTone = {
  verified: "success",
  "runs-unverified": "info",
  blocked: "danger",
  "needs-binary": "warning",
} as const;

const statusLabel = {
  verified: "Verified",
  "runs-unverified": "Runs",
  blocked: "Blocked",
  "needs-binary": "Needs binary",
} as const;

export function RepositoryInventoryPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Development"
        title="Repository inventory"
        description="What each acquired repository contains, how it is built, where it stores files and which tools it actually implements."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Repositories", value: inventories.length },
          { label: "Tools mapped", value: inventoryTotals.tools },
          { label: "Verified", value: inventoryTotals.verified },
          { label: "Blocked", value: inventoryTotals.blocked },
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
        {inventories.map((inventory) => (
          <Card key={inventory.projectId} padded={false} className="overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold text-text">
                  {inventory.projectName}
                </h2>
                <div className="flex flex-wrap gap-1">
                  {inventory.languages.map((language) => (
                    <Badge key={language} tone="neutral">
                      {language}
                    </Badge>
                  ))}
                </div>
              </div>
              <dl className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 text-faint">Package manager</dt>
                  <dd className="text-text">{inventory.packageManager}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 text-faint">Storage</dt>
                  <dd className="text-text">{inventory.storage}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 text-faint">Telemetry</dt>
                  <dd className="text-text">{inventory.telemetry}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 text-faint">Binaries</dt>
                  <dd className="text-text">
                    {inventory.externalBinaries.length
                      ? inventory.externalBinaries.join(", ")
                      : "None"}
                  </dd>
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <dt className="w-24 shrink-0 text-faint">Env vars</dt>
                  <dd className="text-text">
                    {inventory.envVars.length
                      ? inventory.envVars.join(", ")
                      : "None required"}
                  </dd>
                </div>
              </dl>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {inventory.entryPoints.map((entry) => (
                  <span
                    key={entry.path}
                    className="inline-flex items-center gap-1 rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11.5px] text-muted"
                  >
                    <Icon name="Code2" className="size-3" />
                    {entry.path}
                  </span>
                ))}
              </div>
            </div>

            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[13.5px] font-medium text-muted hover:text-text">
                <span>
                  {inventory.tools.length} tools mapped
                </span>
                <Icon
                  name="ChevronDown"
                  className="size-4 transition-transform group-open:rotate-180"
                />
              </summary>
              <div className="overflow-x-auto border-t border-border">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="text-[11.5px] uppercase tracking-[0.08em] text-faint">
                      <th className="px-4 py-2 font-semibold">Tool</th>
                      <th className="px-4 py-2 font-semibold">Source</th>
                      <th className="px-4 py-2 font-semibold">Engine</th>
                      <th className="px-4 py-2 font-semibold">In → Out</th>
                      <th className="px-4 py-2 font-semibold">Mode</th>
                      <th className="px-4 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {inventory.tools.map((tool) => (
                      <tr key={`${tool.name}-${tool.source}`} className="text-[13px]">
                        <td className="px-4 py-2 font-medium text-text">
                          {tool.name}
                        </td>
                        <td className="px-4 py-2 font-mono text-[12px] text-muted">
                          {tool.source}
                        </td>
                        <td className="px-4 py-2 text-muted">{tool.engine}</td>
                        <td className="px-4 py-2 text-muted">
                          {tool.input} → {tool.output}
                        </td>
                        <td className="px-4 py-2 text-muted">{tool.mode}</td>
                        <td className="px-4 py-2">
                          <Badge tone={statusTone[tool.status]}>
                            {statusLabel[tool.status]}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
