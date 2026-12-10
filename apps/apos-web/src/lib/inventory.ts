/**
 * Repository inventory data.
 *
 * Every entry was read from the cloned source. "Working" is only claimed when
 * the operation was actually exercised locally - see the PDF functionality
 * test report in docs/.
 */

export interface InventoryTool {
  name: string;
  source: string;
  engine: string;
  input: string;
  output: string;
  mode: "browser" | "server" | "native";
  status: "verified" | "runs-unverified" | "blocked" | "needs-binary";
  note?: string;
}

export interface ProjectInventory {
  projectId: string;
  projectName: string;
  languages: string[];
  packageManager: string;
  entryPoints: { label: string; path: string }[];
  externalBinaries: string[];
  envVars: string[];
  storage: string;
  telemetry: string;
  tools: InventoryTool[];
}

export const inventories: ProjectInventory[] = [
  {
    projectId: "offpdf",
    projectName: "OffPDF",
    languages: ["TypeScript", "Rust", "CSS"],
    packageManager: "npm (package-lock.json)",
    entryPoints: [
      { label: "Frontend", path: "src/main.tsx" },
      { label: "Router / shell", path: "src/App.tsx" },
      { label: "Tool registry", path: "src/lib/tools.ts" },
      { label: "Tauri commands", path: "src-tauri/src/lib.rs" },
    ],
    externalBinaries: ["Rust 1.85+ (build only)", "WebView2 runtime (Windows)"],
    envVars: ["TAURI_DEV_HOST", "TAURI_ENV_*", "VITE_*"],
    storage: "Local filesystem only, via Tauri dialog + fs commands. No network.",
    telemetry: "None found in source.",
    tools: [
      { name: "Merge PDFs", source: "src/features/merge", engine: "Rust (lopdf)", input: "PDF", output: "PDF", mode: "native", status: "blocked", note: "Needs Rust build" },
      { name: "Split PDF", source: "src/features/split", engine: "Rust (lopdf)", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Organize pages", source: "src/features/reorder", engine: "Rust (lopdf)", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Page numbers", source: "src/features/page-numbers", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Watermark", source: "src/features/watermark", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Crop pages", source: "src/features/crop", engine: "Rust (lopdf)", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Stamp / Sign", source: "src/features/stamp", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Edit PDF", source: "src/features/edit-pdf", engine: "Rust + PDF.js", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Poster / tile print", source: "src/features/poster", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "N-up / Booklet", source: "src/features/nup", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Compare", source: "src/features/compare", engine: "Rust + PDF.js", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Compress", source: "src/features/compress", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Repair", source: "src/features/repair", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Protect", source: "src/features/protect", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Unlock", source: "src/features/unlock", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "OCR", source: "src/features/ocr", engine: "Rust + OCR engine", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Images to PDF", source: "src/features/images", engine: "Rust (image crate)", input: "Images", output: "PDF", mode: "native", status: "blocked" },
      { name: "Office to PDF", source: "src/features/office", engine: "Rust + LibreOffice", input: "Office", output: "PDF", mode: "native", status: "blocked" },
      { name: "PDF to Office", source: "src/features/office", engine: "Rust + LibreOffice", input: "PDF", output: "Office", mode: "native", status: "blocked" },
      { name: "Text export", source: "src/features/text-export", engine: "PDF.js", input: "PDF", output: "TXT", mode: "native", status: "blocked" },
      { name: "Metadata", source: "src/features/metadata", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "PDF/A", source: "src/features/pdfa", engine: "Rust", input: "PDF", output: "PDF", mode: "native", status: "blocked" },
      { name: "Blank page", source: "src/features/blank", engine: "Rust", input: "—", output: "PDF", mode: "native", status: "blocked" },
    ],
  },
  {
    projectId: "s-pdf",
    projectName: "S-PDF",
    languages: ["TypeScript", "Python", "CSS"],
    packageManager: "npm workspaces (package-lock.json)",
    entryPoints: [
      { label: "Web app", path: "apps/web/src/main.tsx" },
      { label: "Express API", path: "apps/api/src/index.ts" },
      { label: "Converter", path: "services/converter/main.py" },
      { label: "API routes", path: "apps/api/src/routes" },
    ],
    externalBinaries: ["LibreOffice (Word to PDF)", "Tesseract (not used)"],
    envVars: ["PORT", "CONVERTER_URL", "CORS_ORIGIN", "MAX_FILE_SIZE_MB", "MAX_FILES"],
    storage: "In-memory job handling + OS temp directories; multer memory/disk uploads.",
    telemetry: "None found in source.",
    tools: [
      { name: "Organize / merge", source: "apps/api/src/routes/organize.ts", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Split", source: "apps/api/src/routes/organize.ts", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Watermark", source: "apps/api/src/routes/enhance.ts", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Page numbers", source: "apps/api/src/routes/enhance.ts", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Images to PDF", source: "apps/api/src/routes/utility.ts", engine: "pdf-lib", input: "Images", output: "PDF", mode: "server", status: "verified" },
      { name: "PDF info", source: "apps/api/src/routes/utility.ts", engine: "pdf-lib", input: "PDF", output: "JSON", mode: "server", status: "verified" },
      { name: "Read content", source: "apps/api/src/routes/edit.ts", engine: "PDF.js", input: "PDF", output: "JSON", mode: "server", status: "verified" },
      { name: "Edit", source: "apps/api/src/routes/edit.ts", engine: "pdf-lib + fabric", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "PDF to Word", source: "services/converter/main.py", engine: "pdf2docx + PyMuPDF", input: "PDF", output: "DOCX", mode: "server", status: "verified", note: "Works locally; AGPL PyMuPDF. Research use only." },
      { name: "Word to PDF", source: "services/converter/main.py", engine: "LibreOffice", input: "DOCX", output: "PDF", mode: "server", status: "needs-binary", note: "LibreOffice not installed; HTTP 503." },
      { name: "PDF to images", source: "services/converter/main.py", engine: "PyMuPDF", input: "PDF", output: "PNG/ZIP", mode: "server", status: "verified", note: "Works locally; AGPL PyMuPDF." },
      { name: "Compress", source: "services/converter/main.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified", note: "Works locally; AGPL PyMuPDF." },
    ],
  },
  {
    projectId: "pdf-master",
    projectName: "PDF Master",
    languages: ["Python", "JavaScript", "CSS"],
    packageManager: "pip (requirements.txt)",
    entryPoints: [
      { label: "FastAPI app", path: "app/main.py" },
      { label: "Operations", path: "app/ops.py" },
      { label: "Desktop shell", path: "desktop.py" },
      { label: "UI", path: "static/index.html" },
    ],
    externalBinaries: ["Tesseract (OCR - missing)", "LibreOffice (Office conversion - missing)", "Ghostscript (compress / PDF/A - missing)"],
    envVars: ["None required - settings stored in a local JSON file"],
    storage: "Hard-coded macOS-style path on every platform: ~/Library/Caches/PDF Master/uploads, cleaned at startup when older than 24h.",
    telemetry: "None found in source. All API calls are same-origin.",
    tools: [
      { name: "Merge", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Split", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Remove pages", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Organize", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Compress", source: "app/ops.py", engine: "Ghostscript", input: "PDF", output: "PDF", mode: "server", status: "needs-binary", note: "Ghostscript missing; HTTP 422." },
      { name: "Repair", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "OCR", source: "app/ops.py", engine: "ocrmypdf + Tesseract", input: "PDF", output: "PDF", mode: "server", status: "needs-binary", note: "Tesseract/ocrmypdf missing." },
      { name: "Images to PDF", source: "app/ops.py", engine: "img2pdf + Pillow", input: "Images", output: "PDF", mode: "server", status: "verified" },
      { name: "Office to PDF", source: "app/ops.py", engine: "LibreOffice", input: "Office", output: "PDF", mode: "server", status: "needs-binary", note: "LibreOffice missing." },
      { name: "HTML to PDF", source: "app/ops.py", engine: "LibreOffice", input: "HTML", output: "PDF", mode: "server", status: "needs-binary", note: "LibreOffice missing; URL fetch also disabled by policy." },
      { name: "PDF to images", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "JPG/ZIP", mode: "server", status: "verified" },
      { name: "Extract images", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "Images", mode: "server", status: "runs-unverified", note: "Fixture has no embedded images; endpoint not exercised." },
      { name: "PDF to Word", source: "app/ops.py", engine: "pdf2docx", input: "PDF", output: "DOCX", mode: "server", status: "verified" },
      { name: "PDF to text", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "TXT", mode: "server", status: "verified" },
      { name: "PDF to PPTX", source: "app/ops.py", engine: "python-pptx", input: "PDF", output: "PPTX", mode: "server", status: "verified" },
      { name: "PDF to Excel", source: "app/ops.py", engine: "pdfplumber + openpyxl", input: "PDF", output: "XLSX", mode: "server", status: "verified" },
      { name: "PDF to Markdown", source: "app/ops.py", engine: "pymupdf4llm", input: "PDF", output: "MD", mode: "server", status: "verified" },
      { name: "PDF/A", source: "app/ops.py", engine: "Ghostscript", input: "PDF", output: "PDF", mode: "server", status: "needs-binary", note: "Ghostscript missing." },
      { name: "Rotate", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Page numbers", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Watermark", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Crop", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "runs-unverified", note: "Requires an interactive crop rectangle; not exercised." },
      { name: "Edit PDF", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "runs-unverified", note: "Interactive editor; not exercised." },
      { name: "Metadata", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Protect", source: "app/ops.py", engine: "pikepdf", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Unlock", source: "app/ops.py", engine: "pikepdf", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Sign", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "runs-unverified", note: "Requires a drawn/uploaded signature asset; not exercised." },
      { name: "Redact", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "runs-unverified", note: "Requires interactive redaction selections; not exercised." },
      { name: "Compare", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
      { name: "Flatten", source: "app/ops.py", engine: "PyMuPDF", input: "PDF", output: "PDF", mode: "server", status: "verified" },
    ],
  },
  {
    projectId: "parchment",
    projectName: "Parchment",
    languages: ["HTML", "CSS", "JavaScript"],
    packageManager: "none (static site; libraries load from public CDNs)",
    entryPoints: [
      { label: "Landing", path: "index.html" },
      { label: "Shared logic", path: "js/common.js" },
      { label: "Tool pages", path: "*.html" },
      { label: "AI pages", path: "ai-*.html" },
    ],
    externalBinaries: [
      "Internet access to cdnjs.cloudflare.com (PDF.js, JSZip)",
      "Internet access to unpkg.com (pdf-lib)",
      "AI pages additionally download Tesseract/Xenova models from CDNs",
    ],
    envVars: [],
    storage: "Browser memory only for documents. GoatCounter analytics and CDN assets make third-party requests; APOS's static server blocks the analytics beacon with CSP.",
    telemetry: "GoatCounter beacon in every page (https://parchpdf.goatcounter.com/count); blocked by the APOS local static-server CSP. 4 AI pages expose external model downloads.",
    tools: [
      { name: "Merge", source: "merge.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "verified" },
      { name: "Split / extract", source: "split.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "verified" },
      { name: "Rotate", source: "rotate.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "verified" },
      { name: "Protect", source: "protect.html", engine: "custom RC4-128 (pdf-lib)", input: "PDF", output: "PDF", mode: "browser", status: "verified", note: "Legacy RC4-128; cryptographically weak by current standards." },
      { name: "Compress", source: "compress.html", engine: "pdf-lib + PDF.js", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified", note: "Lossless cleanup + image re-encode; text, links and forms stay intact." },
      { name: "Reorder", source: "reorder.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "Image to PDF", source: "image-to-pdf.html", engine: "pdf-lib", input: "Images", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "PDF to image", source: "pdf-to-image.html", engine: "PDF.js + JSZip", input: "PDF", output: "PNG/JPEG", mode: "browser", status: "runs-unverified" },
      { name: "Watermark", source: "watermark.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "Page numbers", source: "page-numbers.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "Extract pages", source: "extract.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "Sign", source: "sign.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "Flatten", source: "flatten.html", engine: "pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "PDF to text", source: "pdf-to-text.html", engine: "PDF.js", input: "PDF", output: "TXT", mode: "browser", status: "runs-unverified" },
      { name: "Image overlay", source: "overlay.html", engine: "pdf-lib + PDF.js", input: "PDF + image", output: "PDF", mode: "browser", status: "runs-unverified" },
      { name: "Unlock", source: "unlock.html", engine: "PDF.js (rasterize) + pdf-lib", input: "PDF", output: "PDF", mode: "browser", status: "runs-unverified", note: "Re-renders pages as images; text, links and forms are lost." },
    ],
  },
  {
    projectId: "pdf-toolkit",
    projectName: "PDF Toolkit",
    languages: ["Go", "JavaScript", "CSS"],
    packageManager: "Go modules (go.mod)",
    entryPoints: [
      { label: "CLI", path: "cmd/pdf-toolkit/main.go" },
      { label: "Engine", path: "internal/engine/engine.go" },
      { label: "Server", path: "internal/server/server.go" },
      { label: "UI", path: "web/static/index.html" },
    ],
    externalBinaries: ["Chromium-based browser (app window)"],
    envVars: ["SECUREXE_HOSTED (suppresses auto-opening a browser window)"],
    storage: "Outputs written to the user's Downloads folder; uploads streamed to temp files.",
    telemetry: "None found in source.",
    tools: [
      { name: "Merge", source: "internal/engine/engine.go", engine: "pdfcpu", input: "PDF", output: "PDF", mode: "native", status: "verified" },
      { name: "Split", source: "internal/engine/engine.go", engine: "pdfcpu", input: "PDF", output: "PDF", mode: "native", status: "verified" },
      { name: "Reorder", source: "internal/engine/engine.go", engine: "pdfcpu", input: "PDF", output: "PDF", mode: "native", status: "verified" },
      { name: "Rotate", source: "internal/engine/engine.go", engine: "pdfcpu", input: "PDF", output: "PDF", mode: "native", status: "verified" },
      { name: "Compress", source: "internal/engine/engine.go", engine: "pdfcpu", input: "PDF", output: "PDF", mode: "native", status: "verified" },
      { name: "Protect", source: "internal/engine/engine.go", engine: "pdfcpu", input: "PDF", output: "PDF", mode: "native", status: "verified" },
    ],
  },
];

export const inventoryById = new Map(
  inventories.map((inventory) => [inventory.projectId, inventory]),
);

export const inventoryTotals = {
  tools: inventories.reduce((sum, item) => sum + item.tools.length, 0),
  verified: inventories.reduce(
    (sum, item) =>
      sum + item.tools.filter((tool) => tool.status === "verified").length,
    0,
  ),
  blocked: inventories.reduce(
    (sum, item) =>
      sum + item.tools.filter((tool) => tool.status === "blocked").length,
    0,
  ),
};
