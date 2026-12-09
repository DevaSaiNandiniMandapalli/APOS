import { Link, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { useDevMode } from "@/lib/devmode";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { OverviewPage } from "@/pages/Overview";
import { ToolsPage } from "@/pages/Tools";
import { ToolDetailPage } from "@/pages/ToolDetail";
import { StudiosPage } from "@/pages/Studios";
import { StudioDetailPage } from "@/pages/StudioDetail";
import { NotFoundPage } from "@/pages/NotFound";
import { AcquiredProjectsPage } from "@/pages/dev/AcquiredProjects";
import { DevDashboardPage } from "@/pages/dev/DevDashboard";
import { RepositoryInventoryPage } from "@/pages/dev/RepositoryInventory";
import { LicenseAuditPage } from "@/pages/dev/LicenseAudit";
import { BuildStatusPage } from "@/pages/dev/BuildStatus";

function DevGate({ children }: { children: React.ReactNode }) {
  const { devMode, setDevMode } = useDevMode();
  if (!import.meta.env.DEV) return <NotFoundPage />;
  if (devMode) return <>{children}</>;
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full border border-border bg-surface-2 text-muted">
        <Icon name="Terminal" className="size-6" />
      </span>
      <h1 className="mt-4 text-[22px] font-semibold text-text">
        Development mode is off
      </h1>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
        Acquired projects, repository inventory, licence audit and build status
        are developer surfaces. They are hidden from ordinary users.
      </p>
      <button
        type="button"
        onClick={() => setDevMode(true)}
        className={buttonClasses("primary", "md", "mt-5")}
      >
        Enable development mode
      </button>
      <Link
        to="/"
        className="mt-3 text-[12.5px] font-medium text-muted hover:text-text"
      >
        Back to workspace
      </Link>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="tools" element={<ToolsPage />} />
        <Route path="tools/:toolId" element={<ToolDetailPage />} />
        <Route path="studios" element={<StudiosPage />} />
        <Route path="studios/:studioId" element={<StudioDetailPage />} />

        <Route
          path="development/projects"
          element={
            <DevGate>
              <AcquiredProjectsPage />
            </DevGate>
          }
        />
        <Route
          path="development/dashboard"
          element={
            <DevGate>
              <DevDashboardPage />
            </DevGate>
          }
        />
        <Route
          path="development/inventory"
          element={
            <DevGate>
              <RepositoryInventoryPage />
            </DevGate>
          }
        />
        <Route
          path="development/licenses"
          element={
            <DevGate>
              <LicenseAuditPage />
            </DevGate>
          }
        />
        <Route
          path="development/builds"
          element={
            <DevGate>
              <BuildStatusPage />
            </DevGate>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
