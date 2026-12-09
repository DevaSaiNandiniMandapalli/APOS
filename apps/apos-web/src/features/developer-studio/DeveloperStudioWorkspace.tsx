import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const PdfToJsonTool = lazy(() =>
  import("./PdfToJsonTool").then((module) => ({
    default: module.PdfToJsonTool,
  })),
);
const PdfInspectorTool = lazy(() =>
  import("./PdfInspectorTool").then((module) => ({
    default: module.PdfInspectorTool,
  })),
);
const ApiPlaygroundTool = lazy(() =>
  import("./ApiPlaygroundTool").then((module) => ({
    default: module.ApiPlaygroundTool,
  })),
);
const FileDnaTool = lazy(() =>
  import("./FileDnaTool").then((module) => ({
    default: module.FileDnaTool,
  })),
);

function workspace(toolId: string): ReactNode {
  if (toolId === "pdf-to-json") return <PdfToJsonTool />;
  if (toolId === "pdf-inspector") return <PdfInspectorTool />;
  if (toolId === "api-playground") return <ApiPlaygroundTool />;
  if (toolId === "file-dna") return <FileDnaTool />;
  return <NotFoundPage />;
}

export function DeveloperStudioWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the developer tools.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
