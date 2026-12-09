import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { cn } from "@/lib/cn";
import { useDevMode } from "@/lib/devmode";
import { Icon } from "@/components/ui/Icon";
import { TopNav } from "./TopNav";
import { SearchDialog } from "./SearchDialog";
import { mobileNav, type NavItem } from "./nav";

/**
 * iLovePDF-style shell: one sticky top bar with quick tool links and the
 * full tool directory inside dropdowns; the workspace fills the page below.
 */
export function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false);
  const { devMode } = useDevMode();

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

  return (
    <div className="min-h-dvh bg-bg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-contrast"
      >
        Skip to content
      </a>

      <TopNav />

      <main
        id="main"
        className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-14"
      >
        <Outlet />
      </main>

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
                <NavLinkBottom item={item} />
              </li>
            ))}
        </ul>
      </nav>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function NavLinkBottom({ item }: { item: NavItem }) {
  const { pathname } = useLocation();
  const active = item.end
    ? pathname === item.to
    : pathname.startsWith(item.to);
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={cn(
        "flex h-14 flex-col items-center justify-center gap-0.5 text-[11.5px] font-medium transition-colors",
        active ? "text-accent" : "text-faint",
      )}
    >
      <Icon
        name={item.icon}
        className={cn("size-[19px]", active && "text-accent")}
      />
      <span>{item.label}</span>
    </NavLink>
  );
}
