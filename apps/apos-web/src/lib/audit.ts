/**
 * Licence audit results.
 *
 * Generated from the installed dependency trees with
 * `scripts/verification/license-audit.mjs` (Node) and
 * `scripts/verification/python_license_audit.py` (Python).
 * Raw machine-readable output lives in `docs/licenses/`.
 */

export type LicenseClass =
  | "permissive"
  | "attribution-required"
  | "weak-copyleft"
  | "strong-copyleft"
  | "proprietary"
  | "unknown";

export interface FlaggedDependency {
  name: string;
  version: string;
  license: string;
  classification: LicenseClass;
  note: string;
}

export interface ProjectLicenseAudit {
  projectId: string;
  projectName: string;
  projectLicense: string;
  projectLicenseStatus: "permissive" | "review-required" | "restricted";
  ecosystem: string;
  totalPackages: number;
  counts: Partial<Record<LicenseClass, number>>;
  flagged: FlaggedDependency[];
  verdict: string;
  rawReport: string;
}

export const licenseAudits: ProjectLicenseAudit[] = [
  {
    projectId: "offpdf",
    projectName: "OffPDF",
    projectLicense: "MIT",
    projectLicenseStatus: "permissive",
    ecosystem: "npm (116 packages)",
    totalPackages: 116,
    counts: { permissive: 115, "attribution-required": 1 },
    flagged: [
      {
        name: "caniuse-lite",
        version: "1.0.30001799",
        license: "CC-BY-4.0",
        classification: "attribution-required",
        note: "Browser-support data, not shipped code. Attribution required if redistributed.",
      },
    ],
    verdict:
      "No copyleft. Safe to study and reuse patterns. Rust crates are not yet audited because the toolchain is not installed.",
    rawReport: "docs/licenses/offpdf-node.json",
  },
  {
    projectId: "s-pdf",
    projectName: "S-PDF",
    projectLicense: "MIT",
    projectLicenseStatus: "review-required",
    ecosystem: "npm (382 packages) + Python converter",
    totalPackages: 382,
    counts: { permissive: 378, "weak-copyleft": 4 },
    flagged: [
      {
        name: "lightningcss",
        version: "1.33.0 / 1.32.0",
        license: "MPL-2.0",
        classification: "weak-copyleft",
        note: "Build-time CSS transformer pulled in by Tailwind 4. Not distributed as APOS source.",
      },
      {
        name: "PyMuPDF",
        version: "2.1 (converter)",
        license: "AGPL-3.0 or commercial",
        classification: "strong-copyleft",
        note: "Used by services/converter for Office conversion. Must stay isolated until licensing is approved.",
      },
      {
        name: "pdf2docx",
        version: "0.5.13 (converter)",
        license: "MIT (depends on PyMuPDF)",
        classification: "strong-copyleft",
        note: "Inherits the PyMuPDF restriction at runtime.",
      },
    ],
    verdict:
      "Web app and Express API are clean. The Python converter is AGPL-tainted through PyMuPDF and must not be bundled into a distributable APOS build without a decision.",
    rawReport: "docs/licenses/s-pdf-node.json",
  },
  {
    projectId: "pdf-master",
    projectName: "PDF Master",
    projectLicense: "MIT",
    projectLicenseStatus: "review-required",
    ecosystem: "pip (74 distributions)",
    totalPackages: 74,
    counts: {
      permissive: 66,
      "weak-copyleft": 4,
      "strong-copyleft": 1,
      unknown: 3,
    },
    flagged: [
      {
        name: "pymupdf",
        version: "2.1",
        license: "AGPL-3.0 or Artifex commercial",
        classification: "strong-copyleft",
        note: "Core engine for nearly every operation in this project. Blocks direct integration into a closed-source APOS distribution.",
      },
      {
        name: "pymupdf4llm",
        version: "2.1",
        license: "no metadata licence field",
        classification: "unknown",
        note: "Artifex package built on PyMuPDF; same AGPL/commercial terms in practice.",
      },
      {
        name: "pymupdf_layout",
        version: "2.1",
        license: "no metadata licence field",
        classification: "unknown",
        note: "Artifex package built on PyMuPDF.",
      },
      {
        name: "pikepdf",
        version: "10.18.2",
        license: "MPL-2.0",
        classification: "weak-copyleft",
        note: "File-level copyleft. Usable if modifications to MPL files are published.",
      },
      {
        name: "ocrmypdf",
        version: "17.14.2",
        license: "MPL-2.0",
        classification: "weak-copyleft",
        note: "Also needs Tesseract and, for some paths, Ghostscript (AGPL).",
      },
      {
        name: "fpdf2",
        version: "2.9.0",
        license: "LGPL-3.0-only",
        classification: "weak-copyleft",
        note: "Dynamic linking is acceptable; static bundling needs review.",
      },
      {
        name: "img2pdf",
        version: "0.6.3",
        license: "LGPL-3.0",
        classification: "weak-copyleft",
        note: "Same LGPL consideration as fpdf2.",
      },
      {
        name: "clr_loader",
        version: "0.3.1",
        license: "no metadata licence field",
        classification: "unknown",
        note: "pythonnet dependency used only by the pywebview desktop shell.",
      },
    ],
    verdict:
      "Research and local evaluation only. PyMuPDF's AGPL/commercial dual licence is the central blocker for shipping this engine inside APOS.",
    rawReport: "docs/licenses/pdf-master-python.json",
  },
  {
    projectId: "parchment",
    projectName: "Parchment",
    projectLicense: "MIT",
    projectLicenseStatus: "review-required",
    ecosystem: "CDN browser libraries + hosted analytics",
    totalPackages: 3,
    counts: { permissive: 3, unknown: 1 },
    flagged: [
      {
        name: "pdf-lib / PDF.js / JSZip",
        version: "pdf-lib 1.17.1, PDF.js 3.11.174, JSZip 3.10.1",
        license: "MIT / Apache-2.0 / MIT",
        classification: "permissive",
        note: "Not vendored: every page loads them from unpkg/cdnjs. Offline use requires local mirroring.",
      },
      {
        name: "GoatCounter",
        version: "hosted script",
        license: "not audited (external service)",
        classification: "unknown",
        note: "Analytics beacon is present in every page. APOS blocks it with CSP; the upstream source still ships it.",
      },
    ],
    verdict:
      "MIT project with permissive libraries, but not self-contained or privacy-clean: CDN runtime dependencies and a GoatCounter beacon. Blocked analytics locally; CDN access remains a Phase 2 decision.",
    rawReport: "docs/licenses/parchment-vendored.md",
  },
  {
    projectId: "pdf-toolkit",
    projectName: "PDF Toolkit",
    projectLicense: "MIT",
    projectLicenseStatus: "permissive",
    ecosystem: "Go modules",
    totalPackages: 8,
    counts: { permissive: 8 },
    flagged: [],
    verdict:
      "pdfcpu is Apache-2.0 and the remaining modules are BSD/MIT. No copyleft in the direct dependency set.",
    rawReport: "docs/licenses/pdf-toolkit-go.md",
  },
];

export const licenseSummary = {
  projectsAudited: licenseAudits.length,
  cleanProjects: licenseAudits.filter(
    (audit) => audit.projectLicenseStatus === "permissive",
  ).length,
  reviewProjects: licenseAudits.filter(
    (audit) => audit.projectLicenseStatus === "review-required",
  ).length,
  restrictedProjects: licenseAudits.filter(
    (audit) => audit.projectLicenseStatus === "restricted",
  ).length,
  totalPackages: licenseAudits.reduce(
    (sum, audit) => sum + audit.totalPackages,
    0,
  ),
};
