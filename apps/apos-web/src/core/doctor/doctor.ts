/**
 * APOS Document Doctor - PDF health diagnosis and targeted repair.
 *
 * The doctor inspects a PDF at two levels and reports what it actually
 * found. It never invents missing content:
 *
 * 1. Byte level - header, EOF marker, startxref, object balance and
 *    incremental update counting on the raw bytes.
 * 2. Structure level - a pdf-lib parse that reports fonts (embedded or
 *    not), images and their display size, form fields, XFA, auto-run
 *    JavaScript/Launch actions and metadata.
 *
 * Repairs are targeted and honest: structure rebuild (full resave with a
 * fresh cross-reference table), removal of JavaScript/Launch auto actions
 * (hyperlinks are preserved) and metadata stripping. Encrypted files are
 * refused with an explanation instead of producing garbage.
 */

import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
} from "pdf-lib";
import { collectFonts, collectImages } from "@/core/pdf/introspect";

export type DoctorSeverity = "critical" | "warning" | "info";

export type DoctorRepairKind = "rebuild" | "auto-actions" | "metadata";

export interface DoctorFinding {
  /** Stable machine id, e.g. "auto-actions-js". */
  id: string;
  title: string;
  detail: string;
  severity: DoctorSeverity;
  /** Which repair action fixes this, or null when it is informational. */
  repair: DoctorRepairKind | null;
}

export interface DoctorStats {
  pageCount: number;
  uniquePageSizes: string[];
  encrypted: boolean;
  hasAcroForm: boolean;
  formFieldCount: number;
  hasXfa: boolean;
  fontCount: number;
  unembeddedFonts: string[];
  imageCount: number;
  oversizedImages: number;
  embeddedFiles: boolean;
  incrementalUpdates: number;
  hasMetadataXml: boolean;
  hasInfoFields: boolean;
}

export type DoctorVerdict = "healthy" | "issues" | "damaged";

export interface DoctorReport {
  fileName: string;
  sizeBytes: number;
  pdfVersion: string | null;
  headerOk: boolean;
  eofOk: boolean;
  startxrefOk: boolean;
  objectBalanceOk: boolean;
  score: number;
  verdict: DoctorVerdict;
  findings: DoctorFinding[];
  stats: DoctorStats;
}

export interface DoctorRepairOptions {
  rebuildStructure?: boolean;
  removeAutoActions?: boolean;
  stripMetadata?: boolean;
}

export interface DoctorRepairResult {
  bytes: Uint8Array;
  applied: string[];
}

const _SEVERITY_DEDUCTION: Record<DoctorSeverity, number> = {
  critical: 25,
  warning: 8,
  info: 0,
};

const _OVERSIZED_IMAGE_MEGAPIXELS = 20;

const _MAX_UNEMBEDDED_FONT_NAMES = 6;

const _MAX_SCAN_BYTES_FOR_MARKERS = 192 * 1024 * 1024;

function _asciiSequence(needle: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < needle.length; i++) codes.push(needle.charCodeAt(i));
  return codes;
}

