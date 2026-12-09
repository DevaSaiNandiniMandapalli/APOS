import type { Token } from "markdown-it";

/**
 * Convert markdown-it tokens into a pdfmake document definition.
 *
 * This is intentionally not HTML-to-PDF. Raw HTML is ignored, external images
 * are represented by alt text only, and no resource loader is involved.
 */

type PdfNode = Record<string, unknown> | string;

export interface MarkdownPdfOptions {
  pageSize: "A4" | "LETTER" | "LEGAL";
  orientation: "portrait" | "landscape";
  margin: number;
  header: string;
  footer: string;
  pageNumbers: boolean;
}

export interface MarkdownBuildStats {
  headings: number;
  tables: number;
  codeBlocks: number;
  links: number;
  words: number;
}

export interface MarkdownBuildResult {
  definition: Record<string, unknown>;
  warnings: string[];
  stats: MarkdownBuildStats;
}

interface BuildContext {
  warnings: Set<string>;
  stats: MarkdownBuildStats;
  contentWidth: number;
}

const PAGE_WIDTHS: Record<MarkdownPdfOptions["pageSize"], number> = {
  A4: 595.28,
  LETTER: 612,
  LEGAL: 612,
};

const PAGE_HEIGHTS: Record<MarkdownPdfOptions["pageSize"], number> = {
  A4: 841.89,
  LETTER: 792,
  LEGAL: 1008,
};

const ACCENT = "#B42318";
const INK = "#222222";
const MUTED = "#5F636B";

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  link?: string;
  color?: string;
  background?: string;
  font?: string;
  decoration?: string;
}

function safeLink(href: string | null): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  return null;
}

function inlineText(token: Token, style: InlineStyle): PdfNode {
  return { text: token.content, ...style };
}

function parseInline(
  tokens: Token[],
  start: number,
  stopType: string | null,
  style: InlineStyle,
  ctx: BuildContext,
): { nodes: PdfNode[]; index: number } {
  const nodes: PdfNode[] = [];
  let index = start;
  while (index < tokens.length) {
    const token = tokens[index];
    if (stopType && token.type === stopType) {
      return { nodes, index };
    }
    switch (token.type) {
      case "text":
        if (token.content) nodes.push(inlineText(token, style));
        index += 1;
        break;
      case "code_inline":
        nodes.push({
          text: token.content,
          font: "Courier",
          background: "#F2F2F2",
          ...style,
        });
        index += 1;
        break;
      case "strong_open": {
        const inner = parseInline(tokens, index + 1, "strong_close", { ...style, bold: true }, ctx);
        nodes.push(...inner.nodes);
        index = inner.index + 1;
        break;
      }
      case "em_open": {
        const inner = parseInline(tokens, index + 1, "em_close", { ...style, italics: true }, ctx);
        nodes.push(...inner.nodes);
        index = inner.index + 1;
        break;
      }
      case "s_open": {
        const inner = parseInline(tokens, index + 1, "s_close", { ...style, decoration: "lineThrough" }, ctx);
        nodes.push(...inner.nodes);
        index = inner.index + 1;
        break;
      }
      case "link_open": {
        const rawHref = token.attrGet("href");
        const href = safeLink(typeof rawHref === "string" ? rawHref : null);
        if (!href) {
          ctx.warnings.add(
            "A link using an unsupported scheme was converted to plain text.",
          );
        } else {
          ctx.stats.links += 1;
        }
        const inner = parseInline(
          tokens,
          index + 1,
          "link_close",
          href
            ? { ...style, link: href, color: ACCENT, decoration: "underline" }
            : style,
          ctx,
        );
        nodes.push(...inner.nodes);
        index = inner.index + 1;
        break;
      }
      case "image": {
        const alt = token.content?.trim();
        nodes.push({
          text: alt ? `[Image: ${alt}]` : "[Image omitted]",
          italics: true,
          color: MUTED,
        });
        ctx.warnings.add(
          "Images in Markdown are not loaded. Alt text is shown instead so APOS never fetches an external resource.",
        );
        index += 1;
        break;
      }
      case "softbreak":
        nodes.push(" ");
        index += 1;
        break;
      case "hardbreak":
        nodes.push("\n");
        index += 1;
        break;
      case "html_inline":
        // Raw HTML is not executed or rendered. Keep any literal text safe.
        if (token.content.trim()) {
          nodes.push({ text: token.content, color: MUTED });
          ctx.warnings.add("Inline HTML was converted to plain text, not rendered.");
        }
        index += 1;
        break;
      default:
        index += 1;
    }
  }
  return { nodes, index };
}

