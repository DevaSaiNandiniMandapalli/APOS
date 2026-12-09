import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const ImageConvertTool = lazy(() =>
  import("./ImageTools").then((module) => ({
    default: module.ImageConvertTool,
  })),
);
const ImageCompressTool = lazy(() =>
  import("./ImageTools").then((module) => ({
    default: module.ImageCompressTool,
  })),
);
const ImageResizeTool = lazy(() =>
  import("./ImageTools").then((module) => ({
    default: module.ImageResizeTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "image-convert":
      return <ImageConvertTool />;
    case "image-compress":
      return <ImageCompressTool />;
    case "image-resize":
      return <ImageResizeTool />;
    default:
      return <NotFoundPage />;
  }
}

export function ImageStudioWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the image studio.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
