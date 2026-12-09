import { lazy, Suspense } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const PowerPointToPdfTool = lazy(() =>
  import("./PowerPointToPdfTool").then((module) => ({
    default: module.PowerPointToPdfTool,
  })),
);

export function PresentationStudioWorkspace({ toolId }: { toolId: string }) {
  if (toolId !== "powerpoint-to-pdf") return <NotFoundPage />;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[14px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the presentation studio.
        </div>
      }
    >
      <PowerPointToPdfTool />
    </Suspense>
  );
}
