import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const EditPdfTextTool = lazy(() =>
  import("./EditPdfTextTool").then((module) => ({
    default: module.EditPdfTextTool,
  })),
);
const WatermarkPdfTool = lazy(() =>
  import("./WatermarkPdfTool").then((module) => ({
    default: module.WatermarkPdfTool,
  })),
);
const PageNumbersTool = lazy(() =>
  import("./PageNumbersTool").then((module) => ({
    default: module.PageNumbersTool,
  })),
);
const ReorderPagesTool = lazy(() =>
  import("./ReorderPagesTool").then((module) => ({
    default: module.ReorderPagesTool,
  })),
);
const NupLayoutTool = lazy(() =>
  import("./NupLayoutTool").then((module) => ({
    default: module.NupLayoutTool,
  })),
);
const CropPdfTool = lazy(() =>
  import("./CropPdfTool").then((module) => ({
    default: module.CropPdfTool,
  })),
);
const DeletePagesTool = lazy(() =>
  import("./page-ops/DeletePagesTool").then((module) => ({
    default: module.DeletePagesTool,
  })),
);
const DuplicatePagesTool = lazy(() =>
  import("./page-ops/DuplicatePagesTool").then((module) => ({
    default: module.DuplicatePagesTool,
  })),
);
const AddBlankPagesTool = lazy(() =>
  import("./page-ops/AddBlankPagesTool").then((module) => ({
    default: module.AddBlankPagesTool,
  })),
);
const FillPdfFormTool = lazy(() =>
  import("../pdf-forms/FillPdfFormTool").then((module) => ({
    default: module.FillPdfFormTool,
  })),
);
const CreatePdfFormTool = lazy(() =>
  import("../pdf-forms/CreatePdfFormTool").then((module) => ({
    default: module.CreatePdfFormTool,
  })),
);
const EditPdfFormTool = lazy(() =>
  import("../pdf-forms/EditPdfFormTool").then((module) => ({
    default: module.EditPdfFormTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "edit-pdf-text":
      return <EditPdfTextTool />;
    case "watermark-pdf":
      return <WatermarkPdfTool />;
    case "page-numbers":
      return <PageNumbersTool />;
    case "reorder-pages":
      return <ReorderPagesTool />;
    case "delete-pages":
      return <DeletePagesTool />;
    case "duplicate-pages":
      return <DuplicatePagesTool />;
    case "add-blank-pages":
      return <AddBlankPagesTool />;
    case "nup-layout":
      return <NupLayoutTool />;
    case "crop-pdf":
      return <CropPdfTool />;
    case "fill-pdf-form":
      return <FillPdfFormTool />;
    case "create-pdf-form":
      return <CreatePdfFormTool />;
    case "edit-pdf-form":
      return <EditPdfFormTool />;
    default:
      return <NotFoundPage />;
  }
}

export function PdfEditorWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[14px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the PDF editor…
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
