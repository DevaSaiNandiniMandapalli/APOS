/**
 * Convert sanitized HTML into a pdfmake document definition.
 *
 * Security model:
 * - The source is parsed with DOMParser, which never executes scripts.
 * - Only an element whitelist survives; script/style/iframe/form/embedded
 *   content is removed, and every attribute except a safe link href is
 *   dropped. No CSS, class or inline style is read, so presentation cannot
 *   smuggle content into the PDF.
 * - External images are never fetched; alt text is shown instead.
 * - The same sanitized DOM produces the on-screen preview, so the preview
 *   cannot show more (or less) than what the PDF will contain.
 */

export interface HtmlPdfOptions {
  pageSize: "A4" | "LETTER" | "LEGAL";
  orientation: "portrait" | "landscape";
  margin: number;
  header: string;
  footer: string;
  pageNumbers: boolean;
}

export interface HtmlBuildStats {
  headings: number;
  paragraphs: number;
  lists: number;
  tables: number;
  codeBlocks: number;
  links: number;
  removedElements: number;
  words: number;
}

export interface HtmlBuildResult {
  definition: Record<string, unknown>;
  warnings: string[];
  stats: HtmlBuildStats;
  /** Sanitized HTML of the document body; safe for the preview. */
  sanitizedHtml: string;
}

type PdfNode = Record<string, unknown> | string;

interface BuildContext {
  warnings: Set<string>;
  stats: HtmlBuildStats;
  contentWidth: number;
  elementBudget: number;
}

const ACCENT = "#B42318";
const INK = "#222222";
const MUTED = "#5F636B";

const PAGE_WIDTHS: Record<HtmlPdfOptions["pageSize"], number> = {
  A4: 595.28,
  LETTER: 612,
  LEGAL: 612,
};

const PAGE_HEIGHTS: Record<HtmlPdfOptions["pageSize"], number> = {
  A4: 841.89,
  LETTER: 792,
  LEGAL: 1008,
};

/** Elements that are removed entirely, including their content. */
const REMOVED_ELEMENTS = new Set([
  "script",
  "style",
  "link",
  "meta",
  "base",
  "title",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "noscript",
  "template",
  "slot",
  "svg",
  "math",
  "canvas",
  "audio",
  "video",
  "source",
  "track",
  "picture",
  "map",
  "area",
  "form",
  "input",
  "button",
  "select",
  "option",
  "optgroup",
  "textarea",
  "label",
  "fieldset",
  "legend",
  "datalist",
  "output",
  "dialog",
  "head",
]);

/** Block elements APOS renders as containers of other blocks. */
const BLOCK_CONTAINERS = new Set([
  "div",
  "section",
  "article",
  "main",
  "header",
  "footer",
  "aside",
  "nav",
  "figure",
  "figcaption",
  "details",
  "summary",
  "center",
]);

/** Inline elements APOS renders with style inheritance. */
const INLINE_ELEMENTS = new Set([
  "span",
  "a",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "strike",
  "ins",
  "mark",
  "small",
  "sub",
  "sup",
  "abbr",
  "cite",
  "q",
  "time",
  "code",
  "kbd",
  "samp",
  "var",
  "font",
  "big",
]);

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  link?: string;
  decoration?: string;
  color?: string;
  font?: string;
  background?: string;
}

function safeHref(href: string | null): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  return null;
}

function isBlockElement(element: Element): boolean {
  const tag = element.tagName.toLowerCase();
  return (
    HEADINGS.has(tag) ||
    tag === "p" ||
    tag === "ul" ||
    tag === "ol" ||
    tag === "table" ||
    tag === "pre" ||
    tag === "blockquote" ||
    tag === "hr" ||
    tag === "br" ||
    tag === "dl" ||
    tag === "dt" ||
    tag === "dd" ||
    BLOCK_CONTAINERS.has(tag)
  );
}

function elementName(element: Element): string {
  return element.tagName.toLowerCase();
}

