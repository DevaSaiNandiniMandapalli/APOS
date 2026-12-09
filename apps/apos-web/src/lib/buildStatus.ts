/**
 * Build and verification results for the acquired projects.
 *
 * These values are recorded from actual local runs. Update them only after
 * re-running the command - never mark a step green because it "should" work.
 */

export type StepStatus = "ok" | "failed" | "skipped" | "blocked" | "partial";

export interface BuildStep {
  label: string;
  status: StepStatus;
  detail: string;
}

export interface ProjectBuild {
  projectId: string;
  projectName: string;
  install: BuildStep;
  build: BuildStep;
  run: BuildStep;
  verify: BuildStep;
  notes: string[];
}

export const projectBuilds: ProjectBuild[] = [
  {
    projectId: "offpdf",
    projectName: "OffPDF",
    install: {
      label: "npm install",
      status: "ok",
      detail: "116 packages installed from package-lock.json.",
    },
    build: {
      label: "npm run build",
      status: "ok",
      detail: "tsc --noEmit + vite build succeeded (858 kB JS, 51 kB CSS).",
    },
    run: {
      label: "npm run dev",
      status: "partial",
      detail:
        "Vite frontend serves on 127.0.0.1:1420. Tauri IPC is absent in a browser, so PDF operations cannot execute.",
    },
    verify: {
      label: "UI + tool execution",
      status: "blocked",
      detail:
        "Interface loads; every tool calls a Rust command. Blocked by the missing Rust toolchain.",
    },
    notes: [
      "Rust 1.85+ is required for `npm run tauri:dev`.",
      "The browser build is useful for UI inspection only.",
    ],
  },
  {
    projectId: "s-pdf",
    projectName: "S-PDF",
    install: {
      label: "npm install",
      status: "ok",
      detail: "384 packages installed across the npm workspace.",
    },
    build: {
      label: "npm run build",
      status: "ok",
      detail: "Express API (tsc) and React web app (vite) both built.",
    },
    run: {
      label: "npm run dev",
      status: "ok",
      detail: "Web on 127.0.0.1:5174, API on 127.0.0.1:4000.",
    },
    verify: {
      label: "API operations",
      status: "ok",
      detail:
        "Health, info, organize, split, watermark, page numbers, images-to-pdf, content read, edit, and converter PDF→Word / images / compress exercised. 11 passed.",
    },
    notes: [
      "The Python converter on 8001 is optional and AGPL-tainted via PyMuPDF.",
      "LibreOffice is required for Word to PDF and is missing; endpoint returns 503.",
    ],
  },
  {
    projectId: "pdf-master",
    projectName: "PDF Master",
    install: {
      label: "pip install -r requirements.txt",
      status: "ok",
      detail: "74 distributions installed into a local .venv.",
    },
    build: {
      label: "import smoke test",
      status: "ok",
      detail: "app.main imports cleanly; 19 routes registered.",
    },
    run: {
      label: "uvicorn app.main:app",
      status: "ok",
      detail: "Serves its static UI and JSON API on 127.0.0.1:5176.",
    },
    verify: {
      label: "API operations",
      status: "ok",
      detail:
        "20 real operations passed: merge, split, remove pages, organize, repair, rotate, images-to-pdf, PDF→images/text/Markdown/Word/Excel/PPTX, page numbers, watermark, metadata, flatten, compare, protect, unlock.",
    },
    notes: [
      "Compress and PDF/A need Ghostscript; OCR needs Tesseract; Office/HTML need LibreOffice. All are absent.",
      "Upload cache path is hard-coded to a macOS-style ~/Library directory on Windows.",
    ],
  },
  {
    projectId: "parchment",
    projectName: "Parchment",
    install: {
      label: "install",
      status: "skipped",
      detail: "No package manager and no build step - static files only.",
    },
    build: {
      label: "build",
      status: "skipped",
      detail: "Nothing to build.",
    },
    run: {
      label: "static server",
      status: "ok",
      detail: "Served from acquisitions/parchment on 127.0.0.1:5175.",
    },
    verify: {
      label: "Browser operations",
      status: "partial",
      detail:
        "Merge, extract, rotate and password-protect passed in a real headless Edge session. Ten other tools remain unexercised.",
    },
    notes: [
      "Best reference for APOS browser-side processing, but libraries load from public CDNs rather than being vendored.",
      "GoatCounter analytics is present upstream; the APOS static server blocks it with CSP.",
    ],
  },
  {
    projectId: "pdf-toolkit",
    projectName: "PDF Toolkit",
    install: {
      label: "go mod download",
      status: "ok",
      detail: "8 modules resolved with a portable Go 1.27.4 toolchain.",
    },
    build: {
      label: "go build",
      status: "ok",
      detail: "Single 20.9 MB binary with pdfcpu embedded.",
    },
    run: {
      label: "pdf-toolkit -port 5177",
      status: "ok",
      detail: "Loopback UI server on 127.0.0.1:5177.",
    },
    verify: {
      label: "Engine operations",
      status: "ok",
      detail:
        "Merge, split, rotate, compress and protect exercised through the JSON API.",
    },
    notes: [
      "The binary auto-exits after 30 minutes of inactivity.",
      "SECUREXE_HOSTED=1 suppresses the automatic Chromium window.",
    ],
  },
];

export const buildSummary = {
  installed: projectBuilds.filter((p) => p.install.status === "ok").length,
  built: projectBuilds.filter((p) => p.build.status === "ok").length,
  running: projectBuilds.filter((p) => p.run.status === "ok").length,
  verified: projectBuilds.filter((p) => p.verify.status === "ok").length,
  blocked: projectBuilds.filter(
    (p) => p.verify.status === "blocked" || p.verify.status === "failed",
  ).length,
};
