export interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  devOnly?: boolean;
  description?: string;
}

export const workspaceNav: NavItem[] = [
  {
    to: "/",
    label: "Overview",
    icon: "LayoutDashboard",
    end: true,
    description: "Workspace summary and quick access",
  },
  {
    to: "/tools",
    label: "All Tools",
    icon: "Grid2x2",
    description: "The complete APOS tool directory",
  },
  {
    to: "/studios",
    label: "All Studios",
    icon: "Boxes",
    description: "The 15 APOS product studios",
  },
];

export const developmentNav: NavItem[] = [
  {
    to: "/development/projects",
    label: "Acquired Projects",
    icon: "FolderGit2",
    devOnly: true,
    description: "The five cloned upstream repositories",
  },
  {
    to: "/development/dashboard",
    label: "Development Dashboard",
    icon: "Activity",
    devOnly: true,
    description: "Live local process and health status",
  },
  {
    to: "/development/inventory",
    label: "Repository Inventory",
    icon: "FileSearch",
    devOnly: true,
    description: "Structure, entry points and tool counts",
  },
  {
    to: "/development/licenses",
    label: "License Audit",
    icon: "Scale",
    devOnly: true,
    description: "Dependency licensing and restrictions",
  },
  {
    to: "/development/builds",
    label: "Build Status",
    icon: "Hammer",
    devOnly: true,
    description: "Install, build and verification results",
  },
];

export const mobileNav: NavItem[] = [
  { to: "/", label: "Overview", icon: "LayoutDashboard", end: true },
  { to: "/tools", label: "Tools", icon: "Grid2x2" },
  { to: "/studios", label: "Studios", icon: "Boxes" },
  {
    to: "/development/dashboard",
    label: "Dev",
    icon: "Activity",
    devOnly: true,
  },
];
