import { useCallback, useEffect, useState } from "react";
import { fetchLogTail, type LogTail } from "@/lib/api";
import { useDevStatus } from "@/lib/useDevStatus";
import { acquiredProjects } from "@/lib/projects";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusDot } from "@/components/ui/StatusDot";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

const commands = [
  { cmd: "npm run dev", note: "APOS workspace + API" },
  { cmd: "npm run dev:all", note: "Everything" },
  { cmd: "npm run status", note: "Process table" },
  { cmd: "npm run stop:all", note: "Clean shutdown" },
  { cmd: "npm run dev:s-pdf", note: "S-PDF only" },
  { cmd: "npm run dev:pdf-master", note: "PDF Master only" },
];

export function DevDashboardPage() {
  const { status, error, loading, refresh, lastUpdated } = useDevStatus(4000);
  const [selected, setSelected] = useState<string | null>(null);
  const [log, setLog] = useState<LogTail | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  const [logLoading, setLogLoading] = useState(false);

  const loadLog = useCallback(async (processId: string) => {
    setLogLoading(true);
    setLogError(null);
    try {
      const next = await fetchLogTail(processId, 250);
      setLog(next);
    } catch {
      setLog(null);
      setLogError("Could not read the log file for this process.");
    } finally {
      setLogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selected) void loadLog(selected);
  }, [selected, loadLog]);

  const processes = status?.processes ?? [];
  const running = processes.filter((p) => p.state === "running").length;
  const errored = processes.filter((p) => p.state === "error").length;

  return (
    <div>
      <PageHeader
        eyebrow="Development"
        title="Development dashboard"
        description="Live process state for the APOS workspace and the acquired projects. Status comes from the local APOS API, which reads the launcher's process registry - nothing here is simulated."
        actions={
          <>
            <button
              type="button"
              onClick={refresh}
              className={buttonClasses("secondary", "sm")}
            >
              <Icon name="RefreshCw" className="size-3.5" />
              Refresh
            </button>
            <a
              href="http://127.0.0.1:5173"
              target="_blank"
              rel="noreferrer noopener"
              className={buttonClasses("primary", "sm")}
            >
              Open workspace
              <Icon name="ExternalLink" className="size-3.5" />
            </a>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Processes", value: processes.length, tone: "text-text" },
          { label: "Running", value: running, tone: "text-success" },
          { label: "Errors", value: errored, tone: "text-danger" },
          {
            label: "Projects",
            value: acquiredProjects.length,
            tone: "text-text",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[10px] border border-border bg-surface px-3.5 py-3"
          >
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-faint">
              {item.label}
            </p>
            <p className={cn("mt-1 text-[23px] font-semibold tabular-nums", item.tone)}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {error ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-warning/30 bg-warning-soft px-3.5 py-3">
          <Icon name="AlertTriangle" className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-[14px] font-medium text-text">APOS API offline</p>
            <p className="mt-0.5 text-[13.5px] text-muted">{error}</p>
          </div>
        </div>
      ) : null}

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Icon name="Activity" className="size-4 text-muted" />
            <h2 className="text-[14.5px] font-semibold text-text">Processes</h2>
            {status?.launcherRunning ? (
              <Badge tone="success">Launcher active</Badge>
            ) : (
              <Badge tone="neutral">No launcher registry</Badge>
            )}
          </div>
          <span className="text-[12.5px] text-faint">
            {loading
              ? "Loading…"
              : lastUpdated
                ? `Updated ${new Date(lastUpdated).toLocaleTimeString()}`
                : "—"}
          </span>
        </div>

        {processes.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[14px] font-medium text-text">
              No processes registered
            </p>
            <p className="mt-1 text-[13px] text-muted">
              Start the environment with{" "}
              <code className="font-mono">npm run dev:all</code>.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border text-[11.5px] uppercase tracking-[0.08em] text-faint">
                  <th className="px-4 py-2 font-semibold">Project</th>
                  <th className="px-4 py-2 font-semibold">Process</th>
                  <th className="px-4 py-2 font-semibold">State</th>
                  <th className="px-4 py-2 font-semibold">Health</th>
                  <th className="px-4 py-2 font-semibold">Port</th>
                  <th className="px-4 py-2 font-semibold">PID</th>
                  <th className="px-4 py-2 text-right font-semibold">Log</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {processes.map((process) => (
                  <tr key={process.id} className="text-[13.5px]">
                    <td className="px-4 py-2.5 font-medium text-text">
                      {process.projectId}
                    </td>
                    <td className="px-4 py-2.5 text-muted">{process.label}</td>
                    <td className="px-4 py-2.5">
                      <StatusDot state={process.state} />
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        tone={
                          process.health === "ok"
                            ? "success"
                            : process.health === "unreachable"
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {process.health}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[12.5px] text-muted">
                      {process.port ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[12.5px] text-muted">
                      {process.pid ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(process.id)}
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline"
                      >
                        <Icon name="Terminal" className="size-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected ? (
        <Card padded={false} className="mt-3 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Icon name="Terminal" className="size-4 text-muted" />
              <span className="font-mono text-[13px] text-text">{selected}</span>
              {logLoading ? (
                <span className="text-[12px] text-faint">loading…</span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadLog(selected)}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setLog(null);
                }}
                className="text-[12.5px] font-medium text-muted hover:text-text"
              >
                Close
              </button>
            </div>
          </div>
          <pre className="max-h-80 overflow-auto bg-bg-subtle px-4 py-3 font-mono text-[12.5px] leading-relaxed text-muted">
            {logError
              ? logError
              : log && log.lines.length > 0
                ? log.lines.join("\n")
                : "No log output yet."}
          </pre>
        </Card>
      ) : null}

      <Card className="mt-3">
        <h2 className="text-[14.5px] font-semibold text-text">Commands</h2>
        <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {commands.map((item) => (
            <div
              key={item.cmd}
              className="flex items-center justify-between gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-1.5"
            >
              <code className="font-mono text-[12.5px] text-text">{item.cmd}</code>
              <span className="text-[11.5px] text-faint">{item.note}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
