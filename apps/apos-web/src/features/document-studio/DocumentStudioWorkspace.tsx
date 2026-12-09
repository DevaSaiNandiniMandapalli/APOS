import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const WordToPdfTool = lazy(() =>
  import("./WordToPdfTool").then((module) => ({
    default: module.WordToPdfTool,
  })),
);
const ExtractTextTool = lazy(() =>
  import("./ExtractTextTool").then((module) => ({
    default: module.ExtractTextTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "word-to-pdf":
      return <WordToPdfTool />;
    case "extract-text":
      return <ExtractTextTool />;
    default:
      return <NotFoundPage />;
  }
}

export function DocumentStudioWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the document studio.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