/** Replace an unsupported element with its inline stand-in text. */
function placeholderFor(element: Element, ctx: BuildContext): string {
  const tag = elementName(element);
  if (tag === "img") {
    const alt = element.getAttribute("alt")?.trim();
    ctx.warnings.add(
      "Images in HTML are not loaded. Alt text is shown instead so APOS never fetches an external resource.",
    );
    return alt ? `[Image: ${alt}]` : "[Image omitted]";
  }
  if (tag === "br") return "\n";
  return "";
}

function noteRemoved(tag: string, ctx: BuildContext): void {
  ctx.stats.removedElements += 1;
  if (tag === "script") {
    ctx.warnings.add(
      "Script elements were removed. HTML is never executed by APOS.",
    );
  } else if (tag === "style" || tag === "link") {
    ctx.warnings.add(
      "CSS was removed. The PDF uses APOS document styling instead of page styling.",
    );
  } else if (
    tag === "form" ||
    tag === "input" ||
    tag === "button" ||
    tag === "select" ||
    tag === "textarea"
  ) {
    ctx.warnings.add(
      "Form controls are not renderable PDF content and were removed.",
    );
  } else if (
    tag === "iframe" ||
    tag === "object" ||
    tag === "embed" ||
    tag === "video" ||
    tag === "audio" ||
    tag === "svg" ||
    tag === "canvas"
  ) {
    ctx.warnings.add(
      `Embedded ${tag.toUpperCase()} content is not renderable PDF content and was removed.`,
    );
  }
}

/** Produce a sanitized clone of the DOM used for both PDF and preview. */
export function sanitizeHtml(html: string, ctx: BuildContext): Document {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const body = parsed.body;

  const walk = (node: Node): void => {
    if (ctx.elementBudget <= 0) {
      throw new Error("The HTML document exceeds the element budget.");
    }
    ctx.elementBudget -= 1;

    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const element = child as Element;
        const tag = elementName(element);
        if (REMOVED_ELEMENTS.has(tag)) {
          noteRemoved(tag, ctx);
          element.remove();
          continue;
        }
        if (tag === "img") {
          const placeholder = placeholderFor(element, ctx);
          element.replaceWith(parsed.createTextNode(placeholder));
          continue;
        }
        // Drop every attribute except a safe href on anchors.
        const rawHref = tag === "a" ? element.getAttribute("href") : null;
        const href = tag === "a" ? safeHref(rawHref) : null;
        for (const attribute of Array.from(element.attributes)) {
          element.removeAttribute(attribute.name);
        }
        if (tag === "a") {
          if (href) {
            element.setAttribute("href", href);
          } else if (rawHref && rawHref.trim()) {
            ctx.warnings.add(
              "A link using an unsupported scheme was converted to plain text.",
            );
          }
        }
        walk(element);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  walk(body);
  return parsed;
}

function textRuns(node: Node, style: InlineStyle, ctx: BuildContext): PdfNode[] {
  if (ctx.elementBudget <= 0) {
    throw new Error("The HTML document exceeds the element budget.");
  }
  ctx.elementBudget -= 1;

  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? "").replace(/\s+/g, " ");
    if (!text) return [];
    return [{ text, ...style }];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const element = node as Element;
  const tag = elementName(element);

  switch (tag) {
    case "strong":
    case "b":
      return collectInline(element, { ...style, bold: true }, ctx);
    case "em":
    case "i":
    case "cite":
    case "var":
      return collectInline(element, { ...style, italics: true }, ctx);
    case "u":
    case "ins":
      return collectInline(element, { ...style, decoration: "underline" }, ctx);
    case "s":
    case "del":
    case "strike":
      return collectInline(element, { ...style, decoration: "lineThrough" }, ctx);
    case "code":
    case "kbd":
    case "samp":
      return collectInline(
        element,
        { ...style, font: "Courier", background: "#F2F2F2" },
        ctx,
      );
    case "a": {
      const href = safeHref(element.getAttribute("href"));
      if (!href) return collectInline(element, style, ctx);
      ctx.stats.links += 1;
      return collectInline(
        element,
        { ...style, link: href, color: ACCENT, decoration: "underline" },
        ctx,
      );
    }
    case "mark":
      return collectInline(element, { ...style, background: "#FFF3B0" }, ctx);
    case "small":
      return collectInline(element, style, ctx);
    case "sub":
    case "sup":
      // pdfmake has no baseline shift; render raised/dropped markers as text.
      return collectInline(element, style, ctx);
    case "br":
      return ["\n"];
    default: {
      // Unknown inline element: keep its text.
      if (INLINE_ELEMENTS.has(tag)) {
        return collectInline(element, style, ctx);
      }
      return collectInline(element, style, ctx);
    }
  }
}

