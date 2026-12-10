import { escapeXml } from "./pdf-text-layout";
import type { LayoutDocument, LayoutLine, RunSegment } from "./pdf-text-layout";
import {
  contentTypesXml,
  packageOoxml,
  relationshipsXml,
  rootRelsXml,
} from "./ooxml";

export interface DocxBuildOptions {
  /** "flow" reflows continuously; "pages" starts each source page in a new Word section. */
  mode: "flow" | "pages";
}

export interface DocxBuildResult {
  bytes: Uint8Array;
  paragraphs: number;
  headings: number;
  /** External hyperlink targets collected from the layout, in rel-id order. */
  links: string[];
}

const DOCX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/**
 * Build a genuine editable .docx (OOXML zip) from the extracted layout.
 * Lines become paragraphs; text markedly larger than the body size becomes
 * Heading 1/2. Bullets are recognized for common list markers, text colours
 * and hyperlink annotations are preserved, and every source page starts on a
 * new Word page so page counts match the source.
 */
export function buildDocx(
  document: LayoutDocument,
  options: DocxBuildOptions,
): DocxBuildResult {
  const body = document.bodySize || 10;
  let paragraphs = 0;
  let headings = 0;
  const blocks: string[] = [];
  const links: string[] = [];
  const linkIds = new Map<string, string>();
  const linkIdOf = (url: string): string => {
    let id = linkIds.get(url);
    if (!id) {
      id = `rIdLink${linkIds.size + 1}`;
      linkIds.set(url, id);
      links.push(url);
    }
    return id;
  };

  document.pages.forEach((page, pageIndex) => {
    const pageParagraphs: string[] = [];
    // Per-paragraph exact line heights from the source geometry (distance to
    // the next source line), clamped so glyphs never clip or balloon.
    const lineTwips = page.lines.map((line, index) => {
      const next = page.lines[index + 1];
      const gap = next ? next.y - line.y : line.size * 1.35;
      const minTwips = Math.round(line.size * 1.05 * 20);
      const maxTwips = Math.round(line.size * 1.9 * 20);
      return Math.min(maxTwips, Math.max(minTwips, Math.round(gap * 20)));
    });
    // Auto-fit: estimate how many lines each paragraph occupies in Word
    // (long merged paragraphs wrap), then compress line spacing
    // proportionally if the page cannot fit, so a 1-page PDF stays a 1-page
    // Word document.
    const contentWidthPt = page.width - MARGIN_TWIPS * 2 / 20;
    const estLines = page.lines.map((line) => {
      const chars = line.text.length + (line.rightText?.length ?? 0);
      const charsPerLine = Math.max(20, contentWidthPt / (0.5 * line.size));
      return Math.max(1, Math.ceil(chars / charsPerLine));
    });
    const estTotalTwips = lineTwips.reduce(
      (sum, tw, index) => sum + tw * estLines[index],
      0,
    );
    const availableTwips = Math.round(page.height * 20) - MARGIN_TWIPS * 2;
    const fitScale = Math.min(1, Math.max(0.75, (availableTwips * 0.97) / estTotalTwips));

    for (let index = 0; index < page.lines.length; index += 1) {
      const line = page.lines[index];
      if (line.text.length === 0 && !line.rightText) continue;
      pageParagraphs.push(
        paragraphFor(
          line,
          body,
          lineTwips[index] * fitScale,
          contentWidthTwips(page),
          linkIdOf,
          () => {
            headings += 1;
          },
        ),
      );
      paragraphs += 1;
    }
    if (pageParagraphs.length === 0) pageParagraphs.push(emptyParagraph());

    if (options.mode === "pages" && pageIndex > 0) {
      blocks.push(
        `<w:p><w:pPr><w:sectPr>${sectionProperties(page)}</w:sectPr></w:pPr></w:p>`,
      );
    } else if (pageIndex > 0) {
      // Flow mode still honours the source's page boundaries so a 1-page
      // PDF converts to a 1-page Word file, a 2-page PDF to 2 pages, …
      blocks.push(pageBreakParagraph());
    }
    blocks.push(...pageParagraphs);
  });

  const lastPage = document.pages[document.pages.length - 1];
  if (options.mode === "pages") {
    // Final section controls the last page's size.
    blocks.push(
      `<w:p><w:pPr><w:sectPr>${sectionProperties(lastPage)}</w:sectPr></w:pPr></w:p>`,
    );
  } else {
    blocks.push(`<w:sectPr>${sectionProperties(lastPage)}</w:sectPr>`);
  }

  const relEntries: Array<[string, string, string, boolean?]> = [
    ["rId1", "styles", "styles.xml"],
  ];
  for (const [url, id] of linkIds) {
    relEntries.push([id, "hyperlink", url, true]);
  }

  const files: Record<string, string> = {
    "[Content_Types].xml": contentTypesXml([
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`,
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`,
    ]),
    "_rels/.rels": rootRelsXml("word/document.xml"),
    "word/_rels/document.xml.rels": relationshipsXml(relEntries),
    "word/styles.xml": stylesXml(body),
    "word/document.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<w:body>${blocks.join("")}</w:body></w:document>`,
  };

  return { bytes: packageOoxml(files), paragraphs, headings, links };
}

/** Page margin in twips (0.75"), matching typical resume/document margins. */
const MARGIN_TWIPS = 1080;

/**
 * Content width between the page margins, in twips.
 */
function contentWidthTwips(page: { width: number }): number {
  return Math.max(1, Math.round(page.width * 20) - MARGIN_TWIPS * 2);
}

