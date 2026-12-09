#!/usr/bin/env node
/**
 * APOS Phase 1 environment verification.
 *
 * Checks the five acquired repositories, their installs, the live development
 * URLs, the APOS API, and the presence of the required reports. It does not
 * pretend a stopped service is running: every HTTP check is a real request.
 *
 * Usage: npm run verify
 */

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const REPORT = path.join(ROOT, "docs", "verification", "verify-results.json");

const results = [];
let currentGroup = "";

function group(name) {
  currentGroup = name;
  console.log(`\n${name}`);
}

function pass(name, detail) {
  results.push({ group: currentGroup, name, status: "pass", detail });
  console.log(`  [PASS] ${name} - ${detail}`);
}

function fail(name, detail) {
  results.push({ group: currentGroup, name, status: "fail", detail });
  console.log(`  [FAIL] ${name} - ${detail}`);
}

function skip(name, detail) {
  results.push({ group: currentGroup, name, status: "skip", detail });
  console.log(`  [SKIP] ${name} - ${detail}`);
}

function check(name, condition, detail) {
  if (condition) pass(name, detail);
  else fail(name, detail);
}

function git(dir, args) {
  return execFileSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function fileSize(file) {
  try {
    return statSync(file).size;
  } catch {
    return 0;
  }
}

async function get(url, timeout = 8000) {
  const started = Date.now();
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeout),
    redirect: "manual",
  });
  return { response, ms: Date.now() - started };
}

const repos = [
  {
    id: "offpdf",
    name: "OffPDF",
    url: "https://github.com/McanKul/offpdf.git",
    install: "node_modules",
  },
  {
    id: "s-pdf",
    name: "S-PDF",
    url: "https://github.com/KibouAkari/S-PDF.git",
    install: "node_modules",
  },
  {
    id: "pdf-master",
    name: "PDF Master",
    url: "https://github.com/theamir29/pdf-master.git",
    install: ".venv",
  },
  {
    id: "parchment",
    name: "Parchment",
    url: "https://github.com/dannycranmer/parchment.git",
    install: null,
  },
  {
    id: "pdf-toolkit",
    name: "PDF Toolkit",
    url: "https://github.com/DavidMarsanic/pdf-toolkit.git",
    install: "bin/pdf-toolkit.exe",
  },
];

const services = [
  ["APOS web", "http://127.0.0.1:5173/"],
  ["APOS API", "http://127.0.0.1:8000/api/health"],
  ["S-PDF web", "http://127.0.0.1:5174/"],
  ["S-PDF API", "http://127.0.0.1:4000/health"],
  ["S-PDF converter", "http://127.0.0.1:8001/health"],
  ["Parchment", "http://127.0.0.1:5175/"],
  ["PDF Master", "http://127.0.0.1:5176/"],
  ["PDF Toolkit", "http://127.0.0.1:5177/"],
  ["OffPDF frontend", "http://127.0.0.1:1420/"],
];