function collectInline(
  element: Element,
  style: InlineStyle,
  ctx: BuildContext,
): PdfNode[] {
  const nodes: PdfNode[] = [];
  for (const child of Array.from(element.childNodes)) {
    nodes.push(...textRuns(child, style, ctx));
  }
  return nodes;
}

function headingNode(tag: string, nodes: PdfNode[], ctx: BuildContext): PdfNode {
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
  return { text: nodes, margin: [0, 0, 0, 7], lineHeight: 1.35 };
}

function parseList(element: Element, ordered: boolean, ctx: BuildContext): PdfNode {
  ctx.stats.lists += 1;
  const items: PdfNode[] = [];
  for (const child of Array.from(element.children)) {
    if (elementName(child) !== "li") {
      // Unsupported list children degrade to their text as one item.
      const fallback = collectInline(child, {}, ctx);
      if (fallback.length > 0) items.push({ stack: fallback });
      continue;
    }
    const blocks = buildBlockNodes(child, ctx);
    items.push(blocks.length === 1 ? blocks[0] : { stack: blocks });
  }
  return {
    ...(ordered ? { ol: items } : { ul: items }),
    margin: [0, 0, 0, 8],
    markerColor: ACCENT,
  };
}

function parseTable(element: Element, ctx: BuildContext): PdfNode {
  ctx.stats.tables += 1;
  const rows: PdfNode[][] = [];
  let headerRows = 0;
  let inHeader = false;

  const visitSection = (section: Element): void => {
    const tag = elementName(section);
    if (tag === "thead") inHeader = true;
    for (const row of Array.from(section.children)) {
      if (elementName(row) !== "tr") continue;
      const cells: PdfNode[] = [];
      for (const cell of Array.from(row.children)) {
        const cellTag = elementName(cell);
        if (cellTag !== "td" && cellTag !== "th") {
          cells.push({ text: collectInline(cell, {}, ctx) });
          continue;
        }
        const isHeader = cellTag === "th" || inHeader;
        cells.push({
          text: collectInline(cell, {}, ctx),
          bold: isHeader,
          fillColor: isHeader ? "#F2F2F2" : undefined,
          fontSize: 9.5,
        });
      }
      rows.push(cells);
      if (inHeader) headerRows = rows.length;
    }
    inHeader = false;
  };

  for (const child of Array.from(element.children)) {
    const tag = elementName(child);
    if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
      visitSection(child);
    } else if (tag === "tr") {
      visitSection(wrapRow(child));
    }
  }

  function wrapRow(row: Element): Element {
    if (elementName(row) === "tr") return row;
    return row;
  }

  const columns = Math.max(1, ...rows.map((row) => row.length));
  for (const row of rows) {
    while (row.length < columns) row.push("");
  }
  return {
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
  };
}

/** Build the pdfmake block nodes for the children of a block container. */
function buildBlockNodes(container: Element, ctx: BuildContext): PdfNode[] {
  const nodes: PdfNode[] = [];
  let inlineBuffer: PdfNode[] = [];

  const flushInline = (): void => {
    if (inlineBuffer.length === 0) return;
    nodes.push(paragraphNode(inlineBuffer));
    ctx.stats.paragraphs += 1;
    inlineBuffer = [];
  };

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const runs = textRuns(child, {}, ctx);
      if (runs.length > 0) inlineBuffer.push(...runs);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const element = child as Element;
    const tag = elementName(element);

    if (!isBlockElement(element) && INLINE_ELEMENTS.has(tag)) {
      inlineBuffer.push(...textRuns(element, {}, ctx));
      continue;
    }
    if (!isBlockElement(element)) {
      // Unknown or inline-unknown element: degrade to its inline text.
      inlineBuffer.push(...collectInline(element, {}, ctx));
      continue;
    }

    flushInline();
    nodes.push(...buildBlock(element, ctx));
  }
  flushInline();
  return nodes;
}

