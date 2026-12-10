import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { buildMarkdownBlocks } from "./pdf-structure";
import { extractPdfPages } from "./pdf-text-model";
import type {
  PdfImageReference,
  PdfMarkdownBlock,
  PdfMarkdownOptions,
  PdfMarkdownProgress,
  PdfMarkdownResult,
  PdfPageMapEntry,
  PdfPageModel,
  PdfTable,
  PdfTextBlock,
  PdfTextRun,
} from "./pdf-markdown-types";

interface RunOptions {
  onProgress?: (progress: PdfMarkdownProgress) => void;
  signal?: AbortSignal;
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF to Markdown was cancelled.");
  }
}

/** Escape document text so it cannot introduce unintended Markdown or HTML. */
export function escapeMarkdownText(input: string): string {
  let text = input
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
  text = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\\/g, "\\\\")
    .replace(/([`*_[\]{}])/g, "\\$1")
    .replace(/#/g, "\\#")
    .replace(/\|/g, "\\|");
  text = text.replace(/^(\s*)([-+>])/, "$1\\$2");
  text = text.replace(/^(\s*)(\d+)\.(?=\s)/, "$1$2\\.");
  return text;
}

export function safeLinkUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) return null;
    return raw
      .replace(/\s/g, "%20")
      .replace(/\(/g, "%28")
      .replace(/\)/g, "%29");
  } catch {
    return null;
  }
}

function escapeTableCell(value: string): string {
  return escapeMarkdownText(value).replace(/\n/g, " ");
}

export function renderMarkdownTable(table: PdfTable): string {
  const width = Math.max(...table.rows.map((row) => row.length));
  const rows = table.rows.map((row) => [
    ...row,
    ...Array.from({ length: width - row.length }, () => ""),
  ]);
  if (rows.length === 0 || width === 0) return "";
  const header = rows[0].map(escapeTableCell);
  const separator = Array.from({ length: width }, () => "---");
  const body = rows.slice(1).map((row) => row.map(escapeTableCell));
  return [
    `| ${header.join(" | ")} |`,
    `| ${separator.join(" | ")} |`,
    ...body.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

function pageMarker(page: number, mode: PdfMarkdownOptions["pageMarkerMode"]): string {
  if (mode === "comments") return `<!-- apos:page ${page} -->`;
  if (mode === "visible") return `## Page ${page}`;
  return "";
}

function imageReference(page: number, image: PdfImageReference): string {
  if (image.dataUrl) {
    return `![Image from page ${page}](${image.dataUrl})`;
  }
  const position =
    image.y0 !== undefined && image.x0 !== undefined
      ? ` at x ${Math.round(image.x0)}, y ${Math.round(image.y0)}`
      : "";
  const dimensions =
    image.width && image.height
      ? `, ${image.width} × ${image.height} px`
      : "";
  return `> [Image reference: page ${page}, image ${image.index}${position}${dimensions} — the image could not be decoded in this browser]`;
}

/**
 * Render styled runs to markdown: inline links become `[text](url)` and
 * bold fragments become `**text**`. Runs concatenate to the block text, so
 * merged continuation lines keep their links in markdown as well.
 */
function renderStyledRuns(runs: PdfTextRun[]): string {
  return runs
    .map((run) => {
      // escapeMarkdownText trims, so keep each run's boundary whitespace
      // outside the styled fragment to preserve inter-run spacing.
      const lead = /^\s*/.exec(run.text)?.[0] ?? "";
      const trail = /\s*$/.exec(run.text)?.[0] ?? "";
      const text = escapeMarkdownText(run.text);
      const url = run.url ? safeLinkUrl(run.url) : undefined;
      let inner = url ? `[${text}](${url})` : text;
      if (run.bold && text) inner = `**${text}**`;
      return `${lead}${inner}${trail}`;
    })
    .join("");
}

function renderTextBlock(block: PdfTextBlock): string {
  if (block.kind === "heading") {
    const level = block.level ?? 1;
    return `${"#".repeat(level)} ${escapeMarkdownText(block.text)}`;
  }
  if (block.kind === "list") {
    const indent = "  ".repeat(block.depth ?? 0);
    const marker = block.ordered ? `${block.marker ?? "1"}.` : "-";
    const body =
      block.runs && block.runs.length > 0
        ? renderStyledRuns(block.runs)
        : escapeMarkdownText(block.text);
    return `${indent}${marker} ${body}`;
  }
  if (block.runs && block.runs.length > 0) {
    const rendered = renderStyledRuns(block.runs);
    if (rendered.trim()) return rendered;
  }
  const text = escapeMarkdownText(block.text);
  if (block.linkUrl) {
    const url = safeLinkUrl(block.linkUrl);
    if (url) return `[${text}](${url})`;
  }
  return text;
}

export function renderMarkdown(
  pages: PdfPageModel[],
  blocks: PdfMarkdownBlock[],
  emptyPages: number[],
  options: PdfMarkdownOptions,
): string {
  const sections: string[] = [];
  const empty = new Set(emptyPages);
  for (const page of pages) {
    const marker = pageMarker(page.pageNumber, options.pageMarkerMode);
    const pageBlocks = blocks
      .filter((block) => block.page === page.pageNumber)
      .sort((a, b) => a.order - b.order);
    const content: string[] = [];
    let listLines: string[] = [];
    const flushListLines = () => {
      if (listLines.length > 0) {
        content.push(listLines.join("\n"));
        listLines = [];
      }
    };
    for (const block of pageBlocks) {
      if (block.kind === "list") {
        // A bare bullet marker that never received its text renders nothing.
        if (block.text.trim().length === 0) continue;
        listLines.push(renderTextBlock(block));
        continue;
      }
      flushListLines();
      if (block.kind === "table") {
        const table = renderMarkdownTable(block.table);
        if (table) content.push(table);
      } else if (block.kind === "image") {
        content.push(imageReference(page.pageNumber, block.image));
      } else {
        content.push(renderTextBlock(block));
      }
    }
    flushListLines();
    if (content.length === 0 && empty.has(page.pageNumber)) {
      content.push("> _No extractable text on this page._");
    }
    const section = [marker, ...content].filter(Boolean).join("\n\n");
    if (section) sections.push(section);
  }
  return `${sections.join("\n\n").trim()}\n`;
}

/** Reject output that accidentally contains unsafe HTML or URL syntax. */
export function validateMarkdownOutput(markdown: string): void {
  if (!markdown.trim()) {
    throw new ConversionError(
      "no-extractable-text",
      "No Markdown was generated.",
    );
  }
  if (/<script|<iframe|<object|<embed|onerror\s*=|onload\s*=/i.test(markdown)) {
    throw new ConversionError(
      "output-invalid",
      "The generated Markdown contained unsafe HTML and was rejected.",
    );
  }
  // Image data URLs are allowed; any other data: or executable scheme in
  // link syntax is rejected.
  if (
    /(^|[^\\])\]\((?:javascript|file|vbscript):|(^|[^\\])\]\(data:(?!image\/(?:png|jpeg|jpg|gif|webp);base64,)/i.test(
      markdown,
    )
  ) {
    throw new ConversionError(
      "output-invalid",
      "The generated Markdown contained an unsafe link and was rejected.",
    );
  }
}

function countWords(markdown: string): number {
  return markdown.split(/\s+/).filter(Boolean).length;
}

export async function convertPdfToMarkdown(
  file: File,
  options: PdfMarkdownOptions,
  { onProgress, signal }: RunOptions = {},
): Promise<PdfMarkdownResult> {
  checkAbort(signal);
  const extraction = await extractPdfPages(file, options, { onProgress, signal });
  checkAbort(signal);

  const selectedPages = extraction.pages.map((page) => page.pageNumber);
  const hasText = extraction.pages.some((page) => page.items.length > 0);
  if (!hasText) {
    throw new ConversionError(
      "no-extractable-text",
      "No selectable text was found. This PDF may be scanned or image-only; use OCR PDF before converting to Markdown.",
    );
  }

  onProgress?.({
    phase: "processing",
    percent: 90,
    message: "Reconstructing paragraphs, headings, lists and tables.",
  });
  const structure = buildMarkdownBlocks(extraction.pages, options);
  checkAbort(signal);

  onProgress?.({
    phase: "finalizing",
    percent: 96,
    message: "Rendering safe Markdown.",
  });
  const markdown = renderMarkdown(
    extraction.pages,
    structure.blocks,
    structure.emptyPages,
    options,
  );
  validateMarkdownOutput(markdown);
  if (markdown.length > CONVERSION_LIMITS.pdfToMarkdownMaxOutputCharacters) {
    throw new ConversionError(
      "output-too-large",
      `The generated Markdown exceeds ${CONVERSION_LIMITS.pdfToMarkdownMaxOutputCharacters.toLocaleString()} characters. Split the PDF before converting.`,
    );
  }
  const bytes = new TextEncoder().encode(markdown);
  if (bytes.byteLength > CONVERSION_LIMITS.pdfToMarkdownMaxOutputBytes) {
    throw new ConversionError(
      "output-too-large",
      `The generated Markdown exceeds ${CONVERSION_LIMITS.pdfToMarkdownMaxOutputBytes / (1024 * 1024)} MB. Split the PDF before converting.`,
    );
  }

  const warnings: ConversionWarning[] = [
    ...extraction.warnings,
    ...structure.warnings,
    {
      code: "hidden-text",
      message:
        "Text extraction can include hidden or occluded text. A visual overlay or black rectangle is not secure redaction; use Secure Redact PDF when content must be permanently removed.",
    },
    {
      code: "layout-heuristic",
      message:
        "Reading order, headings and lists are reconstructed heuristically. Complex layouts may differ from the visual page.",
    },
  ];
  if (structure.emptyPages.length > 0) {
    warnings.push({
      code: "empty-pages",
      message: `No selectable text was found on page(s) ${structure.emptyPages.join(", ")}. Those pages are marked in the output.`,
    });
  }

  const headings = structure.blocks.filter((block) => block.kind === "heading").length;
  const paragraphs = structure.blocks.filter((block) => block.kind === "paragraph").length;
  const lists = structure.blocks.filter((block) => block.kind === "list").length;
  const images = structure.blocks.filter((block) => block.kind === "image").length;
  const links = structure.blocks.reduce((count, block) => {
    if (block.kind === "table" || block.kind === "image") return count;
    const runUrls = new Set(
      (block.runs ?? []).filter((run) => run.url).map((run) => run.url),
    );
    return count + Math.max(block.linkUrl ? 1 : 0, runUrls.size);
  }, 0);
  const pageMap: PdfPageMapEntry[] = structure.pageMap;
  const summary: Record<string, unknown> = {
    pages: extraction.pageCount,
    selectedPages: selectedPages.length,
    characters: markdown.length,
    words: countWords(markdown),
    headings,
    paragraphs,
    lists,
    tables: structure.tableCount,
    links,
    images,
    emptyPages: structure.emptyPages.length,
    warnings: warnings.length,
    outputBytes: bytes.byteLength,
  };

  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "Markdown is ready.",
  });

  return {
    markdown,
    bytes,
    name: `${sanitizeBaseName(file.name)}.md`,
    mimeType: "text/markdown",
    pageCount: extraction.pageCount,
    selectedPages,
    emptyPages: structure.emptyPages,
    warnings,
    summary,
    pageMap,
  };
}