const requiredDocs = [
  "PHASE_1_ACQUISITION_REPORT.md",
  "REPOSITORY_INVENTORY.md",
  "LICENSE_AUDIT.md",
  "DEPENDENCY_AUDIT.md",
  "LOCAL_SETUP_GUIDE.md",
  "DEVELOPMENT_COMMANDS.md",
  "ARCHITECTURE_OVERVIEW.md",
  "RESPONSIVE_TEST_REPORT.md",
  "PDF_FUNCTIONALITY_TEST_REPORT.md",
  "PHASE_1_COMPLETION_REPORT.md",
  "PHASE_2_TOOL_INTELLIGENCE_REPORT.md",
  "APOS_43_TOOL_SOURCE_MAPPING.md",
  "PDF_TOOLKIT_ENGINE_ANALYSIS.md",
  "PARCHMENT_BROWSER_ENGINE_ANALYSIS.md",
  "OFFPDF_RUST_ENGINE_ANALYSIS.md",
  "AGPL_DEPENDENCY_IMPACT_REPORT.md",
  "LICENSE_COMPATIBILITY_MATRIX.md",
  "PROCESSING_ENGINE_COMPARISON.md",
  "APOS_NATIVE_ARCHITECTURE_PROPOSAL.md",
  "APOS_INTEGRATION_ROADMAP.md",
  "PHASE_2_COMPLETION_REPORT.md",
  "PHASE_3_IMPLEMENTATION_REPORT.md",
  "APOS_NATIVE_ENGINE_DOCUMENTATION.md",
  "APOS_ENGINE_ADAPTER_REFERENCE.md",
  "APOS_FIRST_SIX_TOOLS_REPORT.md",
  "APOS_PDF_SECURITY_REPORT.md",
  "APOS_PERFORMANCE_REPORT.md",
  "APOS_PHASE_3_TEST_REPORT.md",
  "APOS_RESPONSIVE_VERIFICATION.md",
  "PHASE_3_COMPLETION_REPORT.md",
  "PHASE_4_IMPLEMENTATION_REPORT.md",
  "PDF_TO_WORD_ENGINE.md",
  "PDF_TO_EXCEL_ENGINE.md",
  "PDF_TO_POWERPOINT_ENGINE.md",
  "PDF_IMAGE_CONVERSION_ENGINE.md",
  "OFFICE_TO_PDF_ENGINE.md",
  "MARKDOWN_TO_PDF_ENGINE.md",
  "CONVERSION_LICENSE_AUDIT.md",
  "CONVERSION_SECURITY_REPORT.md",
  "CONVERSION_TEST_REPORT.md",
  "CONVERSION_RESPONSIVE_REPORT.md",
  "PHASE_4_COMPLETION_REPORT.md",
  "PHASE_5_IMPLEMENTATION_REPORT.md",
  "PDF_TEXT_EDITOR_ENGINE.md",
  "PDF_WATERMARK_ENGINE.md",
  "PDF_PAGE_NUMBERING_ENGINE.md",
  "PDF_PAGE_REORDER_ENGINE.md",
  "PDF_NUP_LAYOUT_ENGINE.md",
  "PDF_CROP_ENGINE.md",
  "PDF_EDITOR_SECURITY_REPORT.md",
  "PDF_EDITOR_PERFORMANCE_REPORT.md",
  "PHASE_5_TEST_REPORT.md",
  "PHASE_5_RESPONSIVE_REPORT.md",
  "PHASE_5_COMPLETION_REPORT.md",
  "PHASE_6_IMPLEMENTATION_REPORT.md",
  "PDF_PROTECTION_ENGINE.md",
  "PDF_UNLOCK_ENGINE.md",
  "PDF_DIGITAL_SIGNATURE_ENGINE.md",
  "PDF_REPAIR_ENGINE.md",
  "PDF_OPTIMIZATION_ENGINE.md",
  "PDF_FLATTEN_ENGINE.md",
  "OCR_ENGINE_ARCHITECTURE.md",
  "OCR_LANGUAGE_AND_LICENSE_AUDIT.md",
  "PHASE_6_SECURITY_REPORT.md",
  "PHASE_6_PERFORMANCE_REPORT.md",
  "PHASE_6_TEST_REPORT.md",
  "PHASE_6_RESPONSIVE_REPORT.md",
  "PHASE_6_COMPLETION_REPORT.md",
  "PHASE_7_PRE_IMPLEMENTATION_AUDIT.md",
  "PHASE_7_TOOL_INVENTORY.md",
  "IMAGE_STUDIO_IMPLEMENTATION_REPORT.md",
  "DOCUMENT_STUDIO_IMPLEMENTATION_REPORT.md",
  "SPREADSHEET_STUDIO_IMPLEMENTATION_REPORT.md",
  "PRESENTATION_STUDIO_IMPLEMENTATION_REPORT.md",
  "PHASE_7_DEPENDENCY_AND_LICENSE_AUDIT.md",
  "PHASE_7_SECURITY_REPORT.md",
  "PHASE_7_PERFORMANCE_REPORT.md",
  "PHASE_7_TEST_REPORT.md",
  "PHASE_7_RESPONSIVE_REPORT.md",
  "PHASE_7_COMPLETION_REPORT.md",
  "PHASE_8_PRE_IMPLEMENTATION_AUDIT.md",
  "PHASE_8_TOOL_INVENTORY.md",
  "AI_STUDIO_IMPLEMENTATION_REPORT.md",
  "AUTOMATION_STUDIO_IMPLEMENTATION_REPORT.md",
  "UTILITY_STUDIO_IMPLEMENTATION_REPORT.md",
  "DEVELOPER_STUDIO_IMPLEMENTATION_REPORT.md",
  "PHASE_8_DEPENDENCY_AND_LICENSE_AUDIT.md",
  "PHASE_8_PRIVACY_AND_SECURITY_REPORT.md",
  "PHASE_8_PERFORMANCE_REPORT.md",
  "PHASE_8_TEST_REPORT.md",
  "PHASE_8_RESPONSIVE_REPORT.md",
  "PHASE_8_COMPLETION_REPORT.md",
  "PHASE_9_PRE_AUDIT_INVENTORY.md",
  "PHASE_9_TOOL_BY_TOOL_QA_REPORT.md",
  "PHASE_9_SECURITY_AUDIT_REPORT.md",
  "PHASE_9_PRIVACY_AND_NETWORK_AUDIT.md",
  "PHASE_9_DEPENDENCY_AND_LICENSE_AUDIT.md",
  "PHASE_9_PERFORMANCE_AND_STRESS_REPORT.md",
  "PHASE_9_RESPONSIVE_AND_ACCESSIBILITY_REPORT.md",
  "PHASE_9_DATA_INTEGRITY_REPORT.md",
  "PHASE_9_BUG_REMEDIATION_LOG.md",
  "PHASE_9_SKIPPED_TEST_REGISTER.md",
  "PHASE_9_PRODUCTION_READINESS_GAP_ANALYSIS.md",
  "PHASE_9_TEST_REPORT.md",
  "PHASE_9_COMPLETION_REPORT.md",
  "PHASE_10_PRE_DEPLOYMENT_AUDIT.md",
  "PHASE_10_PRODUCTION_ARCHITECTURE.md",
  "PHASE_10_INFRASTRUCTURE_CONFIGURATION.md",
  "PHASE_10_TLS_AND_SECURITY_HEADERS.md",
  "PHASE_10_API_AND_BACKEND_HARDENING.md",
  "PHASE_10_STORAGE_AND_RETENTION_POLICY.md",
  "PHASE_10_BACKUP_AND_RECOVERY.md",
  "PHASE_10_DEPLOYMENT_RUNBOOK.md",
  "PHASE_10_ROLLBACK_RUNBOOK.md",
  "PHASE_10_PRODUCTION_TEST_REPORT.md",
  "PHASE_10_MONITORING_AND_OPERATIONS.md",
  "PHASE_10_COMPLETION_REPORT.md",
];

