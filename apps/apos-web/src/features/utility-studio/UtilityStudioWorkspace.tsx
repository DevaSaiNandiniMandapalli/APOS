import { lazy, Suspense, type ComponentType } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const VerifyCompareTool = lazy(() =>
  import("./VerifyCompareTool").then((module) => ({
    default: module.VerifyCompareTool,
  })),
);
const DocumentPassportTool = lazy(() =>
  import("./DocumentPassportTool").then((module) => ({
    default: module.DocumentPassportTool,
  })),
);
const DocumentTimelineTool = lazy(() =>
  import("./DocumentTimelineTool").then((module) => ({
    default: module.DocumentTimelineTool,
  })),
);

const _toolComponents: Record<string, ComponentType> = {
  "verify-compare": VerifyCompareTool,
  "document-passport": DocumentPassportTool,
  "document-timeline": DocumentTimelineTool,
};

export function UtilityStudioWorkspace({ toolId }: { toolId: string }) {
  const Tool = _toolComponents[toolId];
  if (!Tool) {
    return <NotFoundPage />;
  }
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[14px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the utility workspace.
        </div>
      }
    >
      <Tool />
    </Suspense>
  );
}
