/**
 * APOS Batch Intelligence - pre-flight advisor for mixed file batches.
 *
 * Classifies each dropped file from its actual bytes (magic signatures,
 * not just the extension), flags problems (extension mismatch, encrypted
 * PDFs, empty or oversized files) and proposes the best APOS route for
 * every file plus a suggested queue order. Rule-based and honest - it
 * runs no conversion itself.
 */

export type IntelVerdict = "ok" | "warning" | "error";

export type IntelKind =
  | "pdf"
  | "ooxml-word"
  | "ooxml-excel"
  | "ooxml-powerpoint"
  | "ooxml-unknown"
  | "png"
  | "jpeg"
  | "gif"
  | "bmp"
  | "webp"
  | "plain-text"
  | "html"
  | "unknown";

export interface BatchFileIntel {
  fileName: string;
  sizeBytes: number;
  kind: IntelKind;
  kindLabel: string;
  signatureMatch: boolean;
  verdict: IntelVerdict;
  flags: Array<{ id: string; detail: string }>;
  recommendedTool: string;
  recommendedToolId: string | null;
  suggestedSettings: string;
  route: "browser" | "local-service";
}

export interface BatchIntelPlan {
  files: BatchFileIntel[];
  summary: {
    total: number;
    ok: number;
    warnings: number;
    errors: number;
    routes: Array<{ route: string; count: number }>;
  };
  advice: string[];
}

const _LARGE_FILE_BYTES = 25 * 1024 * 1024;

function _startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function _looksLikeText(bytes: Uint8Array): boolean {
  const sampleLength = Math.min(bytes.length, 8192);
  if (sampleLength === 0) return false;
  let suspicious = 0;
  for (let i = 0; i < sampleLength; i++) {
    const code = bytes[i];
    if (code === 0) return false;
    // Control characters other than common whitespace are suspicious.
    if (code < 9 || (code > 13 && code < 32)) suspicious++;
  }
  return suspicious / sampleLength < 0.05;
}

function _ooxmlKindFromExtension(extension: string): IntelKind {
  if (extension === "docx" || extension === "doc") return "ooxml-word";
  if (extension === "xlsx" || extension === "xls") return "ooxml-excel";
  if (extension === "pptx" || extension === "ppt") return "ooxml-powerpoint";
  return "ooxml-unknown";
}

function _extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : "";
}

