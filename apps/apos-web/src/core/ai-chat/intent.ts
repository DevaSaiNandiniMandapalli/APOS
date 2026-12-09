/**
 * APOS Chat Convert - local command parser.
 *
 * Parses a chat message (plus the file kinds currently attached) into a
 * concrete document operation. This is a rule-based parser running entirely
 * in the browser: no external AI provider, no document text leaves the
 * machine. Every parsed operation is executed by a real APOS conversion
 * engine - unsupported requests are refused honestly, never simulated.
 */

export type ChatFileKind =
  | "pdf"
  | "word"
  | "excel"
  | "powerpoint"
  | "image"
  | "text"
  | "markdown"
  | "html"
  | "unknown";

export type ChatTargetFormat =
  | "pdf"
  | "docx"
  | "xlsx"
  | "pptx"
  | "jpg"
  | "png"
  | "webp";

export type ChatIntent =
  | { kind: "convert"; target: ChatTargetFormat }
  | { kind: "merge" }
  | {
      kind: "split";
      mode: "every-page" | "every-n" | "ranges";
      pagesPerFile?: number;
      ranges?: string;
    }
  | { kind: "extract"; ranges: string }
  | { kind: "rotate"; angle: 90 | 180 | 270 }
  | { kind: "compress"; mode: "low" | "balanced" | "high" }
  | { kind: "help" }
  | { kind: "unknown"; reason: string };

/** Classify a file from its name (and optional MIME type). */
export function chatFileKind(fileName: string, mimeType = ""): ChatFileKind {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  if (extension === "pdf" || mimeType === "application/pdf") return "pdf";
  if (["doc", "docx", "rtf", "odt"].includes(extension)) return "word";
  if (["xls", "xlsx", "ods", "csv"].includes(extension)) return "excel";
  if (["ppt", "pptx", "odp"].includes(extension)) return "powerpoint";
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(extension)) return "image";
  if (extension === "md" || extension === "markdown") return "markdown";
  if (["html", "htm"].includes(extension)) return "html";
  if (["txt", "text", "log"].includes(extension)) return "text";
  return "unknown";
}

const TARGET_PATTERNS: Array<[ChatTargetFormat, RegExp]> = [
  ["docx", /\b(?:to|into|as)\s+(?:a\s+)?(?:word|docx|doc)\b/],
  ["xlsx", /\b(?:to|into|as)\s+(?:a\s+)?(?:excel|xlsx|xls|spreadsheet)\b/],
  ["pptx", /\b(?:to|into|as)\s+(?:a\s+)?(?:powerpoint|pptx|ppt|slides?)\b/],
  ["jpg", /\b(?:to|into|as)\s+(?:a\s+)?(?:jpe?g|jpg)\b/],
  ["png", /\b(?:to|into|as)\s+(?:a\s+)?png\b/],
  ["webp", /\b(?:to|into|as)\s+(?:a\s+)?webp\b/],
  ["pdf", /\b(?:to|into|as)\s+(?:a\s+)?pdf\b/],
];

/** PDF-output conversions also match "convert/make/turn ... pdf" without "to". */
const PDF_LOOSE = /\b(?:pdf)\b/;
const CONVERT_VERB = /\b(?:convert|make|turn|create|export|produce|transform|give|get)\b/;

function detectTarget(message: string): ChatTargetFormat | null {
  for (const [target, pattern] of TARGET_PATTERNS) {
    if (pattern.test(message)) return target;
  }
  // "convert this to pdf" is covered above; "convert this pdf"? - only treat
  // a bare pdf mention as a target when a conversion verb is present and no
  // "to X" matched, to avoid misreading "pdf to word" sources.
  if (PDF_LOOSE.test(message) && CONVERT_VERB.test(message)) return "pdf";
  return null;
}

function detectRotateAngle(message: string): 90 | 180 | 270 {
  const degrees = message.match(/(\d{2,3})\s*(?:degrees|degree|deg|°)/);
  if (degrees) {
    const value = Number(degrees[1]);
    if (value === 90 || value === 180 || value === 270) return value;
  }
  if (/\b(?:counterclockwise|anti-?clockwise|left)\b/.test(message)) return 270;
  if (/\b(?:upside|flip|invert)\b/.test(message)) return 180;
  return 90;
}

function detectCompressMode(message: string): "low" | "balanced" | "high" {
  if (/\b(?:high|strong|max(?:imum)?|extreme|aggressive|smallest)\b/.test(message)) return "high";
  if (/\b(?:light|low|gentle|mild|slight)\b/.test(message)) return "low";
  return "balanced";
}

/** "every 5 pages", "5 pages per file" -> every-n */
function detectSplitMode(
  message: string,
): { mode: "every-page" | "every-n" | "ranges"; pagesPerFile?: number; ranges?: string } {
  const everyN =
    message.match(/every\s+(\d{1,3})\s*pages?/) ??
    message.match(/(\d{1,3})\s*pages?\s*(?:per|each)\s*(?:file|pdf|document)/);
  if (everyN) {
    const count = Number(everyN[1]);
    if (count >= 1) return { mode: "every-n", pagesPerFile: count };
  }
  const ranges = message.match(/pages?\s+((?:\d+\s*(?:-|to|–)\s*\d+|\d+)(?:\s*,\s*(?:\d+\s*(?:-|to|–)\s*\d+|\d+))*)/);
  if (ranges && /\b(?:split|separate|break)\b/.test(message)) {
    return { mode: "ranges", ranges: ranges[1].replace(/\s*to\s*|–/g, "-").replace(/\s+/g, "") };
  }
  return { mode: "every-page" };
}

