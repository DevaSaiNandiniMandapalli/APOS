import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";

interface ToolShellProps {
  title?: string;
  description?: string;
  icon?: string;
  children: ReactNode;
  aside?: ReactNode;
  status?: "available" | "conditional";
  mode?: "browser" | "local-service" | "hybrid";
  limits?: ReactNode;
  /** Hide the title/description header for tools with their own hero. */
  hideHeader?: boolean;
}

export function ToolShell({
  title,
  description,
  icon = "FileText",
  children,
  aside,
  status = "available",
  mode = "browser",
  limits,
  hideHeader = false,
}: ToolShellProps) {
  const isLocalService = mode === "local-service";
  const isHybrid = mode === "hybrid";
  const processingLabel = isLocalService
    ? "Online APOS service"
    : isHybrid
      ? "Browser + online service"
      : "Browser-local";
  const shortLimits = isLocalService
    ? "50 MB · 300 pages"
    : isHybrid
      ? "Per-format limits"
      : `${formatBytes(PROCESSING_LIMITS.maxFileBytes)} · ${PROCESSING_LIMITS.maxPagesPerFile.toLocaleString()} pages`;
  const longDisclosure = isLocalService
    ? "This file is uploaded over an encrypted connection to the APOS conversion service. It is not sent to any external or third-party converter. The service processes it in an isolated temporary workspace with a bounded timeout and deletes it after download or when the ten-minute token expires."
    : isHybrid
      ? "The PDF is read in this browser tab and converted locally whenever possible. When the APOS online conversion service is reachable, it is used for richer reconstruction and the file is processed in an isolated temporary workspace and deleted right after. No third-party converter is involved."
      : "Your file is processed in this browser tab. APOS does not upload it or send document contents to a service.";

  return (
    <div className="mx-auto max-w-6xl">
      {/* Minimal header: red tool tile, one-line title, quiet meta row. */}
      {!hideHeader ? (
        <>
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-contrast">
              <Icon name={icon} className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[22px] font-bold leading-tight tracking-tight text-text sm:text-[25px]">
                {title}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-faint">
                {status !== "available" ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                      Coming soon
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                ) : null}
                <span>{processingLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{shortLimits}</span>
              </div>
            </div>
          </div>
          <p className="mb-3 max-w-3xl text-[14px] leading-relaxed text-muted">
            {description}
          </p>
        </>
      ) : null}

      {/* Privacy line: quiet by default, full disclosure one click away. */}
      <details className="group mb-4 rounded-[9px] border border-border bg-surface-2/60 px-3 py-2 open:bg-surface-2">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[12.5px] text-muted [&::-webkit-details-marker]:hidden">
          <Icon
            name={isLocalService || isHybrid ? "Server" : "ShieldCheck"}
            className={cn(
              "size-4 shrink-0",
              isLocalService || isHybrid ? "text-warning" : "text-success",
            )}
          />
          <span className="font-medium text-text">
            {isLocalService
              ? "Uploaded to the APOS service"
              : isHybrid
                ? "Mixed processing"
                : "Private by default"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 flex-1 truncate">
            {isLocalService
              ? "Uploaded over an encrypted connection to the APOS conversion service, then deleted after processing."
              : isHybrid
                ? "Converts in your browser; the APOS service is used only when reachable."
                : "Processed in this browser tab, never uploaded."}
          </span>
          <Icon
            name="ChevronDown"
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <p className="mt-2 border-t border-border pt-2 text-[12.5px] leading-relaxed text-muted">
          <span className="font-medium text-text">
            {isLocalService
              ? "Online service disclosure."
              : isHybrid
                ? "Mixed processing disclosure."
                : "Private by default."}
          </span>{" "}
          {longDisclosure} {limits ?? null}
        </p>
      </details>

      <div
        className={cn(
          aside
            ? "grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]"
            : "",
        )}
      >
        <div className="min-w-0 space-y-4">{children}</div>
        {aside ? (
          <div className="min-w-0 lg:sticky lg:top-4 lg:self-start lg:space-y-3">
            {aside}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ToolStep({
  step,
  title,
  description,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
          Step {step}
        </p>
        <h2 className="mt-0.5 text-[16px] font-semibold text-text">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
        <div className="mt-3">{children}</div>
      </div>
    </Card>
  );
}
