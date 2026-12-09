import { lazy, Suspense } from "react";
import { Link, useParams } from "react-router-dom";
import { studioById } from "@/lib/studios";
import { toolById } from "@/lib/tools";
import { projectById } from "@/lib/projects";
import { useDevMode } from "@/lib/devmode";
import { useDevStatus } from "@/lib/useDevStatus";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { StatusDot } from "@/components/ui/StatusDot";
import { buttonClasses } from "@/components/ui/Button";
import { availableToolIds } from "@/features/pdf-tools/ids";
import { conversionToolIds } from "@/features/conversion/ids";
import { pdfEditorToolIds } from "@/features/pdf-editor/ids";
import { pdfSecurityToolIds } from "@/features/pdf-security/ids";
import { pdfRepairToolIds } from "@/features/pdf-repair/ids";
import { pdfOcrToolIds } from "@/features/pdf-ocr/ids";
import { imageStudioToolIds } from "@/features/image-studio/ids";
import { documentStudioToolIds } from "@/features/document-studio/ids";
import { spreadsheetStudioToolIds } from "@/features/spreadsheet-studio/ids";
import { presentationStudioToolIds } from "@/features/presentation-studio/ids";
import { aiStudioToolIds } from "@/features/ai-studio/ids";
import { automationStudioToolIds } from "@/features/automation-studio/ids";
import { utilityStudioToolIds } from "@/features/utility-studio/ids";
import { developerStudioToolIds } from "@/features/developer-studio/ids";
import { NotFoundPage } from "./NotFound";

const ToolWorkspace = lazy(() =>
  import("@/features/pdf-tools/ToolWorkspace").then((module) => ({
    default: module.ToolWorkspace,
  })),
);

const ConversionWorkspace = lazy(() =>
  import("@/features/conversion/ConversionWorkspace").then((module) => ({
    default: module.ConversionWorkspace,
  })),
);

const PdfEditorWorkspace = lazy(() =>
  import("@/features/pdf-editor/PdfEditorWorkspace").then((module) => ({
    default: module.PdfEditorWorkspace,
  })),
);

const PdfSecurityWorkspace = lazy(() =>
  import("@/features/pdf-security/PdfSecurityWorkspace").then((module) => ({
    default: module.PdfSecurityWorkspace,
  })),
);

const PdfRepairWorkspace = lazy(() =>
  import("@/features/pdf-repair/PdfRepairWorkspace").then((module) => ({
    default: module.PdfRepairWorkspace,
  })),
);

const PdfOcrWorkspace = lazy(() =>
  import("@/features/pdf-ocr/PdfOcrWorkspace").then((module) => ({
    default: module.PdfOcrWorkspace,
  })),
);

const ImageStudioWorkspace = lazy(() =>
  import("@/features/image-studio/ImageStudioWorkspace").then((module) => ({
    default: module.ImageStudioWorkspace,
  })),
);

const DocumentStudioWorkspace = lazy(() =>
  import("@/features/document-studio/DocumentStudioWorkspace").then((module) => ({
    default: module.DocumentStudioWorkspace,
  })),
);

const SpreadsheetStudioWorkspace = lazy(() =>
  import("@/features/spreadsheet-studio/SpreadsheetStudioWorkspace").then(
    (module) => ({
      default: module.SpreadsheetStudioWorkspace,
    }),
  ),
);

const PresentationStudioWorkspace = lazy(() =>
  import("@/features/presentation-studio/PresentationStudioWorkspace").then(
    (module) => ({
      default: module.PresentationStudioWorkspace,
    }),
  ),
);

const AiStudioWorkspace = lazy(() =>
  import("@/features/ai-studio/AiStudioWorkspace").then((module) => ({
    default: module.AiStudioWorkspace,
  })),
);
const AutomationStudioWorkspace = lazy(() =>
  import("@/features/automation-studio/AutomationStudioWorkspace").then(
    (module) => ({ default: module.AutomationStudioWorkspace }),
  ),
);
const UtilityStudioWorkspace = lazy(() =>
  import("@/features/utility-studio/UtilityStudioWorkspace").then((module) => ({
    default: module.UtilityStudioWorkspace,
  })),
);
const DeveloperStudioWorkspace = lazy(() =>
  import("@/features/developer-studio/DeveloperStudioWorkspace").then((module) => ({
    default: module.DeveloperStudioWorkspace,
  })),
);

const statusTone = {
  planned: "neutral",
  "in-development": "warning",
  conditional: "warning",
  available: "success",
} as const;

