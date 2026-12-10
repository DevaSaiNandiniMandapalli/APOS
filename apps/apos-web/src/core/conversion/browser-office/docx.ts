import { escapeXml } from "./pdf-text-layout";
import {
  contentTypesXml,
  packageOoxml,
  relationshipsXml,
  rootRelsXml,
} from "./ooxml";
import type { LayoutDocument } from "./pdf-text-layout";

export interface DocxBuildOptions {
  /** "flow" reflows continuously; "pages" starts each source page in a new Word section. */
  mode: "flow" | "pages";
}

export interface DocxBuildResult {
  bytes: Uint8Array;
  paragraphs: number;
  headings: number;
}

const DOCX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/**
 * Build a genuine editable .docx (OOXML zip) from the extracted layout.
 * Lines become paragraphs; text markedly larger than the body size becomes
 * Heading 1/2. Bullets are recognized for common list markers.
 */
export function buildDocx(
  document: LayoutDocument,
  options: DocxBuildOptions,
): DocxBuildResult {
  const body = document.bodySize || 10;
  let paragraphs = 0;
  let headings = 0;
  const blocks: string[] = [];

  document.pages.forEach((page, pageIndex) => {
    const pageParagraphs: string[] = [];
    for (const line of page.lines) {
      if (line.text.length === 0 && !line.rightText) continue;
      pageParagraphs.push(
        paragraphFor(line, body, contentWidthTwips(page), () => {
          headings += 1;
        }),
      );
      paragraphs += 1;
    }
    if (pageParagraphs.length === 0) pageParagraphs.push(emptyParagraph());

    if (options.mode === "pages" && pageIndex > 0) {
      blocks.push(
        `<w:p><w:pPr><w:sectPr>${sectionProperties(page)}</w:sectPr></w:pPr></w:p>`,
      );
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

  const files: Record<string, string> = {
    "[Content_Types].xml": contentTypesXml([
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`,
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`,
    ]),
    "_rels/.rels": rootRelsXml("word/document.xml"),
    "word/_rels/document.xml.rels": relationshipsXml([
      ["rId1", "styles", "styles.xml"],
    ]),
    "word/styles.xml": stylesXml(body),
    "word/document.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:body>${blocks.join("")}</w:body></w:document>`,
  };

  return { bytes: packageOoxml(files), paragraphs, headings };
}

/**
 * Content width between the 1440-twip page margins, in twips.
 */
function contentWidthTwips(page: { width: number }): number {
  return Math.max(1, Math.round(page.width * 20) - 2880);
}

function paragraphFor(
  line: { text: string; size: number; rightText?: string },
  body: number,
  contentWidth: number,
  onHeading: () => void,
): string {
  const text = escapeXml(line.text);
  const bullet = /^[•▪◦‣·]\s+/.test(line.text) || /^[-–—]\s+\S/.test(line.text);
  const clean = bullet ? text.replace(/^[•▪◦‣·]\s+|^[-–—]\s+/, "") : text;

  let style = "";
  let numbering = "";
  let tabs = "";
  let run = `<w:r><w:t xml:space="preserve">${clean}</w:t></w:r>`;

  if (line.size >= body * 1.4) {
    onHeading();
    style = `<w:pStyle w:val="Heading1"/>`;
  } else if (line.size >= body * 1.18) {
    onHeading();
    style = `<w:pStyle w:val="Heading2"/>`;
  } else if (bullet) {
    numbering = `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr><w:ind w:left="360"/>`;
    run = `<w:r><w:t xml:space="preserve">• ${clean}</w:t></w:r>`;
  }

  if (line.rightText) {
    // Right-aligned dates/durations get a right tab stop at the content
    // width, exactly like the source layout.
    tabs = `<w:tabs><w:tab w:val="right" w:pos="${contentWidth}"/></w:tabs>`;
    run += `<w:r><w:tab/><w:t xml:space="preserve">${escapeXml(line.rightText)}</w:t></w:r>`;
  }

  const properties = style + numbering + tabs;
  return `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${run}</w:p>`;
}

function emptyParagraph(): string {
  return `<w:p/>`;
}

function sectionProperties(page: { width: number; height: number }): string {
  const width = Math.round(page.width * 20); // twips (1/1440 inch; 1pt = 20tw)
  const height = Math.round(page.height * 20);
  return (
    `<w:pgSz w:w="${width}" w:h="${height}"/>` +
    `<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>`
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
    `</w:rPr></w:rPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:styleId="Heading1" w:default="0">` +
    `<w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:outlineLvl w:val="0"/><w:spacing w:before="240" w:after="120"/></w:pPr>` +
    `<w:rPr><w:b/><w:sz w:val="${Math.round(halfPoints * 1.6)}"/></w:rPr>` +
    `</w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading2" w:default="0">` +
    `<w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:outlineLvl w:val="1"/><w:spacing w:before="200" w:after="100"/></w:pPr>` +
    `<w:rPr><w:b/><w:sz w:val="${Math.round(halfPoints * 1.3)}"/></w:rPr>` +
    `</w:style>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>` +
    `</w:styles>`
  );
}

export { DOCX_CONTENT_TYPE };
