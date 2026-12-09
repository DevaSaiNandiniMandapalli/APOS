import { MergePdfTool } from "./MergePdfTool";
import { SplitPdfTool } from "./SplitPdfTool";
import { RotatePdfTool } from "./RotatePdfTool";
import { ExtractPagesTool } from "./ExtractPagesTool";
import { PageCounterTool } from "./PageCounterTool";
import { PdfMetadataTool } from "./PdfMetadataTool";
import { NotFoundPage } from "@/pages/NotFound";

export function ToolWorkspace({ toolId }: { toolId: string }) {
  switch (toolId) {
    case "merge-pdf":
      return <MergePdfTool />;
    case "split-pdf":
      return <SplitPdfTool />;
    case "rotate-pdf":
      return <RotatePdfTool />;
    case "extract-pages":
      return <ExtractPagesTool />;
    case "page-counter":
      return <PageCounterTool />;
    case "pdf-metadata":
      return <PdfMetadataTool />;
    default:
      return <NotFoundPage />;
  }
}
