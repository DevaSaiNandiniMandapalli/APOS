import { lazy, Suspense, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { NotFoundPage } from "@/pages/NotFound";

const ProtectPdfTool = lazy(() =>
  import("./ProtectPdfTool").then((module) => ({
    default: module.ProtectPdfTool,
  })),
);
const UnlockPdfTool = lazy(() =>
  import("./UnlockPdfTool").then((module) => ({
    default: module.UnlockPdfTool,
  })),
);
const SignPdfTool = lazy(() =>
  import("./SignPdfTool").then((module) => ({
    default: module.SignPdfTool,
  })),
);
const RedactPdfTool = lazy(() =>
  import("./RedactPdfTool").then((module) => ({
    default: module.RedactPdfTool,
  })),
);
const PrivacyScanTool = lazy(() =>
  import("./PrivacyScanTool").then((module) => ({
    default: module.PrivacyScanTool,
  })),
);

function workspace(toolId: string): ReactNode {
  switch (toolId) {
    case "protect-pdf":
      return <ProtectPdfTool />;
    case "unlock-pdf":
      return <UnlockPdfTool />;
    case "sign-pdf":
      return <SignPdfTool />;
    case "redact-pdf":
      return <RedactPdfTool />;
    case "privacy-guardian":
      return <PrivacyScanTool />;
    default:
      return <NotFoundPage />;
  }
}

export function PdfSecurityWorkspace({ toolId }: { toolId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Loading the local security workspace.
        </div>
      }
    >
      {workspace(toolId)}
    </Suspense>
  );
}
