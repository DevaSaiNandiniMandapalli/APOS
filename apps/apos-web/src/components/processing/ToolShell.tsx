import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";

interface ToolShellProps {
  title: string;
  description: string;
  icon: string;
  children: ReactNode;
  aside?: ReactNode;
  status?: "available" | "conditional";
  mode?: "browser" | "local-service" | "hybrid";
  limits?: ReactNode;
}

export function ToolShell({
  title,
  description,
  icon,
  children,
  aside,
  status = "available",
  mode = "browser",
  limits,
}: ToolShellProps) {
  const isLocalService = mode === "local-service";
  const isHybrid = mode === "hybrid";
  const defaultLimits = isLocalService ? (
    <>
      Up to 50 MB and 300 pages per document. The local service processes one
      bounded job at a time.
    </>
  ) : isHybrid ? (
    <>
      Per-file limits depend on the format. Browser files stay in the tab;
      DOCX/XLSX/PPTX files use the local service on this computer.
    </>
  ) : (
    <>
      Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} per file and{" "}
      {PROCESSING_LIMITS.maxPagesPerFile.toLocaleString()} pages per PDF.
    </>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-accent/25 bg-accent-soft text-accent">
            <Icon name={icon} className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[25px] font-semibold leading-tight text-text sm:text-[29px]">
                {title}
              </h1>
              <Badge tone={status === "available" ? "success" : "warning"}>
                {status === "available" ? "Available" : "Conditional"}
              </Badge>
              <Badge tone={isLocalService ? "warning" : isHybrid ? "info" : "accent"}>
                {isLocalService
                  ? "Local APOS service"
                  : isHybrid
                    ? "Browser + local service"
                    : "Browser-local"}
              </Badge>
            </div>
            <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-muted sm:text-[15px]">
              {description}
            </p>
          </div>
        </div>
      </div>

      <div
        className={cn(
          "mb-4 flex items-start gap-2 rounded-[9px] border px-3 py-2.5",
          isLocalService || isHybrid
            ? "border-warning/30 bg-warning-soft"
            : "border-border bg-surface-2",
        )}
      >
        <Icon
          name={isLocalService || isHybrid ? "Server" : "ShieldCheck"}
          className={cn(
            "mt-0.5 size-4 shrink-0",
            isLocalService || isHybrid ? "text-warning" : "text-success",
          )}
        />
        <p className="text-[13px] leading-relaxed text-muted">
          <span className="font-medium text-text">
            {isLocalService
              ? "Local service disclosure."
              : isHybrid
                ? "Mixed processing disclosure."
                : "Private by default."}
          </span>{" "}
          {isLocalService
            ? "This file is sent to the APOS conversion service running on this computer (127.0.0.1). It is not uploaded to the internet or an external conversion API. The output link is single-use and expires."
            : isHybrid
              ? "Images and text are processed in this browser tab. DOCX, XLSX and PPTX files are sent only to the local APOS service on this computer (127.0.0.1); they are not uploaded to the internet. Each queue row states its processing mode."
              : "Your file is processed in this browser tab. APOS does not upload it or send document contents to a service."}{" "}
          {limits ?? defaultLimits}
        </p>
      </div>

      <div className={cn(aside ? "grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]" : "")}>
        <div className="min-w-0 space-y-4">{children}</div>
        {aside ? <div className="min-w-0 space-y-3">{aside}</div> : null}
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
      <div className="flex items-start gap-3">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[12px] font-semibold text-muted">
          {step}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-text">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
              {description}
            </p>
          ) : null}
          <div className="mt-3">{children}</div>
        </div>
      </div>
    </Card>
  );
}