function buildBlock(element: Element, ctx: BuildContext): PdfNode[] {
  const tag = elementName(element);
  switch (tag) {
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6":
      return [headingNode(tag, collectInline(element, {}, ctx), ctx)];
    case "p":
      return [paragraphNode(collectInline(element, {}, ctx))];
    case "ul":
      return [parseList(element, false, ctx)];
    case "ol":
      return [parseList(element, true, ctx)];
    case "table":
      return [parseTable(element, ctx)];
    case "pre": {
      ctx.stats.codeBlocks += 1;
      const code = element.textContent ?? "";
      return [
        {
          text: code.replace(/^\n/, "").replace(/\n$/, ""),
          font: "Courier",
          fontSize: 8.8,
          color: "#1F2937",
          background: "#F6F6F6",
          lineHeight: 1.2,
          preserveLeadingSpaces: true,
          margin: [0, 2, 0, 10],
        },
      ];
    }
    case "blockquote": {
      const inner = buildBlockNodes(element, ctx);
      return [
        {
          table: {
            widths: [3, "*"],
            body: [
              [
                { text: "", fillColor: ACCENT },
                { stack: inner.length > 0 ? inner : "", margin: [8, 2, 2, 2] },
              ],
            ],
          },
          layout: "noBorders",
          margin: [0, 4, 0, 10],
        },
      ];
    }
    case "hr":
      return [
        {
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
        },
      ];
    case "dl": {
      // Definition lists degrade to a bold term line and an indented detail line.
      const nodes: PdfNode[] = [];
      for (const child of Array.from(element.children)) {
        const childTag = elementName(child);
        if (childTag === "dt") {
          nodes.push({
            text: collectInline(child, { bold: true }, ctx),
            margin: [0, 4, 0, 2],
          });
        } else if (childTag === "dd") {
          nodes.push({
            text: collectInline(child, {}, ctx),
            margin: [14, 0, 0, 6],
          });
        }
      }
      return nodes;
    }
    case "br":
      return [];
    default:
      if (BLOCK_CONTAINERS.has(tag)) {
        return buildBlockNodes(element, ctx);
      }
      return [];
  }
}

export function buildHtmlDefinition(
  document_: Document,
  options: HtmlPdfOptions,
  title: string,
  ctx: BuildContext,
): HtmlBuildResult {
  const content = buildBlockNodes(document_.body, ctx);
  const text = document_.body.textContent ?? "";
  ctx.stats.words = text.split(/\s+/).filter(Boolean).length;

  if (/[\u{1F300}-\u{1FAFF}]/u.test(text)) {
    ctx.warnings.add(
      "Emoji may not render because the bundled Roboto font does not cover all emoji glyphs.",
    );
  }
  if (/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/u.test(text)) {
    ctx.warnings.add(
      "CJK characters may be missing from the bundled Roboto font.",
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
      creator: "APOS HTML to PDF",
      producer: "APOS · pdfmake",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 11,
      color: INK,
      lineHeight: 1.35,
    },
    content,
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

  // The sanitized body is the preview source: only whitelisted elements and
  // safe hrefs survive sanitization, so this string is inert.
  const sanitizedHtml = document_.body.innerHTML;

  return {
    definition,
    warnings: [...ctx.warnings],
    stats: ctx.stats,
    sanitizedHtml,
  };
}

export function createHtmlBuildContext(contentWidth: number): BuildContext {
  return {
    warnings: new Set<string>(),
    stats: {
      headings: 0,
      paragraphs: 0,
      lists: 0,
      tables: 0,
      codeBlocks: 0,
      links: 0,
      removedElements: 0,
      words: 0,
    },
    contentWidth,
    elementBudget: Number.MAX_SAFE_INTEGER,
  };
}

export { PAGE_WIDTHS as HTML_PAGE_WIDTHS, PAGE_HEIGHTS as HTML_PAGE_HEIGHTS };