function headingNode(
  tag: string,
  nodes: PdfNode[],
  ctx: BuildContext,
): PdfNode {
  ctx.stats.headings += 1;
  const level = Number(tag.replace("h", "")) || 3;
  const sizes: Record<number, number> = { 1: 23, 2: 18, 3: 15, 4: 13, 5: 12, 6: 11 };
  const isTop = level <= 2;
  return {
    text: nodes,
    fontSize: sizes[level] ?? 12,
    bold: true,
    color: level === 1 ? ACCENT : INK,
    lineHeight: 1.15,
    margin: [0, isTop ? 14 : 10, 0, level === 1 ? 10 : 6],
    keepWithNext: true,
  };
}

function paragraphNode(nodes: PdfNode[]): PdfNode {
  return {
    text: nodes,
    margin: [0, 0, 0, 7],
    lineHeight: 1.35,
  };
}

function listItem(nodes: PdfNode[]): PdfNode {
  if (nodes.length === 1) return nodes[0];
  return { stack: nodes };
}

function parseList(
  tokens: Token[],
  start: number,
  closeType: string,
  ordered: boolean,
  ctx: BuildContext,
): { node: PdfNode; index: number } {
  const items: PdfNode[] = [];
  let index = start;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token.type === closeType) {
      return {
        node: ordered
          ? {
              ol: items,
              margin: [0, 0, 0, 8],
              markerColor: ACCENT,
            }
          : {
              ul: items,
              margin: [0, 0, 0, 8],
              markerColor: ACCENT,
            },
        index: index + 1,
      };
    }
    if (token.type === "list_item_open") {
      const inner = parseBlocks(tokens, index + 1, "list_item_close", ctx);
      items.push(listItem(inner.nodes));
      index = inner.index + 1;
      continue;
    }
    index += 1;
  }
  return {
    node: ordered ? { ol: items } : { ul: items },
    index,
  };
}

function parseTable(
  tokens: Token[],
  start: number,
  ctx: BuildContext,
): { node: PdfNode; index: number } {
  const rows: PdfNode[][] = [];
  let headerRows = 0;
  let currentRow: PdfNode[] | null = null;
  let index = start;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token.type === "thead_open") {
      index += 1;
      continue;
    }
    if (token.type === "thead_close") {
      if (rows.length > 0) headerRows = rows.length;
      index += 1;
      continue;
    }
    if (token.type === "tr_open") {
      currentRow = [];
      index += 1;
      continue;
    }
    if (token.type === "tr_close") {
      if (currentRow) rows.push(currentRow);
      currentRow = null;
      index += 1;
      continue;
    }
    if (token.type === "th_open" || token.type === "td_open") {
      const closeType = token.type === "th_open" ? "th_close" : "td_close";
      const inline = tokens[index + 1];
      const cellNodes =
        inline?.type === "inline"
          ? parseInline(inline.children ?? [], 0, null, {}, ctx).nodes
          : [];
      currentRow?.push({
        text: cellNodes.length > 0 ? cellNodes : "",
        bold: token.type === "th_open",
        fillColor: token.type === "th_open" ? "#F2F2F2" : undefined,
        fontSize: 9.5,
      });
      // Skip the inline token and its close token.
      index += 1;
      while (index < tokens.length && tokens[index].type !== closeType) index += 1;
      index += 1;
      continue;
    }
    if (token.type === "table_close") {
      index += 1;
      break;
    }
    index += 1;
  }

  ctx.stats.tables += 1;
  const columns = Math.max(1, ...rows.map((row) => row.length));
  for (const row of rows) {
    while (row.length < columns) row.push("");
  }
  return {
    node: {
      table: {
        headerRows: headerRows > 0 ? headerRows : undefined,
        widths: Array.from({ length: columns }, () => "*"),
        body: rows,
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => "#D0D0D0",
        vLineColor: () => "#D0D0D0",
        paddingLeft: () => 5,
        paddingRight: () => 5,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
      margin: [0, 2, 0, 10],
    },
    index,
  };
}