export function classifyFileBytes(fileName: string, bytes: Uint8Array): IntelKind {
  if (_startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "pdf"; // %PDF
  if (_startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || _startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])) {
    return _ooxmlKindFromExtension(_extensionOf(fileName));
  }
  if (_startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "png";
  if (_startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (_startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "gif";
  if (_startsWith(bytes, [0x42, 0x4d])) return "bmp";
  if (_startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && bytes.length > 12) {
    const webp = [0x57, 0x45, 0x42, 0x50];
    if (_startsWith(bytes, webp, 8)) return "webp";
  }
  if (_looksLikeText(bytes)) {
    const head = new TextDecoder("latin1")
      .decode(bytes.slice(0, 256))
      .trimStart()
      .toLowerCase();
    if (head.startsWith("<!doctype html") || head.startsWith("<html")) return "html";
    return "plain-text";
  }
  return "unknown";
}

const _KIND_LABELS: Record<IntelKind, string> = {
  pdf: "PDF document",
  "ooxml-word": "Word document (OOXML/ZIP)",
  "ooxml-excel": "Excel workbook (OOXML/ZIP)",
  "ooxml-powerpoint": "PowerPoint deck (OOXML/ZIP)",
  "ooxml-unknown": "ZIP container (unknown Office type)",
  png: "PNG image",
  jpeg: "JPEG image",
  gif: "GIF image",
  bmp: "BMP image",
  webp: "WebP image",
  "plain-text": "Plain text / Markdown",
  html: "HTML document",
  unknown: "Unrecognised format",
};

interface Route {
  tool: string;
  toolId: string | null;
  settings: string;
  route: "browser" | "local-service";
}

function _routeFor(kind: IntelKind): Route {
  switch (kind) {
    case "pdf":
      return { tool: "PDF Essentials (merge, split, compress...)", toolId: null, settings: "Choose the operation in the chat or tool page.", route: "browser" };
    case "ooxml-word":
    case "ooxml-excel":
    case "ooxml-powerpoint":
    case "ooxml-unknown":
      return { tool: "Office to PDF", toolId: "office-to-pdf", settings: "Default rendering via the APOS online conversion service.", route: "local-service" };
    case "png":
    case "jpeg":
    case "gif":
    case "bmp":
    case "webp":
      return { tool: "Images to PDF or Image Converter", toolId: "images-to-pdf", settings: 'Fit page, 12pt margin, quality 0.9 - or say "convert this to pdf".', route: "browser" };
    case "plain-text":
      return { tool: "Text/Markdown to PDF", toolId: "markdown-to-pdf", settings: "A4, standard margins; Markdown syntax is rendered.", route: "browser" };
    case "html":
      return { tool: "HTML to PDF", toolId: "html-to-pdf", settings: "A4 with page numbers; external assets need network access.", route: "browser" };
    default:
      return { tool: "No route - unsupported format", toolId: null, settings: "-", route: "browser" };
  }
}

function _containsNearEnd(bytes: Uint8Array, needle: string, window: number): boolean {
  const start = Math.max(0, bytes.length - window);
  const seq: number[] = [];
  for (let i = 0; i < needle.length; i++) seq.push(needle.charCodeAt(i));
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

export function analyzeBatchFile(fileName: string, bytes: Uint8Array): BatchFileIntel {
  const kind = classifyFileBytes(fileName, bytes);
  const extension = _extensionOf(fileName);
  const flags: Array<{ id: string; detail: string }> = [];

  const extensionKindMap: Record<string, IntelKind> = {
    pdf: "pdf",
    docx: "ooxml-word",
    xlsx: "ooxml-excel",
    pptx: "ooxml-powerpoint",
    txt: "plain-text",
    md: "plain-text",
    html: "html",
    png: "png",
    jpg: "jpeg",
    jpeg: "jpeg",
    gif: "gif",
    bmp: "bmp",
    webp: "webp",
  };
  const expectedKind = extensionKindMap[extension];
  const signatureMatch = expectedKind === undefined || expectedKind === kind;
  if (expectedKind !== undefined && expectedKind !== kind && kind !== "ooxml-unknown") {
    flags.push({
      id: "extension-mismatch",
      detail: `The .${extension} extension says one format but the bytes are ${_KIND_LABELS[kind].toLowerCase()}. APOS trusts the bytes.`,
    });
  }

  if (bytes.length === 0) {
    flags.push({ id: "empty-file", detail: "The file is empty (0 bytes) and will fail every conversion." });
  }
  if (kind === "pdf" && bytes.length > 0 && _containsNearEnd(bytes, "/Encrypt", 4096)) {
    flags.push({
      id: "encrypted-pdf",
      detail: "This PDF appears to be encrypted. Unlock it with the password first, or conversions will fail.",
    });
  }
  if (bytes.length > _LARGE_FILE_BYTES) {
    flags.push({
      id: "large-file",
      detail: `Large file (${(bytes.length / 1024 / 1024).toFixed(1)} MB) - conversion takes longer; process it early in the queue.`,
    });
  }
  if (kind === "ooxml-unknown") {
    flags.push({
      id: "zip-unknown",
      detail: "ZIP container detected but the extension does not map to Word/Excel/PowerPoint. Office conversion may refuse it.",
    });
  }
  if (kind === "unknown") {
    flags.push({
      id: "unknown-format",
      detail: "No known signature matched. APOS will not guess - this file is excluded from the plan.",
    });
  }

  const route = _routeFor(kind);
  const verdict: IntelVerdict =
    kind === "unknown" || bytes.length === 0
      ? "error"
      : flags.length > 0
        ? "warning"
        : "ok";

  return {
    fileName,
    sizeBytes: bytes.length,
    kind,
    kindLabel: _KIND_LABELS[kind],
    signatureMatch,
    verdict,
    flags,
    recommendedTool: route.tool,
    recommendedToolId: route.toolId,
    suggestedSettings: route.settings,
    route: route.route,
  };
}

export function buildBatchPlan(files: BatchFileIntel[]): BatchIntelPlan {
  const ok = files.filter((file) => file.verdict === "ok").length;
  const warnings = files.filter((file) => file.verdict === "warning").length;
  const errors = files.filter((file) => file.verdict === "error").length;

  const routeCounts = new Map<string, number>();
  for (const file of files) {
    if (file.verdict === "error") continue;
    const label =
      file.route === "local-service"
        ? "APOS online conversion service"
        : file.recommendedTool;
    routeCounts.set(label, (routeCounts.get(label) ?? 0) + 1);
  }

  const advice: string[] = [];
  const large = files.filter((file) => file.flags.some((flag) => flag.id === "large-file"));
  if (large.length) {
    advice.push(
      `Start with the ${large.length} large file(s) (${large.map((file) => file.fileName).slice(0, 2).join(", ")}${large.length > 2 ? ", ..." : ""}) so they render while smaller ones queue behind them.`,
    );
  }
  const office = files.filter((file) => file.route === "local-service");
  if (office.length && office.length < files.length) {
    advice.push(
      `${office.length} file(s) need the APOS online conversion service (Office conversions); the rest stay in this browser tab.`,
    );
  }
  const mixed =
    new Set(files.filter((file) => file.verdict !== "error").map((file) => file.kind)).size > 1;
  if (mixed) {
    advice.push(
      "Mixed-format batch detected: group files by route before converting, or run Batch Convert which handles queues with per-file status.",
    );
  }
  const encrypted = files.filter((file) => file.flags.some((flag) => flag.id === "encrypted-pdf"));
  if (encrypted.length) {
    advice.push(
      `${encrypted.length} encrypted PDF(s) must be unlocked before any conversion will succeed.`,
    );
  }
  if (errors) {
    advice.push(`${errors} file(s) could not be classified and are excluded from the plan.`);
  }
  if (advice.length === 0) {
    advice.push("Batch looks clean - every file has a single, well-defined route.");
  }

  return {
    files,
    summary: {
      total: files.length,
      ok,
      warnings,
      errors,
      routes: [...routeCounts.entries()]
        .map(([route, count]) => ({ route, count }))
        .sort((a, b) => b.count - a.count),
    },
    advice,
  };
}
