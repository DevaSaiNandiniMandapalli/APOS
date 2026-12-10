import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { buildDocx } from "./docx";
import { buildXlsx } from "./xlsx";
import { buildPptx } from "./pptx";
import type { LayoutDocument } from "./pdf-text-layout";

function sampleDocument(): LayoutDocument {
  return {
    bodySize: 10,
    totalCharacters: 60,
    pages: [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        lines: [
          { y: 70, x: 70, endX: 200, items: [{ text: "Quarterly Report", x: 70, endX: 200, size: 16 }], text: "Quarterly Report", size: 16 },
          {
            y: 100,
            x: 70,
            endX: 220,
            items: [
              { text: "Revenue", x: 70, endX: 130, size: 10 },
              { text: "", x: 130, endX: 180, size: 10 },
              { text: "1,200", x: 180, endX: 220, size: 10 },
            ],
            text: "Revenue 1,200",
            size: 10,
          },
        ],
      },
      {
        pageNumber: 2,
        width: 612,
        height: 792,
        lines: [
          { y: 70, x: 70, endX: 150, items: [{ text: "Appendix", x: 70, endX: 150, size: 10 }], text: "Appendix", size: 10 },
        ],
      },
    ],
  };
}

describe("buildDocx", () => {
  it("produces a valid OOXML package with headings and paragraphs", () => {
    const result = buildDocx(sampleDocument(), { mode: "flow" });
    const entries = Object.keys(unzipSync(result.bytes));
    expect(entries).toContain("[Content_Types].xml");
    expect(entries).toContain("word/document.xml");
    expect(entries).toContain("word/styles.xml");
    expect(result.paragraphs).toBe(3);
    expect(result.headings).toBe(1);

    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).toContain("Heading1");
    expect(documentXml).toContain("Quarterly Report");
  });

  it("page-preserving mode emits section breaks with page sizes", () => {
    const result = buildDocx(sampleDocument(), { mode: "pages" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    // 612pt * 20 twips = 12240
    expect(documentXml).toContain('w:w="12240"');
  });

  it("escapes XML-special characters", () => {
    const document = sampleDocument();
    document.pages[0].lines[0].text = 'A <b> & "quoted"';
    const result = buildDocx(document, { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).not.toContain("<b>");
    expect(documentXml).toContain(
      "A \u0026lt;b\u0026gt; \u0026amp; \u0026quot;quoted\u0026quot;",
    );
  });
});

describe("buildXlsx", () => {
  it("produces a workbook with one worksheet per page and numeric cells", () => {
    const result = buildXlsx(sampleDocument());
    const files = unzipSync(result.bytes);
    const entries = Object.keys(files);
    expect(entries).toContain("xl/workbook.xml");
    expect(entries).toContain("xl/worksheets/sheet1.xml");
    expect(entries).toContain("xl/worksheets/sheet2.xml");
    expect(result.sheets).toBe(2);

    const sheet1 = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
    // 1,200 parses to a numeric cell.
    expect(sheet1).toContain("<v>1200</v>");
    expect(sheet1).toContain("Revenue");
  });

  it("keeps non-numeric values as inline strings", () => {
    const result = buildXlsx(sampleDocument());
    const sheet2 = new TextDecoder().decode(
      unzipSync(result.bytes)["xl/worksheets/sheet2.xml"],
    );
    expect(sheet2).toContain("inlineStr");
    expect(sheet2).toContain("Appendix");
  });
});

describe("buildPptx", () => {
  it("produces a presentation with one slide per page", () => {
    const result = buildPptx(sampleDocument());
    const files = unzipSync(result.bytes);
    const entries = Object.keys(files);
    expect(entries).toContain("ppt/presentation.xml");
    expect(entries).toContain("ppt/slides/slide1.xml");
    expect(entries).toContain("ppt/slides/slide2.xml");
    expect(entries).toContain("ppt/slideMasters/slideMaster1.xml");
    expect(entries).toContain("ppt/theme/theme1.xml");
    expect(result.slides).toBe(2);

    const slide1 = new TextDecoder().decode(files["ppt/slides/slide1.xml"]);
    expect(slide1).toContain("Quarterly Report");
    expect(slide1).toContain('b="1"');
  });
});
