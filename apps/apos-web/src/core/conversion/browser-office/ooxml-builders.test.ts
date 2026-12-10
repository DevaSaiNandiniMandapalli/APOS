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
        images: [],
        rules: [],
        lines: [
          { y: 70, x: 70, endX: 200, items: [{ text: "Quarterly Report", x: 70, endX: 200, size: 16 }], runs: [{ text: "Quarterly Report" }], text: "Quarterly Report", size: 16 },
          {
            y: 100,
            x: 70,
            endX: 220,
            items: [
              { text: "Revenue", x: 70, endX: 130, size: 10 },
              { text: "", x: 130, endX: 180, size: 10 },
              { text: "1,200", x: 180, endX: 220, size: 10 },
            ],
            runs: [{ text: "Revenue" }, { text: " " }, { text: "1,200" }],
            text: "Revenue 1,200",
            size: 10,
          },
        ],
      },
      {
        pageNumber: 2,
        width: 612,
        height: 792,
        images: [],
        rules: [],
        lines: [
          { y: 70, x: 70, endX: 150, items: [{ text: "Appendix", x: 70, endX: 150, size: 10 }], runs: [{ text: "Appendix" }], text: "Appendix", size: 10 },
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
    document.pages[0].lines[0].runs = [{ text: 'A <b> & "quoted"' }];
    const result = buildDocx(document, { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).not.toContain("<b>");
    expect(documentXml).toContain(
      "A \u0026lt;b\u0026gt; \u0026amp; \u0026quot;quoted\u0026quot;",
    );
  });

  it("emits a page break between source pages in flow mode", () => {
    const result = buildDocx(sampleDocument(), { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).toContain('<w:br w:type="page"/>');
  });

  it("preserves text colours as run properties", () => {
    const document = sampleDocument();
    document.pages[0].lines[0].runs = [
      { text: "Quarterly ", color: "1F3A93" },
      { text: "Report" },
    ];
    const result = buildDocx(document, { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).toContain('<w:color w:val="1F3A93"/>');
  });

  it("wraps link runs in hyperlinks with external relationships", () => {
    const document = sampleDocument();
    document.pages[0].lines[0].runs = [
      { text: "Quarterly ", color: "1F3A93", link: "https://apos.nxtgensec.org/" },
      { text: "Report" },
    ];
    const result = buildDocx(document, { mode: "flow" });
    const files = unzipSync(result.bytes);
    const documentXml = new TextDecoder().decode(files["word/document.xml"]);
    expect(documentXml).toContain('r:id="rIdLink1"');
    expect(documentXml).toContain("<w:hyperlink");
    expect(documentXml).toContain("<w:u ");
    const rels = new TextDecoder().decode(files["word/_rels/document.xml.rels"]);
    expect(rels).toContain('Target="https://apos.nxtgensec.org/"');
    expect(rels).toContain('TargetMode="External"');
    expect(result.links).toEqual(["https://apos.nxtgensec.org/"]);
  });

  it("emits bold run properties for bold runs", () => {
    const document = sampleDocument();
    document.pages[0].lines[0].runs = [
      { text: "Revenue:", bold: true },
      { text: " 1,200" },
    ];
    const result = buildDocx(document, { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).toContain("<w:b/>");
  });

  it("renders a rule below the paragraph when the source draws one", () => {
    const document = sampleDocument();
    document.pages[0].lines[0].ruleAfter = true;
    const result = buildDocx(document, { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).toContain(
      '<w:bottom w:val="single" w:sz="8" w:space="1" w:color="000000"/>',
    );
  });

  it("embeds page images as anchored pictures with media parts", () => {
    const document = sampleDocument();
    document.pages[0].images = [
      {
        bytes: new Uint8Array([137, 80, 78, 71, 1, 2, 3]),
        x: 511.8,
        y: 20.4,
        width: 55.5,
        height: 72,
      },
    ];
    const result = buildDocx(document, { mode: "flow" });
    const files = unzipSync(result.bytes);
    expect(Object.keys(files)).toContain("word/media/image1.png");
    const documentXml = new TextDecoder().decode(files["word/document.xml"]);
    expect(documentXml).toContain("<wp:anchor");
    expect(documentXml).toContain('r:embed="rIdImg1"');
    const rels = new TextDecoder().decode(files["word/_rels/document.xml.rels"]);
    expect(rels).toContain('Target="media/image1.png"');
    expect(result.images).toBe(1);
  });

  it("strips bare bullet markers without doubling them", () => {
    const document = sampleDocument();
    document.pages[0].lines[0].text = "• Led the team";
    document.pages[0].lines[0].runs = [
      { text: "•" },
      { text: " " },
      { text: "Led the team" },
    ];
    const result = buildDocx(document, { mode: "flow" });
    const documentXml = new TextDecoder().decode(
      unzipSync(result.bytes)["word/document.xml"],
    );
    expect(documentXml).not.toContain("• •");
    expect(documentXml).toContain("<w:t xml:space=\"preserve\">• </w:t>");
    expect(documentXml).toContain("Led the team");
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
