import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { studios } from "@/lib/studios";
import { tools } from "@/lib/tools";
import { Icon } from "@/components/ui/Icon";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "@/lib/cn";

/** Quick links pinned in the bar, iLovePDF-style. */
const QUICK_LINKS = [
  { to: "/tools/merge-pdf", label: "Merge PDF" },
  { to: "/tools/split-pdf", label: "Split PDF" },
  { to: "/tools/compress-pdf", label: "Compress PDF" },
] as const;

export function TopNav() {
  const [openMenu, setOpenMenu] = useState<"convert" | "all" | "mobile" | null>(
    null,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  // Close any open dropdown when the route changes.
  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const convertTools = tools.filter(
    (tool) => tool.studioId === "pdf-conversion",
  );

  const linkClasses = (active: boolean) =>
    cn(
      "inline-flex h-14 items-center gap-1 border-b-2 px-3 text-[13px] font-semibold uppercase tracking-[0.02em] transition-colors xl:px-4",
      active
        ? "border-accent text-accent"
        : "border-transparent text-text hover:text-accent",
    );

  return (
    <nav
      ref={navRef}
      aria-label="Primary"
      className="sticky top-0 z-30 border-b border-border bg-bg"
    >
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-1 px-3 sm:px-5">
        {/* Wordmark */}
        <Link
          to="/"
          className="mr-2 flex shrink-0 items-center gap-1.5"
          aria-label="APOS home"
        >
          <span className="text-[22px] font-bold leading-none tracking-tight text-text">
            apos<span className="text-[#e23b36]">.</span>
          </span>
          <span className="rounded-[4px] border border-accent/40 bg-accent-soft/50 px-1 py-px text-[9px] font-semibold uppercase tracking-[0.08em] text-accent">
            Beta
          </span>
        </Link>

        {/* Desktop quick links */}
        <div className="hidden items-center lg:flex">
          {QUICK_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => linkClasses(isActive)}
            >
              {item.label}
            </NavLink>
          ))}

          {/* Convert dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === "convert"}
              onClick={() =>
                setOpenMenu(openMenu === "convert" ? null : "convert")
              }
              className={linkClasses(
                pathname.startsWith("/tools") &&
                  convertTools.some((tool) => pathname === `/tools/${tool.id}`),
              )}
            >
              Convert PDF
              <Icon name="ChevronDown" className="size-3.5" />
            </button>
            {openMenu === "convert" ? (
              <div className="absolute left-0 top-full w-64 rounded-[10px] border border-border bg-surface p-1.5 shadow-[var(--shadow-md)]">
                {convertTools.map((tool) => (
                  <MenuLink key={tool.id} to={`/tools/${tool.id}`} name={tool.name} summary={tool.summary} muted={tool.status !== "available"} />
                ))}
              </div>
            ) : null}
          </div>

          {/* All tools mega dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === "all"}
              onClick={() => setOpenMenu(openMenu === "all" ? null : "all")}
              className={linkClasses(false)}
            >
              All PDF tools
              <Icon name="ChevronDown" className="size-3.5" />
            </button>
            {openMenu === "all" ? (
              <div className="absolute left-0 top-full max-h-[75vh] w-[860px] overflow-y-auto rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-md)]">
                <div className="grid grid-cols-3 gap-x-5 gap-y-4">
                  {studios.map((studio) => {
                    const studioTools = tools.filter(
                      (tool) => tool.studioId === studio.id,
                    );
                    if (studioTools.length === 0) return null;
                    return (
                      <div key={studio.id}>
                        <Link
                          to={`/studios/${studio.id}`}
                          className="text-[12px] font-semibold uppercase tracking-[0.06em] text-faint hover:text-accent"
                        >
                          {studio.name}
                        </Link>
                        <ul className="mt-1.5 space-y-0.5">
                          {studioTools.map((tool) => (
                            <li key={tool.id}>
                              <MenuLink
                                to={`/tools/${tool.id}`}
                                name={tool.name}
                                summary={tool.summary}
                                muted={tool.status !== "available"}
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
            className="inline-flex size-9 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:text-text lg:hidden"
          >
            <Icon name={mobileOpen ? "X" : "Menu"} className="size-5" />
          </button>
        </div>
      </div>

      {/* Mobile panel: quick links + every tool grouped by studio */}
      {mobileOpen ? (
        <div className="max-h-[75vh] overflow-y-auto border-t border-border bg-surface px-4 py-3 lg:hidden">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-full border border-border bg-surface-2 px-3 py-1.5 text-[13px] font-semibold text-text hover:border-accent/50 hover:text-accent"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="mt-3 space-y-3 pb-3">
            {studios.map((studio) => {
              const studioTools = tools.filter(
                (tool) => tool.studioId === studio.id,
              );
              if (studioTools.length === 0) return null;
              return (
                <div key={studio.id}>
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-faint">
                    {studio.name}
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-x-3">
                    {studioTools.map((tool) => (
                      <MenuLink
                        key={tool.id}
                        to={`/tools/${tool.id}`}
                        name={tool.name}
                        summary={tool.summary}
                        muted={tool.status !== "available"}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </nav>
  );
}

function MenuLink({
  to,
  name,
  summary,
  muted,
}: {
  to: string;
  name: string;
  summary: string;
  muted: boolean;
}) {
  return (
    <Link
      to={to}
      title={summary}
      className={cn(
        "block rounded-[7px] px-2 py-1.5 text-[13.5px] transition-colors",
        muted
          ? "text-faint hover:bg-surface-3 hover:text-muted"
          : "text-text hover:bg-accent-soft/60 hover:text-accent",
      )}
    >
      {name}
    </Link>
  );
}
