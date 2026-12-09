/**
 * Acquired open-source projects.
 *
 * These are independent upstream repositories, cloned under `acquisitions/`.
 * They are NOT part of the APOS product and are not rebranded. APOS keeps
 * their Git history, LICENSE and attribution intact.
 */

export type ProjectId =
  | "offpdf"
  | "s-pdf"
  | "pdf-master"
  | "parchment"
  | "pdf-toolkit";

export type LicenseStatus = "permissive" | "review-required" | "restricted";

export interface AcquiredProject {
  id: ProjectId;
  name: string;
  repoUrl: string;
  directory: string;
  purpose: string;
  stack: string[];
  license: string;
  licenseStatus: LicenseStatus;
  /** Dependencies that need a licensing decision before distribution. */
  licenseFlags: string[];
  /** Local dev URL, when the project can run on this machine. */
  url: string | null;
  port: number | null;
  /** How the project is expected to run. */
  runMode: "web" | "static" | "native" | "server";
  /** Prerequisites that may be missing on a given machine. */
  prerequisites: string[];
  /** Honest note about what works locally. */
  localNote: string;
  /** Upstream tool count observed in source, for the inventory. */
  toolCount: number;
  entryPoints: { label: string; path: string }[];
}

export const acquiredProjects: AcquiredProject[] = [
  {
    id: "offpdf",
    name: "OffPDF",
    repoUrl: "https://github.com/McanKul/offpdf.git",
    directory: "acquisitions/offpdf",
    purpose:
      "Offline-first desktop PDF utility: merge, split, organize, edit, OCR, office conversion, compression, repair, security and page layout.",
    stack: ["Tauri 2", "Rust", "React 18", "TypeScript", "Vite", "PDF.js", "lopdf"],
    license: "MIT",
    licenseStatus: "permissive",
    licenseFlags: [
      "Rust crate licences are not audited: the Rust toolchain is not installed, so cargo-license cannot run. 596 Cargo.lock entries remain unaudited.",
    ],
    url: "http://127.0.0.1:1420",
    port: 1420,
    runMode: "native",
    prerequisites: ["Rust toolchain (cargo)", "WebView2 (Windows)"],
    localNote:
      "The React frontend runs in a browser, but every PDF operation is a Tauri IPC command implemented in Rust. Without the Rust toolchain the desktop app cannot be built, so tools are not executable here.",
    toolCount: 23,
    entryPoints: [
      { label: "Frontend entry", path: "src/main.tsx" },
      { label: "Tool registry", path: "src/lib/tools.ts" },
      { label: "Rust commands", path: "src-tauri/src" },
      { label: "Tauri config", path: "src-tauri/tauri.conf.json" },
    ],
  },
  {
    id: "s-pdf",
    name: "S-PDF",
    repoUrl: "https://github.com/KibouAkari/S-PDF.git",
    directory: "acquisitions/s-pdf",
    purpose:
      "Self-hosted PDF platform with a React web app, an Express API and a Python conversion service.",
    stack: ["React 19", "TypeScript", "Vite", "Tailwind 4", "Express 5", "FastAPI", "pdf-lib", "PDF.js"],
    license: "MIT",
    licenseStatus: "review-required",
    licenseFlags: [
      "PyMuPDF (services/converter) is AGPL-3.0 - not distributable inside APOS without a commercial licence or an AGPL-compatible release.",
      "pdf2docx depends on PyMuPDF and inherits the same restriction.",
    ],
    url: "http://127.0.0.1:5174",
    port: 5174,
    runMode: "web",
    prerequisites: ["Node.js 20+", "Python 3.10+ (converter only)"],
    localNote:
      "Web app and Express API run locally. The Python converter service is optional and only needed for Office conversion.",
    toolCount: 12,
    entryPoints: [
      { label: "Web entry", path: "apps/web/src/main.tsx" },
      { label: "API entry", path: "apps/api/src/index.ts" },
      { label: "Converter entry", path: "services/converter/main.py" },
      { label: "API routes", path: "apps/api/src/routes" },
    ],
  },
  {
    id: "pdf-master",
    name: "PDF Master",
    repoUrl: "https://github.com/theamir29/pdf-master.git",
    directory: "acquisitions/pdf-master",
    purpose:
      "Local FastAPI + static UI PDF workbench: OCR, Office conversion, encryption, signatures, redaction and document operations.",
    stack: ["Python 3", "FastAPI", "Uvicorn", "PyMuPDF", "pikepdf", "pdf2docx", "pywebview"],
    license: "MIT",
    licenseStatus: "review-required",
    licenseFlags: [
      "PyMuPDF is AGPL-3.0 (or commercial). Core processing engine of this project.",
      "pymupdf4llm, pdf2docx and ocrmypdf build on PyMuPDF / AGPL components.",
      "ocrmypdf requires a separate Tesseract binary (Apache-2.0) and Ghostscript (AGPL) for some paths.",
    ],
    url: "http://127.0.0.1:5176",
    port: 5176,
    runMode: "server",
    prerequisites: [
      "Python 3.10+",
      "Ghostscript (compress / PDF-A)",
      "Tesseract (OCR only)",
      "LibreOffice (Office conversion only)",
    ],
    localNote:
      "Runs as a local FastAPI server with its own static UI. 20 document operations were exercised. Ghostscript, Tesseract and LibreOffice are missing, so compress, OCR and Office conversion are unavailable here.",
    toolCount: 30,
    entryPoints: [
      { label: "API entry", path: "app/main.py" },
      { label: "Operations", path: "app/ops.py" },
      { label: "Desktop shell", path: "desktop.py" },
      { label: "UI", path: "static/index.html" },
    ],
  },
  {
    id: "parchment",
    name: "Parchment",
    repoUrl: "https://github.com/dannycranmer/parchment.git",
    directory: "acquisitions/parchment",
    purpose:
      "Browser-local PDF tools built on PDF.js and pdf-lib. No server, no upload, no build step.",
    stack: ["HTML", "CSS", "JavaScript", "pdf-lib", "PDF.js", "JSZip"],
    license: "MIT",
    licenseStatus: "review-required",
    licenseFlags: [
      "Core libraries are not vendored: pdf-lib, PDF.js and JSZip load from cdnjs/unpkg at runtime.",
      "Every page includes a GoatCounter analytics beacon (parchpdf.goatcounter.com). APOS's local static server blocks it with CSP.",
      "Four AI pages download Tesseract/Xenova models from third-party CDNs; they are not treated as APOS tools.",
    ],
    url: "http://127.0.0.1:5175",
    port: 5175,
    runMode: "static",
    prerequisites: [
      "Any static file server",
      "Internet access for CDN libraries (or a local mirror, not yet created)",
    ],
    localNote:
      "Client-side document processing is real, but the page depends on public CDNs and ships a GoatCounter beacon. APOS blocks analytics at the server; CDN access is still required in this Phase 1 setup.",
    toolCount: 16,
    entryPoints: [
      { label: "Landing page", path: "index.html" },
      { label: "Shared logic", path: "js/common.js" },
      { label: "Tool pages", path: "*.html" },
      { label: "AI pages", path: "ai-*.html" },
    ],
  },
  {
    id: "pdf-toolkit",
    name: "PDF Toolkit",
    repoUrl: "https://github.com/DavidMarsanic/pdf-toolkit.git",
    directory: "acquisitions/pdf-toolkit",
    purpose:
      "Single-binary local PDF tool: merge, split, reorder, rotate, compress and password-protect using pdfcpu.",
    stack: ["Go", "pdfcpu", "net/http", "Vanilla JS UI"],
    license: "MIT",
    licenseStatus: "permissive",
    licenseFlags: [],
    url: "http://127.0.0.1:5177",
    port: 5177,
    runMode: "native",
    prerequisites: ["Go 1.25+", "A Chromium-based browser for the app window"],
    localNote:
      "Compiles to one binary with pdfcpu embedded. The UI is served on loopback and opened in a Chromium app window.",
    toolCount: 6,
    entryPoints: [
      { label: "CLI entry", path: "cmd/pdf-toolkit/main.go" },
      { label: "Engine", path: "internal/engine/engine.go" },
      { label: "HTTP server", path: "internal/server/server.go" },
      { label: "UI", path: "web/static/index.html" },
    ],
  },
];

export const projectById = new Map(
  acquiredProjects.map((project) => [project.id, project]),
);