function parseBlocks(
  tokens: Token[],
  start: number,
  stopType: string | null,
  ctx: BuildContext,
): { nodes: PdfNode[]; index: number } {
  const nodes: PdfNode[] = [];
  let index = start;
  while (index < tokens.length) {
    const token = tokens[index];
    if (stopType && token.type === stopType) {
      return { nodes, index };
    }
    switch (token.type) {
      case "heading_open": {
        const inline = tokens[index + 1];
        const inlineNodes =
          inline?.type === "inline"
            ? parseInline(inline.children ?? [], 0, null, {}, ctx).nodes
            : [];
        nodes.push(headingNode(token.tag, inlineNodes, ctx));
        index += 3;
        break;
      }
      case "paragraph_open": {
        const inline = tokens[index + 1];
        if (inline?.type === "inline") {
          const parsed = parseInline(inline.children ?? [], 0, null, {}, ctx).nodes;
          if (parsed.length > 0) nodes.push(paragraphNode(parsed));
        }
        index += 3;
        break;
      }
      case "bullet_list_open": {
        const parsed = parseList(tokens, index + 1, "bullet_list_close", false, ctx);
        nodes.push(parsed.node);
        index = parsed.index;
        break;
      }
      case "ordered_list_open": {
        const parsed = parseList(tokens, index + 1, "ordered_list_close", true, ctx);
        nodes.push(parsed.node);
        index = parsed.index;
        break;
      }
      case "blockquote_open": {
        const inner = parseBlocks(tokens, index + 1, "blockquote_close", ctx);
        nodes.push({
          table: {
            widths: [3, "*"],
            body: [
              [
                { text: "", fillColor: ACCENT },
                { stack: inner.nodes, margin: [8, 2, 2, 2] },
              ],
            ],
          },
          layout: "noBorders",
          margin: [0, 4, 0, 10],
        });
        index = inner.index + 1;
        break;
      }
      case "table_open": {
        const parsed = parseTable(tokens, index + 1, ctx);
        nodes.push(parsed.node);
        index = parsed.index;
        break;
      }
      case "fence":
      case "code_block": {
        ctx.stats.codeBlocks += 1;
        nodes.push({
          text: token.content.replace(/\n$/, ""),
          font: "Courier",
          fontSize: 8.8,
          color: "#1F2937",
          background: "#F6F6F6",
          lineHeight: 1.2,
          preserveLeadingSpaces: true,
          margin: [0, 2, 0, 10],
        });
        index += 1;
        break;
      }
      case "hr":
        nodes.push({
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: ctx.contentWidth,
              y2: 0,
              lineWidth: 0.7,
              lineColor: "#D0D0D0",
            },
          ],
          margin: [0, 6, 0, 10],
        });
        index += 1;
        break;
      case "html_block":
        if (token.content.trim()) {
          ctx.warnings.add("Raw HTML was ignored. Markdown content was still converted.");
        }
        index += 1;
        break;
      default:
        index += 1;
    }
  }
  return { nodes, index };
}

export function buildMarkdownDefinition(
  tokens: Token[],
  markdown: string,
  options: MarkdownPdfOptions,
  title: string,
): MarkdownBuildResult {
  const pageWidth =
    options.orientation === "landscape"
      ? PAGE_HEIGHTS[options.pageSize]
      : PAGE_WIDTHS[options.pageSize];
  const contentWidth = pageWidth - options.margin * 2;
  const context: BuildContext = {
    warnings: new Set<string>(),
    stats: { headings: 0, tables: 0, codeBlocks: 0, links: 0, words: 0 },
    contentWidth,
  };
  const parsed = parseBlocks(tokens, 0, null, context);
  context.stats.words = markdown
    .replace(/[#>*_`~\-[\]()]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;

  if (/[\u{1F300}-\u{1FAFF}]/u.test(markdown)) {
    context.warnings.add(
      "Emoji may not render because the bundled Roboto font does not cover all emoji glyphs.",
    );
  }
  if (/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/u.test(markdown)) {
    context.warnings.add(
      "CJK characters may be missing from the bundled Roboto font.",
    );
  }
  if (/\]\(\s*(?:javascript|data|file|vbscript):/i.test(markdown)) {
    context.warnings.add(
      "Unsafe link schemes were left as plain text and were not turned into clickable links.",
    );
  }
  if (/<(?:script|iframe|object|embed|style|link)\b/i.test(markdown)) {
    context.warnings.add(
      "Raw HTML is displayed as plain text in this build and is never executed.",
    );
  }

  const headerText = options.header.trim();
  const footerText = options.footer.trim();
  const definition: Record<string, unknown> = {
    pageSize: options.pageSize,
    pageOrientation: options.orientation,
    pageMargins: [
      options.margin,
      headerText ? options.margin + 14 : options.margin,
      options.margin,
      footerText || options.pageNumbers ? options.margin + 16 : options.margin,
    ],
    info: {
      title,
      author: "APOS",
      creator: "APOS Markdown to PDF",
      producer: "APOS · pdfmake",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 11,
      color: INK,
      lineHeight: 1.35,
    },
    content: parsed.nodes,
    header: headerText
      ? () => ({
          text: headerText,
          fontSize: 8,
          color: MUTED,
          margin: [options.margin, 18, options.margin, 0],
        })
      : undefined,
    footer:
      footerText || options.pageNumbers
        ? (currentPage: number, pageCount: number) => ({
            columns: [
              {
                text: footerText,
                fontSize: 8,
                color: MUTED,
                alignment: "left",
              },
              {
                text: options.pageNumbers ? `${currentPage} / ${pageCount}` : "",
                fontSize: 8,
                color: MUTED,
                alignment: "right",
              },
            ],
            margin: [options.margin, 8, options.margin, 0],
          })
        : undefined,
  };

  return {
    definition,
    warnings: [...context.warnings],
    stats: context.stats,
  };
}
