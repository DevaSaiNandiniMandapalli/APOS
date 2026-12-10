import { ConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import { sanitizeBaseName } from "@/core/files/file-naming";
import { buildMarkdownBlocks } from "@/core/markdown/pdf-structure";
import { extractPdfPages } from "@/core/markdown/pdf-text-model";
import { safeLinkUrl } from "@/core/markdown/pdf-markdown";
import type {
  PdfImageReference,
  PdfMarkdownBlock,
  PdfMarkdownOptions,
  PdfMarkdownProgress,
  PdfPageMapEntry,
  PdfPageModel,
  PdfTable,
  PdfTextBlock,
} from "@/core/markdown/pdf-markdown-types";

export interface PdfHtmlResult {
  html: string;
  bytes: Uint8Array;
  name: string;
  mimeType: "text/html";
  pageCount: number;
  selectedPages: number[];
  emptyPages: number[];
  warnings: ConversionWarning[];
  summary: Record<string, unknown>;
  pageMap: PdfPageMapEntry[];
}

interface RunOptions {
  onProgress?: (progress: PdfMarkdownProgress) => void;
  signal?: AbortSignal;
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "PDF to HTML was cancelled.");
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/\u0000/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(raw: string | undefined): string | null {
  if (!raw) return null;
  const url = safeLinkUrl(raw);
  return url ? escapeHtml(url) : null;
}

/**
 * Render a text block with its styled runs: fragments carrying a link target
 * become anchors, bold fragments become strong text. Falls back to the flat
 * block text when the block carries no run information.
 */
function renderText(block: PdfTextBlock, preserveLinks: boolean): string {
  if (preserveLinks && block.runs && block.runs.length > 0) {
    return block.runs
      .map((run) => {
        const text = escapeHtml(run.text);
        const body = run.bold ? `<strong>${text}</strong>` : text;
        if (run.url) {
          const href = safeHref(run.url);
          if (href) {
            return `<a href="${href}" rel="noopener noreferrer">${body}</a>`;
          }
        }
        return body;
      })
      .join("");
  }
  const text = escapeHtml(block.text);
  if (preserveLinks && block.linkUrl) {
    const href = safeHref(block.linkUrl);
    if (href) {
      return `<a href="${href}" rel="noopener noreferrer">${text}</a>`;
    }
  }
  return text;
}

function renderTable(table: PdfTable): string {
  const width = Math.max(...table.rows.map((row) => row.length));
  if (width === 0 || table.rows.length === 0) return "";
  const rows = table.rows.map((row) => [
    ...row,
    ...Array.from({ length: width - row.length }, () => ""),
  ]);
  const header = rows[0]
    .map((cell) => `<th>${escapeHtml(cell)}</th>`)
    .join("");
  const body = rows
    .slice(1)
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`,
    )
    .join("");
  return `<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
}

function imageReference(page: number, image: { index: number; width?: number; height?: number }): string {
  const dimensions =
    image.width && image.height
      ? `${image.width} x ${image.height} px`
      : "dimensions unavailable";
  return `<figure class="image-ref" data-page="${page}"><figcaption>Image reference: page ${page}, image ${image.index}, ${escapeHtml(
    dimensions,
  )}. The image could not be decoded in this browser.</figcaption></figure>`;
}

/**
 * Render an image block. Decoded images become real <img> elements; a
 * header photo (upper part of the page, right of centre) floats right so
 * the section reads like the source layout. Undecoded images fall back to
 * a positioned reference note.
 */
function imageBlock(page: PdfPageModel, image: PdfImageReference): string {
  if (!image.dataUrl) return imageReference(page.pageNumber, image);
  const dimensions =
    image.width && image.height
      ? ` width="${image.width}" height="${image.height}"`
      : "";
  const floatsRight =
    image.y1 !== undefined &&
    image.x0 !== undefined &&
    page.width > 0 &&
    image.y1 <= page.height * 0.35 &&
    image.x0 >= page.width * 0.45;
  const classes = floatsRight ? "image-embed image-side" : "image-embed";
  return `<figure class="${classes}" data-page="${page.pageNumber}"><img src="${image.dataUrl}" alt="Image from page ${page.pageNumber}"${dimensions} loading="lazy" /></figure>`;
}

function pageMarker(page: number, mode: PdfMarkdownOptions["pageMarkerMode"]): string {
  if (mode === "comments") return `<!-- apos:page ${page} -->`;
  if (mode === "visible") return `<p class="page-label">Page ${page}</p>`;
  return "";
}

function renderPage(
  page: PdfPageModel,
  blocks: PdfMarkdownBlock[],
  empty: Set<number>,
  options: PdfMarkdownOptions,
): string {
  const content: string[] = [];
  let listItems: string[] = [];
  let listOrdered: boolean | null = null;

  const flushList = () => {
    if (listItems.length === 0) return;
    const tag = listOrdered ? "ol" : "ul";
    content.push(`<${tag}>${listItems.join("")}</${tag}>`);
    listItems = [];
    listOrdered = null;
  };

  const pageBlocks = blocks
    .filter((block) => block.page === page.pageNumber)
    .sort((a, b) => a.order - b.order);

  for (const block of pageBlocks) {
    if (block.kind === "list") {
      // A bare bullet marker that never received its text renders nothing.
      if (block.text.trim().length === 0) continue;
      if (listOrdered !== null && listOrdered !== block.ordered) flushList();
      listOrdered = block.ordered ?? false;
      const depth = Math.min(4, Math.max(0, block.depth ?? 0));
      listItems.push(
        `<li class="list-depth-${depth}">${renderText(
          block,
          options.preserveLinks,
        )}</li>`,
      );
      continue;
    }
    flushList();
    if (block.kind === "table") {
      const table = renderTable(block.table);
      if (table) content.push(table);
    } else if (block.kind === "image") {
      content.push(imageBlock(page, block.image));
    } else if (block.kind === "heading") {
      const level = Math.min(3, Math.max(1, block.level ?? 1));
      content.push(
        `<h${level}>${renderText(block, options.preserveLinks)}</h${level}>`,
      );
    } else {
      content.push(
        `<p>${renderText(block, options.preserveLinks)}</p>`,
      );
    }
  }
  flushList();

  if (content.length === 0 && empty.has(page.pageNumber)) {
    content.push(
      '<p class="empty-page">No extractable text on this page.</p>',
    );
  }

  const marker = pageMarker(page.pageNumber, options.pageMarkerMode);
  return [
    marker,
    `<section class="page" id="page-${page.pageNumber}" data-page="${page.pageNumber}">`,
    content.join("\n"),
    "</section>",
  ]
    .filter(Boolean)
    .join("\n");
}

const HTML_STYLE = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
html { background: #eef0f3; }
body { margin: 0; color: #17181c; background: #eef0f3; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; line-height: 1.55; }
main { max-width: 52rem; margin: 0 auto; padding: 1.25rem; }
.page { background: #fff; border: 1px solid #d7dbe2; border-radius: 8px; padding: 2rem; margin: 1rem 0; }
.page-label { margin: 0 0 1rem; color: #6b7280; font-size: .8rem; text-transform: uppercase; letter-spacing: .08em; }
h1, h2, h3 { color: #111318; line-height: 1.25; }
h1 { font-size: 1.8rem; } h2 { font-size: 1.35rem; } h3 { font-size: 1.1rem; }
p { margin: .55rem 0; }
a { color: #1f3a93; }
ul, ol { margin: .5rem 0; padding-left: 1.4rem; }
li { margin: .2rem 0; }
.list-depth-1 { margin-left: 1rem; } .list-depth-2 { margin-left: 2rem; }
.list-depth-3 { margin-left: 3rem; } .list-depth-4 { margin-left: 4rem; }
table { width: 100%; border-collapse: collapse; margin: .8rem 0; font-size: .92rem; }
th, td { border: 1px solid #cfd4dc; padding: .4rem .5rem; text-align: left; vertical-align: top; }
th { background: #f2f4f7; font-weight: 650; }
.image-ref { margin: .8rem 0; padding: .6rem .75rem; border-left: 3px solid #b42318; background: #fff5f4; color: #5f2b25; font-size: .85rem; }
.image-embed { margin: .8rem 0; }
.image-embed img { max-width: 100%; height: auto; border-radius: 4px; }
.image-embed.image-side { float: right; margin: 0 0 .75rem .9rem; }
.page { overflow-wrap: break-word; }
.page::after { content: ""; display: block; clear: both; }
.empty-page { color: #6b7280; font-style: italic; }
@media print {
  html, body { background: #fff; }
  main { max-width: none; padding: 0; }
  .page { border: 0; border-radius: 0; margin: 0; padding: 0; break-after: page; }
  .page:last-child { break-after: auto; }
  a { color: #1f3a93; }
}
`.trim();

export function renderHtml(
  pages: PdfPageModel[],
  blocks: PdfMarkdownBlock[],
  emptyPages: number[],
  options: PdfMarkdownOptions,
  title: string,
): string {
  const empty = new Set(emptyPages);
  const body = pages
    .map((page) => renderPage(page, blocks, empty, options))
    .join("\n");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="APOS">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; object-src 'none'">
<title>${escapeHtml(title)}</title>
<style>${HTML_STYLE}</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;
}

export function validateHtmlOutput(html: string): void {
  if (!html.trim()) {
    throw new ConversionError("no-extractable-text", "No HTML was generated.");
  }
  if (/<script|<iframe|<object|<embed|onerror\s*=|onload\s*=/i.test(html)) {
    throw new ConversionError(
      "output-invalid",
      "The generated HTML contained unsafe active content and was rejected.",
    );
  }
  if (/href\s*=\s*["']?(?:javascript|data|file|vbscript):/i.test(html)) {
    throw new ConversionError(
      "output-invalid",
      "The generated HTML contained an unsafe link and was rejected.",
    );
  }
}

function countWords(html: string): number {
  return html
    .replace(/<[^>]+>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

export async function convertPdfToHtml(
  file: File,
  options: PdfMarkdownOptions,
  { onProgress, signal }: RunOptions = {},
): Promise<PdfHtmlResult> {
  checkAbort(signal);
  const extraction = await extractPdfPages(file, options, { onProgress, signal });
  checkAbort(signal);

  const selectedPages = extraction.pages.map((page) => page.pageNumber);
  const hasText = extraction.pages.some((page) => page.items.length > 0);
  if (!hasText) {
    throw new ConversionError(
      "no-extractable-text",
      "No selectable text was found. This PDF may be scanned or image-only; use OCR PDF before converting to HTML.",
    );
  }

  onProgress?.({
    phase: "processing",
    percent: 90,
    message: "Reconstructing semantic HTML.",
  });
  const structure = buildMarkdownBlocks(extraction.pages, options);
  checkAbort(signal);

  onProgress?.({
    phase: "finalizing",
    percent: 96,
    message: "Rendering safe HTML.",
  });
  const title = `${sanitizeBaseName(file.name)} - APOS HTML`;
  const html = renderHtml(
    extraction.pages,
    structure.blocks,
    structure.emptyPages,
    options,
    title,
  );
  validateHtmlOutput(html);
  if (html.length > CONVERSION_LIMITS.pdfToHtmlMaxOutputCharacters) {
    throw new ConversionError(
      "output-too-large",
      `The generated HTML exceeds ${CONVERSION_LIMITS.pdfToHtmlMaxOutputCharacters.toLocaleString()} characters. Split the PDF before converting.`,
    );
  }
  const bytes = new TextEncoder().encode(html);
  if (bytes.byteLength > CONVERSION_LIMITS.pdfToHtmlMaxOutputBytes) {
    throw new ConversionError(
      "output-too-large",
      `The generated HTML exceeds ${CONVERSION_LIMITS.pdfToHtmlMaxOutputBytes / (1024 * 1024)} MB. Split the PDF before converting.`,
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
      code: "html-approximation",
      message:
        "HTML preserves semantic structure and page sections, not exact PDF layout. Complex columns, absolute positioning and merged tables may differ.",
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
  const summary: Record<string, unknown> = {
    pages: extraction.pageCount,
    selectedPages: selectedPages.length,
    characters: html.length,
    words: countWords(html),
    headings,
    paragraphs,
    lists,
    tables: structure.tableCount,
    links,
    images,
    emptyPages: structure.emptyPages.length,
    warnings: warnings.length,
    outputBytes: bytes.byteLength,
    mode: "browser-local-html",
  };

  onProgress?.({
    phase: "finalizing",
    percent: 100,
    message: "HTML is ready.",
  });

  return {
    html,
    bytes,
    name: `${sanitizeBaseName(file.name)}.html`,
    mimeType: "text/html",
    pageCount: extraction.pageCount,
    selectedPages,
    emptyPages: structure.emptyPages,
    warnings,
    summary,
    pageMap: structure.pageMap,
  };
}
