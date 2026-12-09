import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const PdfToWordTool = lazy(() =>
  import("./PdfToWordTool").then((module) => ({
    default: module.PdfToWordTool,
  })),
);
const PdfToExcelTool = lazy(() =>
  import("./PdfToExcelTool").then((module) => ({
    default: module.PdfToExcelTool,
  })),
);
const PdfToPowerPointTool = lazy(() =>
  import("./PdfToPowerPointTool").then((module) => ({
    default: module.PdfToPowerPointTool,
  })),
);
const PdfToImagesTool = lazy(() =>
  import("./PdfToImagesTool").then((module) => ({
    default: module.PdfToImagesTool,
  })),
);
const PdfToMarkdownTool = lazy(() =>
  import("./PdfToMarkdownTool").then((module) => ({
    default: module.PdfToMarkdownTool,
  })),
);
const PdfToHtmlTool = lazy(() =>
  import("./PdfToHtmlTool").then((module) => ({
    default: module.PdfToHtmlTool,
  })),
);
const ImagesToPdfTool = lazy(() =>
  import("./ImagesToPdfTool").then((module) => ({
    default: module.ImagesToPdfTool,
  })),
);
const OfficeToPdfTool = lazy(() =>
  import("./OfficeToPdfTool").then((module) => ({
    default: module.OfficeToPdfTool,
  })),
);
const MarkdownToPdfTool = lazy(() =>
  import("./MarkdownToPdfTool").then((module) => ({
    default: module.MarkdownToPdfTool,
  })),
);
const HtmlToPdfTool = lazy(() =>
  import("./HtmlToPdfTool").then((module) => ({
    default: module.HtmlToPdfTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "pdf-to-word":
      return <PdfToWordTool />;
    case "pdf-to-excel":
      return <PdfToExcelTool />;
    case "pdf-to-powerpoint":
      return <PdfToPowerPointTool />;
    case "pdf-to-images":
      return <PdfToImagesTool />;
    case "pdf-to-markdown":
      return <PdfToMarkdownTool />;
    case "pdf-to-html":
      return <PdfToHtmlTool />;
    case "images-to-pdf":
      return <ImagesToPdfTool />;
    case "office-to-pdf":
      return <OfficeToPdfTool />;
    case "markdown-to-pdf":
      return <MarkdownToPdfTool />;
    case "html-to-pdf":
      return <HtmlToPdfTool />;
    default:
      return <NotFoundPage />;
  }
}

export function ConversionWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the conversion engine…
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
