import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName } from "@/core/files/file-naming";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const FONT_SIZE = 10.5;
const LINE_HEIGHT = 15;

function safeText(font: PDFFont, value: string): string {
  let result = "";
  for (const character of value) {
    try {
      font.encodeText(character);
      result += character;
    } catch {
      result += "?";
    }
  }
  return result;
}

function wrap(font: PDFFont, text: string, maxWidth: number): string[] {
  if (!text) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, FONT_SIZE) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (font.widthOfTextAtSize(word, FONT_SIZE) <= maxWidth) {
      current = word;
      continue;
    }
    let fragment = "";
    for (const character of word) {
      const next = fragment + character;
      if (font.widthOfTextAtSize(next, FONT_SIZE) > maxWidth && fragment) {
        lines.push(fragment);
        fragment = character;
      } else {
        fragment = next;
      }
    }
    current = fragment;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export async function renderTextToPdf(
  source: string,
  baseName: string,
): Promise<{ bytes: Uint8Array; name: string; pageCount: number; characters: number }> {
  const text = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!text) {
    throw new ConversionError("empty-document", "The text document is empty.");
  }
  if (text.length > 200_000) {
    throw new ConversionError(
      "document-too-large",
      "Text input for batch PDF conversion is limited to 200,000 characters.",
    );
  }
  const document = await PDFDocument.create();
  document.setTitle(sanitizeBaseName(baseName));
  document.setProducer("APOS Text to PDF");
  const font = await document.embedFont(StandardFonts.Helvetica);
  let page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;
  const maxWidth = PAGE_WIDTH - MARGIN * 2;
  for (const paragraph of text.split("\n")) {
    const lines = wrap(font, safeText(font, paragraph), maxWidth);
    for (const line of lines) {
      if (y < MARGIN + LINE_HEIGHT) {
        page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - MARGIN;
      }
      if (line) {
        page.drawText(line, {
          x: MARGIN,
          y,
          size: FONT_SIZE,
          font,
          color: rgb(0.1, 0.1, 0.1),
        });
      }
      y -= LINE_HEIGHT;
    }
    y -= 4;
  }
  const bytes = await document.save();
  const reopened = await PDFDocument.load(bytes);
  return {
    bytes,
    name: `${sanitizeBaseName(baseName.replace(/\.[^.]+$/, ""))}-text.pdf`,
    pageCount: reopened.getPageCount(),
    characters: text.length,
  };
}
