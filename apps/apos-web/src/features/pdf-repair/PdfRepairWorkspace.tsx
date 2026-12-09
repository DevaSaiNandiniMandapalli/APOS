import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const RepairPdfTool = lazy(() =>
  import("./RepairPdfTool").then((module) => ({
    default: module.RepairPdfTool,
  })),
);
const OptimizePdfTool = lazy(() =>
  import("./OptimizePdfTool").then((module) => ({
    default: module.OptimizePdfTool,
  })),
);
const CompressPdfTool = lazy(() =>
  import("./CompressPdfTool").then((module) => ({
    default: module.CompressPdfTool,
  })),
);
const FlattenPdfTool = lazy(() =>
  import("./FlattenPdfTool").then((module) => ({
    default: module.FlattenPdfTool,
  })),
);
const DocumentDoctorTool = lazy(() =>
  import("./DocumentDoctorTool").then((module) => ({
    default: module.DocumentDoctorTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "repair-pdf":
      return <RepairPdfTool />;
    case "optimize-pdf":
      return <OptimizePdfTool />;
    case "compress-pdf":
      return <CompressPdfTool />;
    case "flatten-pdf":
      return <FlattenPdfTool />;
    case "document-doctor":
      return <DocumentDoctorTool />;
    default:
      return <NotFoundPage />;
  }
}

export function PdfRepairWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the repair and optimization workspace.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
