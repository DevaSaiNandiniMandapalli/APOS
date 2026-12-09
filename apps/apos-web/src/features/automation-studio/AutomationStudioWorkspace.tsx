import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const BatchConvertTool = lazy(() =>
  import("./BatchConvertTool").then((module) => ({
    default: module.BatchConvertTool,
  })),
);
const WorkflowBuilderTool = lazy(() =>
  import("./WorkflowBuilderTool").then((module) => ({
    default: module.WorkflowBuilderTool,
  })),
);

function workspace(toolId: string): ReactNode {
  if (toolId === "batch-convert") return <BatchConvertTool />;
  if (toolId === "workflow-builder") return <WorkflowBuilderTool />;
  return <NotFoundPage />;
}

export function AutomationStudioWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[14px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the automation engine.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