function paragraphFor(
  line: LayoutLine,
  body: number,
  nextLineGap: number,
  contentWidth: number,
  linkIdOf: (url: string) => string,
  onHeading: () => void,
): string {
  const bullet = /^[•▪◦‣·]\s+/.test(line.text) || /^[-–—]\s+\S/.test(line.text);
  const runs = bullet
    ? [{ text: "• " }, ...stripLeadingMarker(line.runs)]
    : line.runs.length > 0
      ? line.runs
      : [{ text: line.text }];

  let style = "";
  let numbering = "";
  let tabs = "";
  let spacing = "";
  const run = runsXml(runs, linkIdOf);

  if (line.size >= body * 1.4) {
    onHeading();
    style = `<w:pStyle w:val="Heading1"/>`;
  } else if (line.size >= body * 1.18) {
    onHeading();
    style = `<w:pStyle w:val="Heading2"/>`;
  } else if (bullet) {
    numbering = `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr><w:ind w:left="360"/>`;
  }

  // Exact line height from the source geometry (already auto-fit scaled),
  // clamped so glyphs never clip (>= 1.05x font size) or balloon (> 1.9x).
  const minTwips = Math.round(line.size * 1.05 * 20);
  const maxTwips = Math.round(line.size * 1.9 * 20);
  const lineTwips = Math.min(
    maxTwips,
    Math.max(minTwips, Math.round(nextLineGap)),
  );
  spacing = `<w:spacing w:before="0" w:after="0" w:line="${lineTwips}" w:lineRule="exact"/>`;

  if (line.rightText) {
    // Right-aligned dates/durations get a right tab stop at the content
    // width, exactly like the source layout.
    tabs = `<w:tabs><w:tab w:val="right" w:pos="${contentWidth}"/></w:tabs>`;
  }

  const rightRun = line.rightText
    ? `<w:r><w:tab/><w:t xml:space="preserve">${escapeXml(line.rightText)}</w:t></w:r>`
    : "";
  const properties = style + numbering + tabs + spacing;
  return `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${run}${rightRun}</w:p>`;
}

/** Remove a leading list marker ("• ", "- ") from the first run(s). */
function stripLeadingMarker(runs: RunSegment[]): RunSegment[] {
  if (runs.length === 0) return runs;
  const [first, ...rest] = runs;
  const stripped = first.text.replace(/^[•▪◦‣·]\s+|^[-–—]\s+/, "");
  if (stripped.length > 0) return [{ ...first, text: stripped }, ...rest];
  return rest;
}

/**
 * Render styled runs: colours become run properties, link runs are wrapped
 * in w:hyperlink with the standard blue+underline treatment.
 */
function runsXml(
  runs: RunSegment[],
  linkIdOf: (url: string) => string,
): string {
  const parts: string[] = [];
  for (const segment of runs) {
    const text = escapeXml(segment.text);
    if (text.length === 0) continue;
    const sizePr =
      segment.size && segment.size > 0
        ? `<w:sz w:val="${Math.round(segment.size * 2)}"/>`
        : "";
    const colorPr =
      segment.color && segment.color !== "000000"
        ? `<w:color w:val="${segment.color}"/>`
        : "";
    const linkId = segment.link ? linkIdOf(segment.link) : undefined;
    if (linkId) {
      parts.push(
        `<w:hyperlink r:id="${linkId}" w:history="1">` +
          `<w:r><w:rPr>${sizePr}${colorPr}<w:u w:val="single"/></w:rPr>` +
          `<w:t xml:space="preserve">${text}</w:t></w:r></w:hyperlink>`,
      );
    } else {
      parts.push(
        `<w:r>${sizePr || colorPr ? `<w:rPr>${sizePr}${colorPr}</w:rPr>` : ""}` +
          `<w:t xml:space="preserve">${text}</w:t></w:r>`,
      );
    }
  }
  return parts.join("");
}

function pageBreakParagraph(): string {
  return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
}

function emptyParagraph(): string {
  return `<w:p/>`;
}

function sectionProperties(page: { width: number; height: number }): string {
  const width = Math.round(page.width * 20); // twips (1/1440 inch; 1pt = 20tw)
  const height = Math.round(page.height * 20);
  return (
    `<w:pgSz w:w="${width}" w:h="${height}"/>` +
    `<w:pgMar w:top="${MARGIN_TWIPS}" w:right="${MARGIN_TWIPS}" w:bottom="${MARGIN_TWIPS}" w:left="${MARGIN_TWIPS}" w:header="720" w:footer="720" w:gutter="0"/>`
  );
}

function stylesXml(body: number): string {
  const halfPoints = Math.max(16, Math.round(body * 2 * 1.05));
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:docDefaults><w:rPrDefault><w:rPr>` +
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>` +
    `<w:sz w:val="${halfPoints}"/>` +
    `</w:rPr></w:rPrDefault>` +
    // Explicit compact spacing: without it Word applies its own defaults
    // (8pt after every paragraph) which inflates the page count.
    `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault>` +
    `</w:docDefaults>` +
    `<w:style w:type="paragraph" w:styleId="Heading1" w:default="0">` +
    `<w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:outlineLvl w:val="0"/><w:spacing w:before="120" w:after="60"/></w:pPr>` +
    `<w:rPr><w:b/><w:sz w:val="${Math.round(halfPoints * 1.4)}"/></w:rPr>` +
    `</w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading2" w:default="0">` +
    `<w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:outlineLvl w:val="1"/><w:spacing w:before="80" w:after="40"/></w:pPr>` +
    `<w:rPr><w:b/><w:sz w:val="${Math.round(halfPoints * 1.2)}"/></w:rPr>` +
    `</w:style>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>` +
    `</w:styles>`
  );
}

export { DOCX_CONTENT_TYPE };