async function main() {
  console.log("APOS Phase 1 verification");

  group("Repositories");
  for (const repo of repos) {
    const dir = path.join(ROOT, "acquisitions", repo.id);
    const exists = existsSync(dir);
    check(`${repo.name}: clone exists`, exists, exists ? "acquisitions/" + repo.id : "missing clone");
    if (!exists) continue;

    check(`${repo.name}: Git history preserved`, existsSync(path.join(dir, ".git")), ".git directory present");
    try {
      const remote = git(dir, ["remote", "get-url", "origin"]);
      check(`${repo.name}: origin URL`, remote.replace(/\.git$/, "") === repo.url.replace(/\.git$/, ""), remote);
      const head = git(dir, ["log", "-1", "--format=%h %ad %s", "--date=short"]);
      pass(`${repo.name}: HEAD recorded`, head);
    } catch (error) {
      fail(`${repo.name}: Git metadata`, error.message);
    }

    const license = readdirSync(dir).find((name) => /^LICENSE/i.test(name));
    check(`${repo.name}: LICENSE preserved`, Boolean(license), license ?? "missing");
    const readme = readdirSync(dir).find((name) => /^README/i.test(name));
    check(`${repo.name}: README preserved`, Boolean(readme), readme ?? "missing");

    const trackedDiff = (() => {
      try {
        return git(dir, ["diff", "--quiet"]) === "" && git(dir, ["diff", "--cached", "--quiet"]) === "";
      } catch (error) {
        // `git diff --quiet` exits 1 when content differs; execFileSync throws.
        return error?.status === 0;
      }
    })();
    check(
      `${repo.name}: tracked source unchanged`,
      trackedDiff,
      trackedDiff ? "no content diff against HEAD" : "tracked content differs from HEAD",
    );

    if (repo.install) {
      const installPath = path.join(dir, repo.install);
      check(`${repo.name}: dependencies installed`, existsSync(installPath), repo.install);
    } else {
      skip(`${repo.name}: dependencies installed`, "no package manager; static files only");
    }
  }

  group("Live services");
  for (const [name, url] of services) {
    try {
      const { response, ms } = await get(url);
      check(`${name}: HTTP reachable`, response.status < 500, `${response.status} in ${ms} ms`);
    } catch (error) {
      fail(`${name}: HTTP reachable`, error.message);
    }
  }

  group("APOS API and status");
  try {
    const health = await get("http://127.0.0.1:8000/api/health");
    const payload = await health.response.json();
    check("APOS API health", health.response.ok && payload.status === "ok", JSON.stringify(payload));
  } catch (error) {
    fail("APOS API health", error.message);
  }

  try {
    const status = await get("http://127.0.0.1:8000/api/dev/status");
    const payload = await status.response.json();
    check("APOS status registry found", payload.statusFileFound === true, `generatedAt ${payload.generatedAt ?? "none"}`);
    check("APOS launcher heartbeat", payload.launcherRunning === true, String(payload.launcherRunning));
    check("APOS status has 9 processes", Array.isArray(payload.processes) && payload.processes.length === 9, `${payload.processes?.length ?? 0} process(es)`);
    const running = (payload.processes ?? []).filter((item) => item.state === "running").length;
    check("APOS status reports all processes running", running === 9, `${running}/9`);
  } catch (error) {
    fail("APOS status registry", error.message);
  }

  group("APOS product baseline");
  try {
    const toolsSource = readFileSync(path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"), "utf8");
    const studiosSource = readFileSync(path.join(ROOT, "apps", "apos-web", "src", "lib", "studios.ts"), "utf8");
    const toolCount = (toolsSource.match(/studioId: "/g) ?? []).length;
    const studioCount = (studiosSource.match(/^    id: "/gm) ?? []).length;
    const availableCount = (toolsSource.match(/status: "available"/g) ?? []).length;
    const conditionalCount = (toolsSource.match(/status: "conditional"/g) ?? []).length;
    const plannedCount = (toolsSource.match(/status: "planned"/g) ?? []).length;
    check("43 APOS tools in directory", toolCount === 43, `${toolCount} tool entries`);
    check("15 APOS studios in directory", studioCount === 15, `${studioCount} studio entries`);
    check(
      "Forty tested APOS tools are available",
      availableCount === 40,
      `${availableCount} available / ${conditionalCount} conditional / ${plannedCount} planned`,
    );
    check(
      "Office to PDF remains conditional",
      conditionalCount === 1,
      "LibreOffice is absent; the tool is not marked available",
    );
    check(
      "Tool availability total is consistent",
      availableCount + conditionalCount + plannedCount === 43,
      "40 available + 1 conditional + 2 planned",
    );
  } catch (error) {
    fail("APOS product baseline", error.message);
  }

  group("Reports");
  for (const doc of requiredDocs) {
    const file = path.join(ROOT, "docs", doc);
    check(`${doc}`, existsSync(file) && fileSize(file) > 100, existsSync(file) ? `${fileSize(file)} bytes` : "missing");
  }
  for (const file of [
    "docs/REPOSITORY_INVENTORY.md",
    "docs/licenses/parchment-vendored.md",
    "docs/licenses/pdf-toolkit-go.md",
    "docs/licenses/offpdf-rust.md",
    "docs/licenses/offpdf-rust-crates.json",
    "docs/licenses/offpdf-rust-crates.md",
    "docs/verification/upstream-mobile-results.json",
    "docs/verification/phase3-tools-results.json",
    "docs/verification/phase3-security-results.json",
    "docs/verification/phase3-performance.json",
    "docs/verification/phase4-tools-results.json",
    "docs/verification/phase4-security-results.json",
    "docs/verification/phase5-tools-results.json",
    "docs/verification/phase5-security-results.json",
    "docs/verification/phase6-tools-results.json",
    "docs/verification/phase6-performance.json",
    "docs/verification/phase7-tools-results.json",
    "docs/verification/phase7-performance.json",
    "docs/verification/phase8-tools-results.json",
    "docs/verification/phase8-performance.json",
  ]) {
    const full = path.join(ROOT, file);
    check(file, existsSync(full) && fileSize(full) > 100, existsSync(full) ? `${fileSize(full)} bytes` : "missing");
  }

  group("Phase 2 source intelligence");
  try {
    const mapping = readFileSync(path.join(ROOT, "docs", "APOS_43_TOOL_SOURCE_MAPPING.md"), "utf8");
    const rows = (mapping.match(/^\| \d+ \|/gm) ?? []).length;
    check("43 APOS tools mapped to sources", rows === 43, `${rows} mapping rows`);
    const rust = JSON.parse(readFileSync(path.join(ROOT, "docs", "licenses", "offpdf-rust-crates.json"), "utf8"));
    check("OffPDF Cargo.lock audit covers 596 entries", rust.cargoLockEntries === 596, `${rust.cargoLockEntries} entries`);
    check(
      "OffPDF Cargo audit has no unresolved licences",
      rust.missing?.length === 0 && rust.packages?.every((pkg) => pkg.license),
      `${rust.missing?.length ?? "?"} unresolved`,
    );
    check(
      "Phase 8 availability totals forty tools",
      (readFileSync(path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"), "utf8").match(/status: "available"/g) ?? []).length === 40,
      "2 tools remain planned and Office to PDF is conditional",
    );
  } catch (error) {
    fail("Phase 2 source intelligence", error.message);
  }

  group("Phase 3 implementation evidence");
  try {
    const e2e = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase3-tools-results.json"), "utf8"),
    );
    check("Phase 3 end-to-end suite has no failures", e2e.failed === 0, `${e2e.passed}/${e2e.total} passed`);
    const security = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase3-security-results.json"), "utf8"),
    );
    check("Phase 3 security checks have no failures", security.failed === 0, `${security.passed}/${security.total} passed`);
    const performance = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase3-performance.json"), "utf8"),
    );
    check("Phase 3 performance measurements recorded", performance.results?.length === 5, `${performance.results?.length ?? 0} operations`);
    const registry = readFileSync(path.join(ROOT, "apps", "apos-web", "src", "core", "engine", "engine-registry.ts"), "utf8");
    check("Browser engine registered", registry.includes("apos-browser-pdf"), "APOS Browser PDF Engine present");
    check("No server engine enabled by default", !registry.includes('id: "pdfcpu-server"'), "Phase 3 remains browser-local");
  } catch (error) {
    fail("Phase 3 implementation evidence", error.message);
  }

  group("Phase 4 conversion evidence");
  try {
    const e2e = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase4-tools-results.json"), "utf8"),
    );
    check("Phase 4 end-to-end suite has no failures", e2e.failed === 0, `${e2e.passed}/${e2e.total} passed`);
    const security = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase4-security-results.json"), "utf8"),
    );
    check("Phase 4 browser security checks have no failures", security.failed === 0, `${security.passed}/${security.total} passed`);
    const conversionRegistry = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "core", "conversion", "conversion-registry.ts"),
      "utf8",
    );
    for (const target of [
      "pdf-to-word",
      "pdf-to-excel",
      "pdf-to-powerpoint",
      "pdf-to-images",
      "images-to-pdf",
      "office-to-pdf",
      "markdown-to-pdf",
    ]) {
      check(`Conversion engine registered: ${target}`, conversionRegistry.includes(`target: "${target}"`), "manifest present");
    }
    const requirements = readFileSync(path.join(ROOT, "apps", "apos-api", "requirements.txt"), "utf8");
    for (const dependency of ["pypdf==", "pdfplumber==", "python-docx==", "openpyxl==", "python-pptx==", "Pillow=="]) {
      check(`Approved Python dependency: ${dependency}`, requirements.includes(dependency), "pinned in requirements.txt");
    }
    const requirementLines = requirements
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trim().startsWith("#"))
      .join("\n");
    check(
      "No prohibited PDF engine in API requirements",
      !/pymupdf|mupdf|pdf2docx|ghostscript|poppler/i.test(requirementLines),
      "PyMuPDF/MuPDF/pdf2docx/Ghostscript/Poppler absent from pinned requirements",
    );
  } catch (error) {
    fail("Phase 4 conversion evidence", error.message);
  }

  group("Phase 5 editor evidence");
  try {
    const e2e = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase5-tools-results.json"), "utf8"),
    );
    check("Phase 5 end-to-end suite has no failures", e2e.failed === 0, `${e2e.passed}/${e2e.total} passed`);
    const security = JSON.parse(
      readFileSync(path.join(ROOT, "docs", "verification", "phase5-security-results.json"), "utf8"),
    );
    check("Phase 5 browser security checks have no failures", security.failed === 0, `${security.passed}/${security.total} passed`);
    const toolsSource = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
      "utf8",
    );
    for (const toolId of [
      "edit-pdf-text",
      "watermark-pdf",
      "page-numbers",
      "reorder-pages",
      "nup-layout",
      "crop-pdf",
    ]) {
      const block = toolsSource.split(`id: "${toolId}"`)[1]?.split("},")[0] ?? "";
      check(`Phase 5 tool available: ${toolId}`, block.includes('status: "available"'), "registry status");
    }
    const processor = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "core", "pdf", "pdf-editor-processor.ts"),
      "utf8",
    );
    for (const operation of ["addTextOverlays", "addWatermark", "addPageNumbers", "reorderPdfPages", "nupPdf", "cropPdf"]) {
      check(`Editor processor implemented: ${operation}`, processor.includes(`export async function ${operation}`), "pdf-lib implementation present");
    }
    const worker = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "core", "workers", "pdf.worker.ts"),
      "utf8",
    );
    for (const operation of ["text-overlay", "watermark", "add-page-numbers", "reorder", "nup", "crop"]) {
      check(`Worker operation registered: ${operation}`, worker.includes(`case "${operation}"`), "worker dispatch present");
    }
  } catch (error) {
    fail("Phase 5 editor evidence", error.message);
  }

  group("Phase 6 security, repair, optimization and OCR evidence");
  try {
    const e2e = JSON.parse(
      readFileSync(
        path.join(ROOT, "docs", "verification", "phase6-tools-results.json"),
        "utf8",
      ),
    );
    check(
      "Phase 6 end-to-end suite has no failures",
      e2e.failed === 0,
      `${e2e.passed}/${e2e.passed + e2e.failed} passed`,
    );
    const toolsSource = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
      "utf8",
    );
    for (const toolId of [
      "protect-pdf",
      "unlock-pdf",
      "sign-pdf",
      "repair-pdf",
      "optimize-pdf",
      "flatten-pdf",
      "ocr-pdf",
    ]) {
      const block = toolsSource.split(`id: "${toolId}"`)[1]?.split("},")[0] ?? "";
      check(
        `Phase 6 tool available: ${toolId}`,
        block.includes('status: "available"'),
        "registry status",
      );
    }
    const pdfOps = readFileSync(
      path.join(ROOT, "apps", "apos-api", "app", "security", "pdf_ops.py"),
      "utf8",
    );
    for (const operation of [
      "protect_pdf",
      "unlock_pdf",
      "repair_pdf",
      "optimize_pdf",
      "flatten_pdf_forms",
    ]) {
      check(
        `Security engine implemented: ${operation}`,
        pdfOps.includes(`def ${operation}`),
        "pypdf implementation present",
      );
    }
    const signing = readFileSync(
      path.join(ROOT, "apps", "apos-api", "app", "security", "signing.py"),
      "utf8",
    );
    for (const operation of ["inspect_pkcs12", "sign_pdf", "verify_signatures"]) {
      check(
        `Signing engine implemented: ${operation}`,
        signing.includes(`def ${operation}`),
        "pyHanko implementation present",
      );
    }
    const ocrSource = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "core", "ocr", "ocr-engine.ts"),
      "utf8",
    );
    for (const marker of [
      "TESSERACT_WORKER",
      "TESSERACT_CORE",
      "TESSERACT_LANG_PATH",
      "addPageToSearchablePdf",
    ]) {
      check(
        `OCR engine marker: ${marker}`,
        ocrSource.includes(marker),
        "local OCR pipeline present",
      );
    }
    for (const asset of ["worker.min.js", "core.js", "eng.traineddata.gz"]) {
      const pathname = path.join(
        ROOT,
        "apps",
        "apos-web",
        "public",
        "tesseract",
        asset,
      );
      check(
        `Bundled OCR asset: ${asset}`,
        existsSync(pathname) && fileSize(pathname) > 10_000,
        existsSync(pathname) ? `${fileSize(pathname)} bytes` : "missing",
      );
    }
    const requirements = readFileSync(
      path.join(ROOT, "apps", "apos-api", "requirements.txt"),
      "utf8",
    );
    check(
      "pyHanko and cryptography pinned",
      requirements.includes("pyhanko==") && requirements.includes("cryptography=="),
      "approved signing dependencies",
    );
    const requirementLines = requirements
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trim().startsWith("#"))
      .join("\n");
    check(
      "No prohibited engine added in Phase 6",
      !/pymupdf|mupdf|pdf2docx|ghostscript|poppler/i.test(requirementLines),
      "PyMuPDF/MuPDF/pdf2docx/Ghostscript/Poppler absent from pinned requirements",
    );
  } catch (error) {
    fail("Phase 6 security, repair, optimization and OCR evidence", error.message);
  }

  group("Phase 7 Image, Document, Spreadsheet and Presentation evidence");
  try {
    const e2e = JSON.parse(
      readFileSync(
        path.join(ROOT, "docs", "verification", "phase7-tools-results.json"),
        "utf8",
      ),
    );
    check(
      "Phase 7 end-to-end suite has no failures",
      e2e.failed === 0,
      `${e2e.passed}/${e2e.passed + e2e.failed} passed`,
    );
    const toolsSource = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
      "utf8",
    );
    for (const toolId of [
      "image-convert",
      "image-compress",
      "image-resize",
      "word-to-pdf",
      "extract-text",
      "excel-to-pdf",
      "csv-to-pdf",
      "powerpoint-to-pdf",
    ]) {
      const block = toolsSource.split(`id: "${toolId}"`)[1]?.split("},")[0] ?? "";
      check(`Phase 7 tool available: ${toolId}`, block.includes('status: "available"'), "registry status");
    }
    for (const [label, file, markers] of [
      ["Image engine", "apps/apos-web/src/core/image/image-engine.ts", ["inspectImage", "processImage"]],
      ["Extract text engine", "apps/apos-web/src/core/document/extract-text.ts", ["extractPdfText"]],
      ["CSV parser", "apps/apos-web/src/core/spreadsheet/csv-parser.ts", ["parseCsv"]],
      ["CSV renderer", "apps/apos-web/src/core/spreadsheet/csv-to-pdf.ts", ["renderCsvToPdf"]],
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      for (const marker of markers) {
        check(`${label}: ${marker}`, source.includes(`export async function ${marker}`) || source.includes(`export function ${marker}`), "implementation present");
      }
    }
    for (const [label, file, markers] of [
      ["Word renderer", "apps/apos-api/app/conversion/word_to_pdf.py", ["convert_word_to_pdf"]],
      ["Excel renderer", "apps/apos-api/app/conversion/excel_to_pdf.py", ["convert_excel_to_pdf"]],
      ["PowerPoint renderer", "apps/apos-api/app/conversion/powerpoint_to_pdf.py", ["convert_powerpoint_to_pdf"]],
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      for (const marker of markers) {
        check(`${label}: ${marker}`, source.includes(`def ${marker}`), "implementation present");
      }
    }
    const requirements = readFileSync(
      path.join(ROOT, "apps", "apos-api", "requirements.txt"),
      "utf8",
    );
    check(
      "ReportLab pinned for Phase 7 renderers",
      requirements.includes("reportlab==5.1.0"),
      "approved BSD-3-Clause PDF renderer",
    );
    const requirementLines = requirements
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trim().startsWith("#"))
      .join("\n");
    check(
      "No prohibited engine added in Phase 7",
      !/pymupdf|mupdf|pdf2docx|ghostscript|poppler/i.test(requirementLines),
      "PyMuPDF/MuPDF/pdf2docx/Ghostscript/Poppler absent from pinned requirements",
    );
  } catch (error) {
    fail("Phase 7 Image, Document, Spreadsheet and Presentation evidence", error.message);
  }

  group("Phase 8 AI, Automation, Utility and Developer evidence");
  try {
    const e2e = JSON.parse(
      readFileSync(
        path.join(ROOT, "docs", "verification", "phase8-tools-results.json"),
        "utf8",
      ),
    );
    check(
      "Phase 8 end-to-end suite has no failures",
      e2e.failed === 0,
      `${e2e.passed}/${e2e.passed + e2e.failed} passed`,
    );
    const toolsSource = readFileSync(
      path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
      "utf8",
    );
    for (const toolId of [
      "summarize-document",
      "batch-convert",
      "workflow-builder",
      "verify-compare",
      "pdf-to-json",
      "pdf-inspector",
      "api-playground",
    ]) {
      const block = toolsSource.split(`id: "${toolId}"`)[1]?.split("},")[0] ?? "";
      check(`Phase 8 tool available: ${toolId}`, block.includes('status: "available"'), "registry status");
    }
    for (const [label, file, marker] of [
      ["Local summarizer", "apps/apos-web/src/core/ai/summarize.ts", "summarizeSource"],
      ["Batch engine", "apps/apos-web/src/core/automation/batch-convert.ts", "runBatchConversion"],
      ["Workflow engine", "apps/apos-web/src/core/automation/workflow.ts", "runWorkflow"],
      ["PDF comparison", "apps/apos-web/src/core/pdf/compare.ts", "comparePdfs"],
      ["PDF JSON export", "apps/apos-web/src/core/developer/pdf-to-json.ts", "pdfToJson"],
      ["PDF Inspector", "apps/apos-api/app/inspect/pdf_inspector.py", "inspect_pdf"],
      ["API Playground", "apps/apos-web/src/core/developer/api-playground.ts", "sendPlaygroundRequest"],
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      check(`${label} implementation`, source.includes(marker), "implementation present");
    }
    const mainSource = readFileSync(
      path.join(ROOT, "apps", "apos-api", "app", "main.py"),
      "utf8",
    );
    check("PDF Inspector endpoint registered", mainSource.includes("inspect_router"), "router included");
    check("Bounded dev echo registered", mainSource.includes('"/api/dev/echo"'), "echo route present");
    const packageJson = readFileSync(path.join(ROOT, "package.json"), "utf8");
    check(
      "No external AI provider SDK added",
      !/openai|anthropic|google-generativeai|cohere/i.test(packageJson),
      "local-only AI implementation",
    );
  } catch (error) {
    fail("Phase 8 AI, Automation, Utility and Developer evidence", error.message);
  }

  group("Security checks");
  try {
    const envFiles = [];
    for (const dir of [ROOT, ...repos.map((repo) => path.join(ROOT, "acquisitions", repo.id))]) {
      for (const name of readdirSync(dir)) {
        if (/^\.env($|\.)/.test(name) && name !== ".env.example") envFiles.push(path.join(dir, name));
      }
    }
    check("No unexpected .env files", envFiles.length === 0, envFiles.length ? envFiles.join(", ") : "none");
    const status = existsSync(path.join(ROOT, ".apos", "dev-status.json"))
      ? JSON.parse(readFileSync(path.join(ROOT, ".apos", "dev-status.json"), "utf8"))
      : null;
    check("Development servers bound to loopback", Boolean(status) && status.processes?.every((item) => !item.url || item.url.includes("127.0.0.1")), "all registered URLs use 127.0.0.1");
  } catch (error) {
    fail("Security checks", error.message);
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: results.filter((item) => item.status === "fail").length,
    skipped: results.filter((item) => item.status === "skip").length,
    results,
  };
  mkdirSync(path.dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(summary, null, 2), "utf8");

  console.log(
    `\n${summary.passed}/${summary.total} checks passed, ${summary.failed} failed, ${summary.skipped} skipped.`,
  );
  console.log(`report: ${path.relative(ROOT, REPORT)}`);
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
