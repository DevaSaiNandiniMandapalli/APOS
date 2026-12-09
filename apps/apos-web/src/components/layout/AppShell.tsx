import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { cn } from "@/lib/cn";
import { useDevMode } from "@/lib/devmode";
import { Icon } from "@/components/ui/Icon";
import { Sidebar } from "./Sidebar";
import { SearchDialog } from "./SearchDialog";
import { ThemeToggle } from "./ThemeToggle";
import { developmentNav, mobileNav, workspaceNav } from "./nav";

const SIDEBAR_KEY = "apos.sidebarCollapsed";

function useSectionTitle(): string {
  const { pathname } = useLocation();
  return useMemo(() => {
    const all = [...workspaceNav, ...developmentNav];
    const match = all
      .filter((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)))
      .sort((a, b) => b.to.length - a.to.length)[0];
    if (match) return match.label;
    if (pathname.startsWith("/tools/")) return "Tool";
    if (pathname.startsWith("/studios/")) return "Studio";
    return "Workspace";
  }, [pathname]);
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const { devMode } = useDevMode();
  const { pathname } = useLocation();
  const sectionTitle = useSectionTitle();

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [collapsed]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const timer = window.setTimeout(() => closeDrawerButtonRef.current?.focus(), 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const root = drawerRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const sidebarWidth = collapsed ? "68px" : "252px";

  return (
    <div
      className="min-h-dvh bg-bg"
      style={{ ["--sidebar-w" as string]: sidebarWidth }}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-contrast"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] border-r border-border transition-[width] duration-200 lg:block"
        aria-label="Sidebar"
      >
        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
        />
      </aside>

      <div className="lg:pl-[var(--sidebar-w)]">
        <header className="sticky top-0 z-20 border-b border-border bg-bg/85 backdrop-blur-md">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              aria-expanded={drawerOpen}
              className="inline-flex size-9 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-surface-3 hover:text-text lg:hidden"
            >
              <Icon name="Menu" className="size-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden text-[13px] font-medium text-faint sm:inline">
                APOS
              </span>
              <span className="hidden rounded-[5px] border border-accent/40 bg-accent-soft/50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-accent sm:inline">
                Beta
              </span>
              <Icon
                name="ChevronRight"
                className="hidden size-3.5 text-faint sm:inline"
              />
              <span className="truncate text-[14px] font-medium text-text">
                {sectionTitle}
              </span>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border bg-surface px-2.5 text-[13.5px] text-faint transition-colors hover:border-border-strong hover:text-text"
                aria-label="Search tools"
              >
                <Icon name="Search" className="size-4" />
                <span className="hidden md:inline">Search tools</span>
                <kbd className="hidden rounded border border-border bg-surface-2 px-1 py-0.5 text-[11px] md:inline">
                  ⌘K
                </kbd>
              </button>
              <div className="lg:hidden">
                <ThemeToggle compact />
              </div>
            </div>
          </div>
        </header>

        <main
          id="main"
          className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-14"
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile drawer */}
      <div
        className={cn(
          "fixed inset-0 z-40 lg:hidden",
          drawerOpen ? "pointer-events-auto" : "pointer-events-none",
        )}
        aria-hidden={!drawerOpen}
      >
        <div
          className={cn(
            "absolute inset-0 bg-black/50 transition-opacity duration-200",
            drawerOpen ? "opacity-100" : "opacity-0",
          )}
          onClick={() => setDrawerOpen(false)}
        />
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          className={cn(
            "absolute inset-y-0 left-0 w-[86%] max-w-[300px] border-r border-border bg-bg-subtle shadow-[var(--shadow-md)] transition-transform duration-200",
            drawerOpen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="flex h-14 items-center justify-end border-b border-border px-2">
            <button
              ref={closeDrawerButtonRef}
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                menuButtonRef.current?.focus();
              }}
              aria-label="Close navigation"
              className="inline-flex size-9 items-center justify-center rounded-[8px] text-muted hover:bg-surface-3 hover:text-text"
            >
              <Icon name="X" className="size-5" />
            </button>
          </div>
          <div className="h-[calc(100%-3.5rem)]">
            <Sidebar
              collapsed={false}
              mobile
              onNavigate={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary"
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg/95 backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto flex max-w-md items-stretch">
          {mobileNav
            .filter((item) => !item.devOnly || devMode)
            .map((item) => (
              <li key={item.to} className="flex-1">
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "flex h-14 flex-col items-center justify-center gap-0.5 text-[11.5px] font-medium transition-colors",
                      isActive ? "text-accent" : "text-faint",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        name={item.icon}
                        className={cn("size-[19px]", isActive && "text-accent")}
                      />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
        </ul>
      </nav>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