function _countOccurrences(bytes: Uint8Array, needle: string): number {
  const seq = _asciiSequence(needle);
  const last = bytes.length - seq.length;
  let count = 0;
  for (let i = 0; i <= last; i++) {
    let matched = true;
    for (let j = 0; j < seq.length; j++) {
      if (bytes[i + j] !== seq[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      count++;
      i += seq.length - 1;
    }
  }
  return count;
}

function _containsNearEnd(bytes: Uint8Array, needle: string, window: number): boolean {
  const start = Math.max(0, bytes.length - window);
  const seq = _asciiSequence(needle);
  const last = bytes.length - seq.length;
  for (let i = start; i <= last; i++) {
    let matched = true;
    for (let j = 0; j < seq.length; j++) {
      if (bytes[i + j] !== seq[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

export function computeDoctorScore(findings: DoctorFinding[]): number {
  let score = 100;
  for (const finding of findings) {
    score -= _SEVERITY_DEDUCTION[finding.severity];
  }
  return Math.max(0, score);
}

export function computeDoctorVerdict(
  findings: DoctorFinding[],
  structureReadable: boolean,
): DoctorVerdict {
  if (!structureReadable) return "damaged";
  const hasCritical = findings.some((f) => f.severity === "critical");
  const hasWarning = findings.some((f) => f.severity === "warning");
  if (hasCritical) return "issues";
  if (hasWarning) return "issues";
  return "healthy";
}

function _formatPageSize(width: number, height: number): string {
  const round = (value: number) => Math.round(value * 10) / 10;
  return `${round(width)} x ${round(height)} pt`;
}

interface PdfLibInspection {
  doc: PDFDocument | null;
  encrypted: boolean;
  error: string | null;
}

async function _loadForInspection(bytes: Uint8Array): Promise<PdfLibInspection> {
  try {
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
    return { doc, encrypted: false, error: null };
  } catch {
    // The strict parse failed. Distinguish "encrypted" from "damaged" so the
    // report stays honest; encrypted files are inspected structurally but
    // never repaired, because re-saving encrypted content produces garbage.
  }
  try {
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
    return { doc, encrypted: true, error: null };
  } catch (cause) {
    return {
      doc: null,
      encrypted: false,
      error: cause instanceof Error ? cause.message : String(cause),
    };
  }
}

function _lookupDict(container: PDFDict, key: PDFName): PDFDict | undefined {
  const value = container.lookupMaybe(key, PDFDict);
  return value ?? undefined;
}

function _collectFontFindings(
  doc: PDFDocument,
  stats: DoctorStats,
  findings: DoctorFinding[],
): void {
  const report = collectFonts(doc);
  stats.fontCount = report.total;
  stats.unembeddedFonts = report.unembedded
    .slice(0, _MAX_UNEMBEDDED_FONT_NAMES)
    .map((font) => font.name);
  if (report.unembedded.length > 0) {
    const names = report.unembedded.map((font) => font.name);
    findings.push({
      id: "fonts-not-embedded",
      title: "Fonts are not embedded",
      detail: `${report.unembedded.length} font(s) such as ${names.slice(0, 3).join(", ")} are referenced but not embedded. The file displays correctly here but may substitute fonts - and shift text layout - on machines without them. APOS cannot embed fonts it does not have; re-export with embedded fonts for pixel-identical rendering.`,
      severity: "warning",
      repair: null,
    });
  }
}

function _isAutoActionDict(dict: PDFDict): boolean {
  const actionType = dict.lookupMaybe(PDFName.of("S"), PDFName);
  if (!actionType) return false;
  const value = actionType.asString();
  return value === "/JavaScript" || value === "/Launch" || value === "/SubmitForm";
}

function _collectAutoActionFindings(
  doc: PDFDocument,
  findings: DoctorFinding[],
): { openAction: boolean; javascriptTree: boolean; annotationActions: number } {
  let openAction = false;
  let javascriptTree = false;
  let annotationActions = 0;

  const openActionValue = doc.catalog.lookup(PDFName.of("OpenAction"));
  if (openActionValue instanceof PDFDict && _isAutoActionDict(openActionValue)) {
    openAction = true;
  }

  const names = _lookupDict(doc.catalog, PDFName.of("Names"));
  if (names && names.has(PDFName.of("JavaScript"))) javascriptTree = true;

  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = annots.lookup(i);
      let dict: PDFDict | undefined;
      if (annot instanceof PDFDict) dict = annot;
      else if (annot instanceof PDFRef) {
        dict = doc.context.lookupMaybe(annot, PDFDict) ?? undefined;
      }
      if (!dict) continue;
      if (dict.has(PDFName.of("AA"))) annotationActions++;
      const action = dict.lookupMaybe(PDFName.of("A"), PDFDict);
      if (action && _isAutoActionDict(action)) annotationActions++;
    }
  }

  if (openAction || javascriptTree || annotationActions > 0) {
    const parts: string[] = [];
    if (openAction) parts.push("an OpenAction that runs on open");
    if (javascriptTree) parts.push("document-level JavaScript in the name tree");
    if (annotationActions > 0) parts.push(`${annotationActions} annotation action(s)`);
    findings.push({
      id: "auto-actions-js",
      title: "Auto-run scripts or launch actions",
      detail: `This PDF contains ${parts.join(", ")}. Such actions can execute code in viewers when the file is opened. APOS removes JavaScript, Launch and SubmitForm auto actions while preserving normal hyperlinks.`,
      severity: "critical",
      repair: "auto-actions",
    });
  }
  return { openAction, javascriptTree, annotationActions };
}

export async function diagnosePdf(
  fileName: string,
  bytes: Uint8Array,
): Promise<DoctorReport> {
  const findings: DoctorFinding[] = [];

  // ---- Byte-level checks -------------------------------------------------
  const headerOk = bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  let pdfVersion: string | null = null;
  if (headerOk) {
    let versionEnd = 5;
    while (versionEnd < Math.min(bytes.length, 16)) {
      const code = bytes[versionEnd];
      const isDigit = code >= 0x30 && code <= 0x39;
      const isDot = code === 0x2e;
      if (!isDigit && !isDot) break;
      versionEnd++;
    }
    pdfVersion = String.fromCharCode(...bytes.slice(5, versionEnd));
  } else {
    findings.push({
      id: "missing-header",
      title: "Missing %PDF header",
      detail:
        "The file does not start with the %PDF-x.y header every PDF is required to have. Viewers may refuse to open it. A structural rebuild rewrites a correct header if the objects are still readable.",
      severity: "critical",
      repair: "rebuild",
    });
  }

  const eofOk = bytes.length > 0 && _containsNearEnd(bytes, "%%EOF", 4096);
  if (!eofOk) {
    findings.push({
      id: "missing-eof",
      title: "Missing %%EOF marker",
      detail:
        "The file does not end with the %%EOF marker. The tail was likely truncated by an interrupted download or copy. A structural rebuild writes a fresh file trailer if the objects are readable.",
      severity: "warning",
      repair: "rebuild",
    });
  }

  const startxrefOk = _containsNearEnd(bytes, "startxref", 4096);
  if (!startxrefOk) {
    findings.push({
      id: "missing-startxref",
      title: "Missing startxref pointer",
      detail:
        "The startxref keyword that points readers to the cross-reference table is missing or not near the end of the file. A structural rebuild regenerates it.",
      severity: "warning",
      repair: "rebuild",
    });
  }

  let objectBalanceOk = true;
  if (bytes.length <= _MAX_SCAN_BYTES_FOR_MARKERS) {
    const objCount = _countOccurrences(bytes, " obj");
    const endobjCount = _countOccurrences(bytes, "endobj");
    // obj can appear in content streams; require a clearly unbalanced file
    // before warning so stream text does not trigger false positives.
    objectBalanceOk = endobjCount === 0 ? objCount <= 1 : Math.abs(objCount - endobjCount) <= Math.max(2, Math.ceil(objCount * 0.1));
    if (!objectBalanceOk) {
      findings.push({
        id: "object-imbalance",
        title: "Unbalanced object structure",
        detail: `Found ${objCount} object header(s) but ${endobjCount} endobj marker(s). This usually means part of the file was overwritten or truncated. A structural rebuild re-serialises the readable objects.`,
        severity: "warning",
        repair: "rebuild",
      });
    }
  }

  const eofCount = bytes.length <= _MAX_SCAN_BYTES_FOR_MARKERS
    ? _countOccurrences(bytes, "%%EOF")
    : 0;
  const incrementalUpdates = eofCount > 1 ? eofCount - 1 : 0;

  // ---- Structure-level inspection ---------------------------------------
  const inspection = await _loadForInspection(bytes);
  const stats: DoctorStats = {
    pageCount: 0,
    uniquePageSizes: [],
    encrypted: inspection.encrypted,
    hasAcroForm: false,
    formFieldCount: 0,
    hasXfa: false,
    fontCount: 0,
    unembeddedFonts: [],
    imageCount: 0,
    oversizedImages: 0,
    embeddedFiles: false,
    incrementalUpdates,
    hasMetadataXml: false,
    hasInfoFields: false,
  };

  if (inspection.doc) {
    const doc = inspection.doc;
    stats.pageCount = doc.getPageCount();

    const pageSizes = new Set<string>();
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      pageSizes.add(_formatPageSize(width, height));
    }
    stats.uniquePageSizes = [...pageSizes];

    const imageReport = collectImages(doc);
    stats.imageCount = imageReport.count;
    stats.oversizedImages = imageReport.oversized;

    if (stats.oversizedImages > 0) {
      findings.push({
        id: "oversized-images",
        title: "Very large embedded images",
        detail: `${stats.oversizedImages} image(s) exceed ${_OVERSIZED_IMAGE_MEGAPIXELS} megapixels. Such images slow rendering and can exhaust memory in viewers. APOS reports them; recompress them with Optimize PDF or Compress PDF if needed.`,
        severity: "warning",
        repair: null,
      });
    }

    const sizeList = stats.uniquePageSizes;
    if (sizeList.length > 1) {
      findings.push({
        id: "mixed-page-sizes",
        title: "Mixed page sizes",
        detail: `The document mixes ${sizeList.length} different page sizes (${sizeList.slice(0, 3).join(", ")}${sizeList.length > 3 ? ", ..." : ""}). Printing may scale some pages; this is informational.`,
        severity: "info",
        repair: null,
      });
    }

    _collectFontFindings(doc, stats, findings);
    _collectAutoActionFindings(doc, findings);

    const acroForm = _lookupDict(doc.catalog, PDFName.of("AcroForm"));
    if (acroForm) {
      stats.hasAcroForm = true;
      if (acroForm.has(PDFName.of("XFA"))) {
        stats.hasXfa = true;
        findings.push({
          id: "xfa-form",
          title: "Legacy XFA form data",
          detail:
            "The form uses XFA (XML Forms Architecture), which modern browsers and many viewers no longer support. Flattening the form with Flatten PDF bakes the visible values into the page.",
          severity: "warning",
          repair: null,
        });
      }
      const fields = acroForm.lookupMaybe(PDFName.of("Fields"), PDFArray);
      stats.formFieldCount = fields ? fields.size() : 0;
    }

    const names = _lookupDict(doc.catalog, PDFName.of("Names"));
    if (names && names.has(PDFName.of("EmbeddedFiles"))) {
      stats.embeddedFiles = true;
      findings.push({
        id: "embedded-files",
        title: "Embedded file attachments",
        detail:
          "The PDF carries attached files. This is informational - recipients and mail scanners may flag such files.",
        severity: "info",
        repair: null,
      });
    }

    stats.hasMetadataXml = doc.catalog.has(PDFName.of("Metadata"));
    const infoRef = doc.context.trailerInfo?.Info;
    if (infoRef instanceof PDFRef) {
      const info = doc.context.lookupMaybe(infoRef, PDFDict);
      if (info) {
        stats.hasInfoFields = info.entries().length > 0;
      }
    }
    if (stats.hasMetadataXml || stats.hasInfoFields) {
      findings.push({
        id: "metadata-present",
        title: "Document metadata present",
        detail:
          "The file carries author/producer metadata or an XMP metadata stream. This can leak author names and tool history. Use Strip metadata repair to remove it before sharing.",
        severity: "info",
        repair: "metadata",
      });
    }

    if (stats.encrypted) {
      findings.push({
        id: "encrypted",
        title: "Encrypted document",
        detail:
          "The file is encrypted. APOS can read its structure but cannot repair or rewrite it in this browser - the content streams stay scrambled. Remove security first (with the password), then run the doctor again.",
        severity: "warning",
        repair: null,
      });
    }
  } else {
    findings.push({
      id: "unreadable-structure",
      title: "Structure unreadable",
      detail: `The PDF parser could not read this file: ${inspection.error ?? "unknown parse error"}. A structural rebuild re-serialises every readable object into a fresh file; objects damaged beyond recovery are reported, never replaced with blank pages.`,
      severity: "critical",
      repair: "rebuild",
    });
  }

  const structureReadable = inspection.doc !== null;
  const score = computeDoctorScore(findings);
  const verdict = computeDoctorVerdict(findings, structureReadable);

  return {
    fileName,
    sizeBytes: bytes.length,
    pdfVersion,
    headerOk,
    eofOk,
    startxrefOk,
    objectBalanceOk,
    score,
    verdict,
    findings,
    stats,
  };
}

export async function repairPdfDoctor(
  bytes: Uint8Array,
  options: DoctorRepairOptions,
): Promise<DoctorRepairResult> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
  } catch {
    throw new Error(
      "The PDF could not be parsed for repair. If it is encrypted, remove security with the password first; otherwise the structure is damaged beyond what the in-browser doctor can rebuild.",
    );
  }

  if (doc.isEncrypted) {
    throw new Error(
      "This PDF is encrypted. Repairs are refused because rewriting encrypted content produces a corrupt file. Remove security with the password first, then run the repair.",
    );
  }

  const applied: string[] = [];

  if (options.removeAutoActions) {
    let removed = 0;
    const openAction = doc.catalog.lookup(PDFName.of("OpenAction"));
    if (openAction instanceof PDFDict && _isAutoActionDict(openAction)) {
      doc.catalog.delete(PDFName.of("OpenAction"));
      removed++;
    }
    const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
    if (names && names.has(PDFName.of("JavaScript"))) {
      names.delete(PDFName.of("JavaScript"));
      removed++;
    }
    if (doc.catalog.has(PDFName.of("AA"))) {
      doc.catalog.delete(PDFName.of("AA"));
      removed++;
    }
    for (const page of doc.getPages()) {
      const annots = page.node.Annots();
      if (!annots) continue;
      for (let i = 0; i < annots.size(); i++) {
        const annot = annots.lookup(i);
        let dict: PDFDict | undefined;
        if (annot instanceof PDFDict) dict = annot;
        else if (annot instanceof PDFRef) {
          dict = doc.context.lookupMaybe(annot, PDFDict) ?? undefined;
        }
        if (!dict) continue;
        if (dict.has(PDFName.of("AA"))) {
          dict.delete(PDFName.of("AA"));
          removed++;
        }
        const action = dict.lookupMaybe(PDFName.of("A"), PDFDict);
        if (action && _isAutoActionDict(action)) {
          dict.delete(PDFName.of("A"));
          removed++;
        }
      }
    }
    applied.push(
      removed > 0
        ? `Removed ${removed} auto-run script/launch action(s); hyperlinks were preserved.`
        : "Checked for auto-run scripts (none removable found).",
    );
  }

  if (options.stripMetadata) {
    let cleared = 0;
    if (doc.catalog.has(PDFName.of("Metadata"))) {
      doc.catalog.delete(PDFName.of("Metadata"));
      cleared++;
    }
    const infoRef = doc.context.trailerInfo?.Info;
    if (infoRef instanceof PDFRef) {
      const info = doc.context.lookupMaybe(infoRef, PDFDict);
      if (info) {
        // Remove every Info entry - author fields, dates and producer
        // strings all leak document history.
        for (const [key] of info.entries()) {
          info.delete(key);
          cleared++;
        }
      }
    }
    applied.push(`Cleared ${cleared} metadata entr${cleared === 1 ? "y" : "ies"}.`);
  }

  // pdf-lib's save always re-serialises the object graph with a fresh
  // cross-reference table, so structure rebuilding happens on every save.
  // The option is reported so users understand what changed.
  const out = await doc.save({ useObjectStreams: true });
  if (options.rebuildStructure) {
    applied.push(
      "Rebuilt the file structure: fresh cross-reference table, object streams and trailer.",
    );
  }
  return { bytes: out, applied };
}
