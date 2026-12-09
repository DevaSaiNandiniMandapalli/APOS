import { NavLink } from "react-router-dom";
import { cn } from "@/lib/cn";
import { useDevMode } from "@/lib/devmode";
import { Icon } from "@/components/ui/Icon";
import { ThemeToggle } from "./ThemeToggle";
import { developmentNav, workspaceNav, type NavItem } from "./nav";

function NavRow({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "group relative flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[14.5px] font-medium transition-colors",
          collapsed && "justify-center px-0",
          isActive
            ? "bg-accent-soft text-accent"
            : "text-muted hover:bg-surface-3 hover:text-text",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent"
            />
          ) : null}
          <Icon
            name={item.icon}
            className={cn("size-[17px] shrink-0", isActive && "text-accent")}
          />
          {!collapsed ? <span className="truncate">{item.label}</span> : null}
        </>
      )}
    </NavLink>
  );
}

export function Sidebar({
  collapsed,
  onToggleCollapsed,
  onNavigate,
  mobile = false,
}: {
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const { devMode, toggle } = useDevMode();
  const isCollapsed = mobile ? false : collapsed;

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-subtle">
      <div
        className={cn(
          "flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-3",
          isCollapsed && "justify-center px-0",
        )}
      >
        <NavLink
          to="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5"
          aria-label="APOS home"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[#d42924]">
            <svg viewBox="0 0 512 512" className="size-5" role="img" aria-label="apos logo">
              <rect width="512" height="512" rx="112" fill="#d42924" />
              <rect x="112" y="112" width="128" height="128" rx="26" fill="#ffffff" opacity="0.95" />
              <rect x="272" y="112" width="128" height="128" rx="26" fill="#ffffff" opacity="0.6" />
              <rect x="112" y="272" width="128" height="128" rx="26" fill="#ffffff" opacity="0.6" />
              <rect x="272" y="272" width="128" height="128" rx="26" fill="#ffffff" opacity="0.95" />
            </svg>
          </span>
          {!isCollapsed ? (
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-[16px] font-semibold leading-tight tracking-tight text-text">
                  apos<span className="text-[#e23b36]">.</span>
                </span>
                <span className="rounded-[4px] border border-accent/40 bg-accent-soft/50 px-1 py-px text-[9px] font-semibold uppercase tracking-[0.08em] text-accent">
                  Beta
                </span>
              </span>
              <span className="block truncate text-[11px] font-medium uppercase tracking-[0.1em] text-faint">
                Office Suite
              </span>
            </span>
          ) : null}
        </NavLink>
        {!mobile && onToggleCollapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "ml-auto inline-flex size-8 items-center justify-center rounded-[7px] text-faint transition-colors hover:bg-surface-3 hover:text-text",
              isCollapsed && "ml-0 mt-1",
            )}
          >
            <Icon
              name={collapsed ? "PanelLeft" : "PanelLeftClose"}
              className="size-4"
            />
          </button>
        ) : null}
      </div>

      <nav
        aria-label="Workspace"
        className="flex-1 overflow-y-auto px-2 py-3"
      >
        {!isCollapsed ? (
          <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.13em] text-faint">
            Workspace
          </p>
        ) : null}
        <div className="space-y-0.5">
          {workspaceNav.map((item) => (
            <NavRow
              key={item.to}
              item={item}
              collapsed={isCollapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>

        {devMode ? (
          <>
            <div className="my-3 h-px bg-border" />
            {!isCollapsed ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.13em] text-faint">
                Development
              </p>
            ) : null}
            <div className="space-y-0.5">
              {developmentNav.map((item) => (
                <NavRow
                  key={item.to}
                  item={item}
                  collapsed={isCollapsed}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </>
        ) : null}
      </nav>

      <div
        className={cn(
          "shrink-0 border-t border-border p-2.5",
          isCollapsed && "flex flex-col items-center gap-2",
        )}
      >
        {isCollapsed ? (
          <ThemeToggle compact />
        ) : (
          <div className="flex items-center justify-between gap-2">
            <ThemeToggle />
            {import.meta.env.DEV ? (
              <button
                type="button"
                onClick={toggle}
                title={devMode ? "Disable development mode" : "Enable development mode"}
                aria-pressed={devMode}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2 text-[12px] font-medium transition-colors",
                  devMode
                    ? "border-accent/30 bg-accent-soft text-accent"
                    : "border-border bg-surface text-faint hover:text-text",
                )}
              >
                <Icon name="Terminal" className="size-3.5" />
                Dev
              </button>
            ) : null}
          </div>
        )}
        {!isCollapsed ? (
          <p className="mt-2 px-1 text-[11px] leading-relaxed text-faint">
            Free · No account · Temporary files are deleted automatically
          </p>
        ) : null}
      </div>
    </div>
  );
}