export function ToolDetailPage() {
  const { toolId } = useParams<{ toolId: string }>();
  const tool = toolId ? toolById.get(toolId) : undefined;
  const { devMode } = useDevMode();
  const { status } = useDevStatus(8000, devMode);

  if (!tool) {
    return <NotFoundPage />;
  }

  if (tool.status === "available" && availableToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the local PDF engine…
          </div>
        }
      >
        <ToolWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (
    (tool.status === "available" || tool.status === "conditional") &&
    conversionToolIds.has(tool.id)
  ) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the conversion workspace…
          </div>
        }
      >
        <ConversionWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && pdfEditorToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the PDF editor…
          </div>
        }
      >
        <PdfEditorWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && pdfSecurityToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the local security workspace.
          </div>
        }
      >
        <PdfSecurityWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && pdfRepairToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the repair and optimization workspace.
          </div>
        }
      >
        <PdfRepairWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && pdfOcrToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the local OCR workspace.
          </div>
        }
      >
        <PdfOcrWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && imageStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the image studio.
          </div>
        }
      >
        <ImageStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && documentStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the document studio.
          </div>
        }
      >
        <DocumentStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && spreadsheetStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the spreadsheet studio.
          </div>
        }
      >
        <SpreadsheetStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && presentationStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the presentation studio.
          </div>
        }
      >
        <PresentationStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && aiStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the local AI workspace.
          </div>
        }
      >
        <AiStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && automationStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the automation engine.
          </div>
        }
      >
        <AutomationStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && utilityStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the utility workspace.
          </div>
        }
      >
        <UtilityStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  if (tool.status === "available" && developerStudioToolIds.has(tool.id)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
            <Icon name="LoaderCircle" className="size-4 animate-spin" />
            Loading the developer tools.
          </div>
        }
      >
        <DeveloperStudioWorkspace toolId={tool.id} />
      </Suspense>
    );
  }

  const studio = studioById.get(tool.studioId);

  return (
    <div className="mx-auto max-w-4xl">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-[12px] text-faint">
        <Link to="/tools" className="hover:text-text">
          Tools
        </Link>
        <Icon name="ChevronRight" className="size-3" />
        {studio ? (
          <>
            <Link to={`/studios/${studio.id}`} className="hover:text-text">
              {studio.name}
            </Link>
            <Icon name="ChevronRight" className="size-3" />
          </>
        ) : null}
        <span className="text-muted">{tool.name}</span>
      </nav>

      <div className="flex flex-wrap items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[11px] border border-accent/25 bg-accent-soft text-accent">
          <Icon name={studio?.icon ?? "FileText"} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-semibold leading-tight text-text sm:text-[30px]">
              {tool.name}
            </h1>
            <Badge tone={statusTone[tool.status]}>
              {tool.status === "planned"
                ? "Planned"
                : tool.status === "in-development"
                  ? "In development"
                  : tool.status === "conditional"
                    ? "Conditional"
                    : "Available"}
            </Badge>
          </div>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
            {tool.summary}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-[10px] border border-warning/30 bg-warning-soft px-3.5 py-3">
        <div className="flex items-start gap-2.5">
          <Icon name="AlertTriangle" className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-[13px] font-medium text-text">
              Not implemented in APOS yet
            </p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              This page is a specification, not a working tool. APOS will not
              ship a button until the operation is real and tested. Use the
              upstream implementations below to run the operation today.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card>
          <h2 className="text-[13px] font-semibold text-text">Formats</h2>
          <dl className="mt-2.5 space-y-2 text-[12.5px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <dt className="w-14 shrink-0 text-faint">Input</dt>
              <dd className="flex flex-wrap gap-1">
                {tool.inputFormats.map((format) => (
                  <Badge key={format} tone="neutral">
                    {format}
                  </Badge>
                ))}
              </dd>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <dt className="w-14 shrink-0 text-faint">Output</dt>
              <dd className="flex flex-wrap gap-1">
                {tool.outputFormats.map((format) => (
                  <Badge key={format} tone="neutral">
                    {format}
                  </Badge>
                ))}
              </dd>
            </div>
          </dl>
        </Card>
        <Card>
          <h2 className="text-[13px] font-semibold text-text">Studio</h2>
          {studio ? (
            <Link
              to={`/studios/${studio.id}`}
              className="mt-2.5 flex items-center gap-2.5 rounded-[8px] border border-border bg-surface-2 px-2.5 py-2 transition-colors hover:border-border-strong"
            >
              <Icon name={studio.icon} className="size-4 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-text">
                  {studio.name}
                </span>
                <span className="block truncate text-[11px] text-faint">
                  Studio {String(studio.number).padStart(2, "0")}
                </span>
              </span>
              <Icon name="ChevronRight" className="size-4 text-faint" />
            </Link>
          ) : null}
          <div className="mt-2.5 flex flex-wrap gap-1">
            {tool.tags.map((tag) => (
              <Badge key={tag} tone="neutral">
                #{tag}
              </Badge>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-3">
        <h2 className="text-[13px] font-semibold text-text">What it will do</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          {tool.description}
        </p>
      </Card>

      <section className="mt-6">
        <h2 className="text-[15px] font-semibold text-text">
          Upstream implementations
        </h2>
        <p className="mt-1 text-[12.5px] text-muted">
          These acquired projects already perform this operation. Each is an
          independent MIT-licensed repository, not part of APOS.
        </p>

        {tool.upstream.length === 0 ? (
          <div className="mt-3 rounded-[10px] border border-dashed border-border-strong bg-surface-2 px-4 py-6 text-center">
            <p className="text-[13px] font-medium text-text">
              No acquired implementation yet
            </p>
            <p className="mt-1 text-[12px] text-muted">
              This tool needs original APOS work in a later phase.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {tool.upstream.map((ref) => {
              const project = projectById.get(ref.project as never);
              const live = status?.projects.find((p) => p.id === ref.project);
              return (
                <li
                  key={`${ref.project}-${ref.tool}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-border bg-surface px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-text">
                      {project?.name ?? ref.project}
                    </p>
                    <p className="mt-0.5 font-mono text-[11.5px] text-faint">
                      {ref.tool} · {ref.mode}
                    </p>
                  </div>
                  {devMode ? (
                    <StatusDot state={live?.state ?? "unknown"} />
                  ) : null}
                  {project?.url ? (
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
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
