import { lazy, Suspense, type ComponentType } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const SummarizeDocumentTool = lazy(() =>
  import("./SummarizeDocumentTool").then((module) => ({
    default: module.SummarizeDocumentTool,
  })),
);

const ChatConvertTool = lazy(() =>
  import("./ChatConvertTool").then((module) => ({
    default: module.ChatConvertTool,
  })),
);

const BatchIntelTool = lazy(() =>
  import("./BatchIntelTool").then((module) => ({
    default: module.BatchIntelTool,
  })),
);

const ConversionLabTool = lazy(() =>
  import("./ConversionLabTool").then((module) => ({
    default: module.ConversionLabTool,
  })),
);

const _toolComponents: Record<string, ComponentType> = {
  "summarize-document": SummarizeDocumentTool,
  "chat-convert": ChatConvertTool,
  "batch-intelligence": BatchIntelTool,
  "conversion-lab": ConversionLabTool,
};

export function AiStudioWorkspace({ toolId }: { toolId: string }) {
  const Tool = _toolComponents[toolId];
  if (!Tool) {
    return <NotFoundPage />;
  }
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the AI workspace.
        </div>
      }
    >
      <Tool />
    </Suspense>
  );
}
