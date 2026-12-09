import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const ExcelToPdfTool = lazy(() =>
  import("./ExcelToPdfTool").then((module) => ({
    default: module.ExcelToPdfTool,
  })),
);
const CsvToPdfTool = lazy(() =>
  import("./CsvToPdfTool").then((module) => ({
    default: module.CsvToPdfTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "excel-to-pdf":
      return <ExcelToPdfTool />;
    case "csv-to-pdf":
      return <CsvToPdfTool />;
    default:
      return <NotFoundPage />;
  }
}

export function SpreadsheetStudioWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the spreadsheet studio.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
