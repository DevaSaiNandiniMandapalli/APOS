import { lazy, Suspense } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const OcrPdfTool = lazy(() =>
  import("./OcrPdfTool").then((module) => ({
    default: module.OcrPdfTool,
  })),
);

export function PdfOcrWorkspace({ toolId }: { toolId: string }) {
  if (toolId !== "ocr-pdf") return <NotFoundPage />;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[14px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the local OCR workspace.
        </div>
      }
    >
      <OcrPdfTool />
    </Suspense>
  );
}
