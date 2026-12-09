/**
 * Development process registry.
 *
 * One entry per OS process. Projects group processes so the dashboard can show
 * a single state per acquired repository. Ports are the documented APOS
 * targets; the launcher verifies them instead of assuming they are free.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(
  fileURLToPath(new URL("../..", import.meta.url)),
);

const isWin = process.platform === "win32";

// npm.cmd is a batch wrapper. Spawning it through cmd.exe makes the dev
// servers vulnerable to a console Ctrl+C when a detached launcher exits, so we
// invoke npm's JavaScript CLI with Node directly when it is available.
const npmCli = path.join(
  path.dirname(process.execPath),
  "node_modules",
  "npm",
  "bin",
  "npm-cli.js",
);
const hasNpmCli = existsSync(npmCli);
const npm = hasNpmCli ? process.execPath : isWin ? "npm.cmd" : "npm";
const npmArgs = hasNpmCli ? [npmCli] : [];

const venvPython = (relativeDir) =>
  path.join(
    ROOT,
    relativeDir,
    ".venv",
    isWin ? "Scripts/python.exe" : "bin/python",
  );

export const projects = [
  {
    id: "apos",
    name: "APOS Workspace",
    url: "http://127.0.0.1:5173",
    port: 5173,
    processes: ["apos-web", "apos-api"],
    note: "The APOS product workspace and its local API.",
  },
  {
    id: "s-pdf",
    name: "S-PDF",
    url: "http://127.0.0.1:5174",
    port: 5174,
    processes: ["s-pdf-web", "s-pdf-api", "s-pdf-converter"],
    note: "React web app, Express API and optional Python converter.",
  },
  {
    id: "parchment",
    name: "Parchment",
    url: "http://127.0.0.1:5175",
    port: 5175,
    processes: ["parchment"],
    note: "Static browser-local PDF tools.",
  },
  {
    id: "pdf-master",
    name: "PDF Master",
    url: "http://127.0.0.1:5176",
    port: 5176,
    processes: ["pdf-master"],
    note: "FastAPI server with its own static UI.",
  },
  {
    id: "pdf-toolkit",
    name: "PDF Toolkit",
    url: "http://127.0.0.1:5177",
    port: 5177,
    processes: ["pdf-toolkit"],
    note: "Go binary serving a loopback UI.",
  },
  {
    id: "offpdf",
    name: "OffPDF",
    url: "http://127.0.0.1:1420",
    port: 1420,
    processes: ["offpdf"],
    note: "Vite frontend only. Native PDF operations need the Rust/Tauri build.",
  },
];

export const processes = [
  {
    id: "apos-web",
    projectId: "apos",
    label: "APOS web",
    cwd: "apps/apos-web",
    command: npm,
    args: [...npmArgs, "run", "dev", "--", "--port", "5173", "--strictPort"],
    port: 5173,
    url: "http://127.0.0.1:5173",
    healthUrl: "http://127.0.0.1:5173/",
    env: {},
  },
  {
    id: "apos-api",
    projectId: "apos",
    label: "APOS API",
    cwd: "apps/apos-api",
    command: venvPython("apps/apos-api"),
    args: [
      "-m",
      "uvicorn",
      "app.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8000",
    ],
    port: 8000,
    url: "http://127.0.0.1:8000/api/docs",
    healthUrl: "http://127.0.0.1:8000/api/health",
    env: {},
  },
  {
    id: "s-pdf-web",
    projectId: "s-pdf",
    label: "S-PDF web",
    cwd: "acquisitions/s-pdf/apps/web",
    command: npm,
    args: [
      ...npmArgs,
      "run",
      "dev",
      "--",
      "--port",
      "5174",
      "--strictPort",
      "--host",
      "127.0.0.1",
    ],
    port: 5174,
    url: "http://127.0.0.1:5174",
    healthUrl: "http://127.0.0.1:5174/",
    env: {},
  },
  {
    id: "s-pdf-api",
    projectId: "s-pdf",
    label: "S-PDF API",
    cwd: "acquisitions/s-pdf",
    command: npm,
    args: [...npmArgs, "run", "dev:api"],
    port: 4000,
    url: "http://127.0.0.1:4000/health",
    healthUrl: "http://127.0.0.1:4000/health",
    env: {
      PORT: "4000",
      CORS_ORIGIN: "http://127.0.0.1:5174",
      CONVERTER_URL: "http://127.0.0.1:8001",
    },
  },
  {
    id: "s-pdf-converter",
    projectId: "s-pdf",
    label: "S-PDF converter",
    cwd: "acquisitions/s-pdf/services/converter",
    command: venvPython("acquisitions/s-pdf/services/converter"),
    args: [
      "-m",
      "uvicorn",
      "main:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8001",
    ],
    port: 8001,
    url: "http://127.0.0.1:8001/health",
    healthUrl: "http://127.0.0.1:8001/health",
    env: {},
    optional: true,
    note: "AGPL-tainted (PyMuPDF). Research use only.",
  },
  {
    id: "parchment",
    projectId: "parchment",
    label: "Parchment static",
    cwd: ".",
    command: process.execPath,
    args: ["scripts/development/static-server.mjs", "acquisitions/parchment", "5175"],
    port: 5175,
    url: "http://127.0.0.1:5175",
    healthUrl: "http://127.0.0.1:5175/",
    env: {},
  },
  {
    id: "pdf-master",
    projectId: "pdf-master",
    label: "PDF Master server",
    cwd: "acquisitions/pdf-master",
    command: venvPython("acquisitions/pdf-master"),
    args: [
      "-m",
      "uvicorn",
      "app.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      "5176",
    ],
    port: 5176,
    url: "http://127.0.0.1:5176",
    healthUrl: "http://127.0.0.1:5176/api/health",
    env: {},
  },
  {
    id: "pdf-toolkit",
    projectId: "pdf-toolkit",
    label: "PDF Toolkit binary",
    cwd: "acquisitions/pdf-toolkit",
    command: isWin ? "bin\\pdf-toolkit.exe" : "bin/pdf-toolkit",
    args: [
      "-port",
      "5177",
      "-output",
      path.join(ROOT, ".apos", "output", "pdf-toolkit"),
    ],
    port: 5177,
    url: "http://127.0.0.1:5177",
    healthUrl: "http://127.0.0.1:5177/",
    env: { SECUREXE_HOSTED: "1" },
  },
  {
    id: "offpdf",
    projectId: "offpdf",
    label: "OffPDF frontend",
    cwd: "acquisitions/offpdf",
    command: npm,
    args: [
      ...npmArgs,
      "run",
      "dev",
      "--",
      "--port",
      "1420",
      "--strictPort",
      "--host",
      "127.0.0.1",
    ],
    port: 1420,
    url: "http://127.0.0.1:1420",
    healthUrl: "http://127.0.0.1:1420/",
    env: {},
    note: "Browser UI only - Tauri IPC is unavailable without a Rust build.",
  },
];

export const processById = new Map(processes.map((item) => [item.id, item]));
export const projectById = new Map(projects.map((item) => [item.id, item]));

export function resolveTargets(target) {
  if (!target || target === "all") {
    return {
      projects: projects.map((item) => item.id),
      processes: processes.map((item) => item.id),
    };
  }
  if (projectById.has(target)) {
    const project = projectById.get(target);
    return { projects: [project.id], processes: [...project.processes] };
  }
  if (processById.has(target)) {
    const process = processById.get(target);
    return { projects: [process.projectId], processes: [process.id] };
  }
  return null;
}