function detectExtractRanges(message: string): string | null {
  const ranges = message.match(
    /pages?\s+((?:\d+\s*(?:-|to|–)\s*\d+|\d+)(?:\s*(?:,|and)\s*(?:\d+\s*(?:-|to|–)\s*\d+|\d+))*)/,
  );
  if (!ranges) return null;
  return ranges[1].replace(/\s*to\s*|\s*and\s*|–/g, (match) =>
    match.includes("and") ? "," : "-",
  );
}

/**
 * Parse a chat message into an intent. `files` carries the kinds of the
 * files attached to the message, so "convert this to pdf" resolves against
 * what is actually attached.
 */
export function parseChatIntent(
  rawMessage: string,
  files: Array<{ name: string; kind: ChatFileKind }>,
): ChatIntent {
  const message = rawMessage.toLowerCase().trim();
  const hasFiles = files.length > 0;
  const kinds = new Set(files.map((file) => file.kind));

  if (!message && !hasFiles) {
    return { kind: "help" };
  }
  if (/\b(?:help|what can you do|how do i|capabilities|commands)\b/.test(message)) {
    return { kind: "help" };
  }

  // A detected target format wins over generic verbs ("turn this into
  // PowerPoint" must convert, not rotate), except merge/split/extract which
  // have their own explicit keywords and never carry a target.
  const target = detectTarget(message);

  // Merge --------------------------------------------------------------
  if (!target && /\b(?:merge|combine|join)\b/.test(message)) {
    return { kind: "merge" };
  }

  // Split --------------------------------------------------------------
  if (/\b(?:split|separate|break(?:\s+up)?)\b/.test(message)) {
    return { kind: "split", ...detectSplitMode(message) };
  }

  // Extract ------------------------------------------------------------
  if (/\b(?:extract|pull|take)\b/.test(message) && /\bpages?\b/.test(message)) {
    const ranges = detectExtractRanges(message);
    if (ranges) return { kind: "extract", ranges };
    return { kind: "unknown", reason: "Tell me which pages to extract, for example: extract pages 2-4." };
  }

  // Rotate -------------------------------------------------------------
  if (!target && /\b(?:rotate|turn)\b/.test(message)) {
    return { kind: "rotate", angle: detectRotateAngle(message) };
  }

  // Compress -----------------------------------------------------------
  if (!target && /\b(?:compress|shrink|reduce|smaller|optimi[sz]e)\b/.test(message)) {
    return { kind: "compress", mode: detectCompressMode(message) };
  }

  // Convert ------------------------------------------------------------
  if (target) {
    if (target === "pdf") {
      const convertible = ["word", "excel", "powerpoint", "image", "text", "markdown", "html"];
      if (!hasFiles) {
        return {
          kind: "unknown",
          reason: "Attach the file you want converted to PDF, then send the command.",
        };
      }
      if (kinds.has("pdf") && kinds.size === 1) {
        return {
          kind: "unknown",
          reason: "The attached file is already a PDF. Tell me a target format, for example: convert this to Word.",
        };
      }
      if (![...kinds].some((kind) => convertible.includes(kind))) {
        return {
          kind: "unknown",
          reason: "I can build PDFs from Word, Excel, PowerPoint, images, TXT, Markdown and HTML files. None of the attached files match.",
        };
      }
      return { kind: "convert", target: "pdf" };
    }
    // PDF sources are required for Word/Excel/PowerPoint/JPG/PNG/WEBP targets.
    if (!hasFiles) {
      return {
        kind: "unknown",
        reason: `Attach the file you want converted to ${target.toUpperCase()}, then send the command.`,
      };
    }
    if (!kinds.has("pdf") && target !== "jpg" && target !== "png" && target !== "webp") {
      return {
        kind: "unknown",
        reason: `${target.toUpperCase()} output needs a PDF as the source. Attach a PDF file first.`,
      };
    }
    if (
      (target === "jpg" || target === "png" || target === "webp") &&
      kinds.has("pdf")
    ) {
      // PDF to images: render PDF pages as JPG/PNG.
      return { kind: "convert", target };
    }
    if (target === "jpg" || target === "png" || target === "webp") {
      if (![...kinds].some((kind) => kind === "image")) {
        return {
          kind: "unknown",
          reason: `${target.toUpperCase()} output needs image files (or a PDF to render pages from).`,
        };
      }
      return { kind: "convert", target };
    }
    return { kind: "convert", target };
  }

  if (hasFiles) {
    return {
      kind: "unknown",
      reason:
        'I did not find a conversion command. Try phrases like "convert this to PDF", "PDF to Word", "merge these", "split every page" or "compress". Type "help" for the full list.',
    };
  }
  return {
    kind: "unknown",
    reason:
      "Attach one or more files, then tell me what to do with them. Type \"help\" to see everything I can run.",
  };
}

/** Parse "1-3, 5" into 0-based page indices: [0,1,2,4]. */
export function parseRangesToIndices(ranges: string, pageCount: number): number[] {
  const indices: number[] = [];
  for (const part of ranges.split(",")) {
    const segment = part.trim();
    const span = segment.match(/^(\d+)\s*-\s*(\d+)$/);
    if (span) {
      const start = Math.max(1, Number(span[1]));
      const end = Math.min(pageCount, Number(span[2]));
      for (let page = start; page <= end; page += 1) indices.push(page - 1);
      continue;
    }
    const single = segment.match(/^(\d+)$/);
    if (single) {
      const page = Number(single[1]);
      if (page >= 1 && page <= pageCount) indices.push(page - 1);
    }
  }
  return [...new Set(indices)].sort((a, b) => a - b);
}
