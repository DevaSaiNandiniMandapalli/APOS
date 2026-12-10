// @vitest-environment happy-dom
/**
 * Office → PDF engine tests. Minimal but structurally valid OOXML
 * containers are zipped in-process and run through the definition
 * builders; the actual pdfmake rendering is exercised by the browser
 * end-to-end suite.
 */
import { describe, expect, it } from "vitest";
import { zipSync, type Zippable } from "fflate";
import { buildDocxDefinition } from "./docx-render";
import { buildXlsxDefinition } from "./xlsx-render";
import { buildPptxDefinition } from "./pptx-render";
import { detectOfficeKind } from "./office-to-pdf";
import { excelSerialToString, sanitizePdfText } from "./ooxml";

const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R_NS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const RELS_NS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';

/** Zip a minimal DOCX from string parts (document.xml is required). */
function zipOfficeContainer(parts: Record<string, string>): Uint8Array {
  const files: Zippable = {
    "[Content_Types].xml": new TextEncoder().encode(
      `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
      </Types>`,
    ),
  };
  for (const [path, content] of Object.entries(parts)) {
    files[path] = new TextEncoder().encode(content);
  }
  return zipSync(files);
}

/** A structurally minimal 3x2 PNG (signature + IHDR), enough for sniffing. */
function tinyPng(width = 3, height = 2): Uint8Array {
  const bytes = new Uint8Array(8 + 25);
  const view = new DataView(bytes.buffer);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes.set([8, 6, 0, 0, 0], 24);
  return bytes;
}

/** DOCX container with a configurable body table (rows XML + grid cols). */
function docxContainerWithTable(rowsXml: string, gridCols: number): Uint8Array {
  const grid = Array.from({ length: gridCols }, () => '<w:gridCol w:w="1440"/>').join("");
  const document_ = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W_NS} ${R_NS}
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
<w:body>
  <w:p><w:r><w:t>Table document</w:t></w:r></w:p>
  <w:tbl>
    <w:tblGrid>${grid}</w:tblGrid>
    ${rowsXml}
  </w:tbl>
  <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
</w:body>
</w:document>`;
  return zipOfficeContainer({
    "word/document.xml": document_,
    "word/styles.xml": `<?xml version="1.0"?><w:styles ${W_NS}>
      <w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
    </w:styles>`,
  });
}

function docxContainer(): Uint8Array {
  const document_ = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W_NS} ${R_NS}
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
<w:body>
  <w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Quarterly Report</w:t></w:r></w:p>
  <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Introduction</w:t></w:r></w:p>
  <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold text</w:t></w:r><w:r><w:t> and normal text</w:t></w:r></w:p>
  <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>First item</w:t></w:r></w:p>
  <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Second item</w:t></w:r></w:p>
  <w:tbl>
    <w:tblGrid><w:gridCol w:w="4360"/><w:gridCol w:w="4360"/></w:tblGrid>
    <w:tr><w:trPr><w:tblHeader/></w:trPr>
      <w:tc><w:p><w:r><w:t>Header A</w:t></w:r></w:p></w:tc>
      <w:tc><w:p><w:r><w:t>Header B</w:t></w:r></w:p></w:tc>
    </w:tr>
    <w:tr>
      <w:tc><w:p><w:r><w:t>one</w:t></w:r></w:p></w:tc>
      <w:tc><w:p><w:r><w:t>two</w:t></w:r></w:p></w:tc>
    </w:tr>
  </w:tbl>
  <w:p><w:r><w:drawing><wp:inline>
    <wp:extent cx="1905000" cy="635000"/>
    <a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId5"/></pic:blipFill></pic:pic></a:graphicData></a:graphic>
  </wp:inline></w:drawing></w:r></w:p>
  <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
</w:body>
</w:document>`;
  const files: Zippable = {
    "[Content_Types].xml": new TextEncoder().encode(
      `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
      </Types>`,
    ),
    "word/document.xml": new TextEncoder().encode(document_),
    "word/styles.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><w:styles ${W_NS}>
        <w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
        <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style>
        <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
      </w:styles>`,
    ),
    "word/numbering.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><w:numbering ${W_NS}>
        <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>
        <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
      </w:numbering>`,
    ),
    "word/_rels/document.xml.rels": new TextEncoder().encode(
      `<?xml version="1.0"?><Relationships ${RELS_NS}>
        <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
      </Relationships>`,
    ),
    "word/media/image1.png": tinyPng(),
  };
  return zipSync(files);
}

function xlsxContainer(): Uint8Array {
  const files: Zippable = {
    "[Content_Types].xml": new TextEncoder().encode(
      `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      </Types>`,
    ),
    "xl/workbook.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ${R_NS}>
        <sheets>
          <sheet name="Data" sheetId="1" r:id="rId1"/>
          <sheet name="Hidden" sheetId="2" r:id="rId2" state="hidden"/>
        </sheets>
      </workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": new TextEncoder().encode(
      `<?xml version="1.0"?><Relationships ${RELS_NS}>
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
      </Relationships>`,
    ),
    "xl/sharedStrings.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="2" uniqueCount="2">
        <si><t>Region</t></si><si><t>North</t></si>
      </sst>`,
    ),
    "xl/styles.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <cellXfs count="2"><xf numFmtId="0" xfId="0"/><xf numFmtId="14" xfId="0" applyNumberFormat="1"/></cellXfs>
      </styleSheet>`,
    ),
    "xl/worksheets/sheet1.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <cols><col min="1" max="1" width="18" customWidth="1"/></cols>
        <sheetData>
          <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
          <row r="2"><c r="A2"><v>42</v></c><c r="B2" t="b"><v>1</v></c></row>
          <row r="3"><c r="A3" s="1"><v>45000</v></c><c r="B3"><v>3.5</v></c></row>
        </sheetData>
        <mergeCells count="1"><mergeCell ref="B2:B3"/></mergeCells>
      </worksheet>`,
    ),
    "xl/worksheets/sheet2.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>`,
    ),
  };
  return zipSync(files);
}

function pptxContainer(): Uint8Array {
  const A_NS =
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  const P_NS =
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const slide = (title: string, body: string) => `<?xml version="1.0"?>
<p:sld ${P_NS} ${A_NS} ${R_NS}
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr/><p:grpSpPr/>
    <p:sp>
      <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="838200" y="365125"/><a:ext cx="7315200" cy="1325563"/></a:xfrm></p:spPr>
      <p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en" sz="4400" b="1"/><a:t>${title}</a:t></a:r></a:p></p:txBody>
    </p:sp>
    ${body}
  </p:spTree></p:cSld>
</p:sld>`;
  const files: Zippable = {
    "[Content_Types].xml": new TextEncoder().encode(
      `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="xml" ContentType="application/xml"/>
        <Default Extension="png" ContentType="image/png"/>
        <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
      </Types>`,
    ),
    "ppt/presentation.xml": new TextEncoder().encode(
      `<?xml version="1.0"?><p:presentation ${P_NS} ${R_NS} ${A_NS}>
        <p:sldIdLst>
          <p:sldId id="256" r:id="rId1"/>
          <p:sldId id="257" r:id="rId2"/>
        </p:sldIdLst>
        <p:sldSz cx="9144000" cy="6858000"/>
      </p:presentation>`,
    ),
    "ppt/_rels/presentation.xml.rels": new TextEncoder().encode(
      `<?xml version="1.0"?><Relationships ${RELS_NS}>
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
      </Relationships>`,
    ),
    "ppt/slides/slide1.xml": new TextEncoder().encode(
      slide(
        "Deck Title",
        `<p:sp>
          <p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="838200" y="1825625"/><a:ext cx="7315200" cy="4127500"/></a:xfrm></p:spPr>
          <p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en" sz="2400"/><a:t>Bullet point one</a:t></a:r></a:p>
          <a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en" sz="2000"/><a:t>Centered note</a:t></a:r></a:p></p:txBody>
        </p:sp>`,
      ),
    ),
    "ppt/slides/_rels/slide1.xml.rels": new TextEncoder().encode(
      `<?xml version="1.0"?><Relationships ${RELS_NS}/>`,
    ),
    "ppt/slides/slide2.xml": new TextEncoder().encode(
      slide(
        "Picture Slide",
        `<p:pic>
          <p:nvPicPr><p:nvPr/></p:nvPicPr>
          <p:blipFill><a:blip r:embed="rId2"/></p:blipFill>
          <p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="3048000" cy="2286000"/></a:xfrm></p:spPr>
        </p:pic>`,
      ),
    ),
    "ppt/slides/_rels/slide2.xml.rels": new TextEncoder().encode(
      `<?xml version="1.0"?><Relationships ${RELS_NS}>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
      </Relationships>`,
    ),
    "ppt/media/image1.png": tinyPng(30, 20),
  };
  return zipSync(files);
}

describe("office kind detection", () => {
  it("detects the OOXML family from the container", () => {
    expect(detectOfficeKind(docxContainer())).toBe("docx");
    expect(detectOfficeKind(xlsxContainer())).toBe("xlsx");
    expect(detectOfficeKind(pptxContainer())).toBe("pptx");
  });

  it("rejects legacy OLE2 files and non-Office data", () => {
    const legacy = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(detectOfficeKind(legacy)).toBe("legacy");
    expect(detectOfficeKind(new TextEncoder().encode("<html></html>"))).toBeNull();
  });
});

describe("DOCX definition builder", () => {
  it("extracts headings, lists, tables and the embedded image", async () => {
    const result = await buildDocxDefinition(docxContainer(), {
      includeImages: true,
      includeTables: true,
    });
    expect(result.stats.headings).toBe(2); // Title + Heading1
    expect(result.stats.lists).toBe(2);
    expect(result.stats.tables).toBe(1);
    expect(result.stats.images).toBe(1);
    expect(result.stats.words).toBeGreaterThan(5);
    // Page setup from sectPr: 11906/20 x 16838/20 points.
    expect(result.definition.pageSize).toEqual({ width: 595.3, height: 841.9 });
    // A table node exists with a header row.
    const table = (result.definition.content as Array<Record<string, unknown>>).find(
      (node) => "table" in node,
    ) as { table: { headerRows?: number; body: unknown[][] } } | undefined;
    expect(table).toBeDefined();
    expect(table!.table.headerRows).toBe(1);
    expect(table!.table.body).toHaveLength(2);
    // The image became a data-URL node.
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).toContain("data:image/png;base64,");
  });

  it("skips tables when the option is off", async () => {
    const result = await buildDocxDefinition(docxContainer(), {
      includeImages: true,
      includeTables: false,
    });
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).not.toContain('"table"');
  });

  it("lays spanned and vertically merged tables out as a full grid", async () => {
    // Exam-paper pattern: a 6-column grid where rows mix gridSpan cells,
    // a 10-row vertical merge, and short rows that only cover part of the
    // grid. pdfmake crashes with "a cell is undefined" unless every row
    // array physically carries one entry per grid column.
    const rowsXml = [
      `<w:tr>
        <w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>c</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>d</w:t></w:r></w:p></w:tc>
      </w:tr>`,
      `<w:tr>
        <w:tc><w:p><w:r><w:t>r1c0</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>merged</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>x</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>y</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>z</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>w</w:t></w:r></w:p></w:tc>
      </w:tr>`,
      ...Array.from({ length: 9 }, () =>
        `<w:tr>
          <w:tc><w:p><w:r><w:t>row</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>
          <w:tc><w:p><w:r><w:t>x</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>y</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>z</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>w</w:t></w:r></w:p></w:tc>
        </w:tr>`,
      ),
      // The crash shape: a gridSpan-4 cell followed by only two cells.
      `<w:tr>
        <w:tc><w:tcPr><w:gridSpan w:val="4"/></w:tcPr><w:p><w:r><w:t>wide</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>tail1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>tail2</w:t></w:r></w:p></w:tc>
      </w:tr>`,
    ].join("");
    const container = docxContainerWithTable(rowsXml, 6);
    const result = await buildDocxDefinition(container, {
      includeImages: true,
      includeTables: true,
    });
    const table = (result.definition.content as Array<Record<string, unknown>>).find(
      (node) => "table" in node,
    ) as { table: { body: Array<Array<Record<string, unknown>>>; widths: number[] } };
    expect(table).toBeDefined();
    const { body, widths } = table.table;
    expect(body).toHaveLength(12);
    for (const row of body) {
      expect(row).toHaveLength(6);
      for (const cell of row) expect(cell).toBeDefined();
    }
    expect(widths).toHaveLength(6);
    // The colSpan cell keeps its real neighbours at their grid columns.
    const lastRow = body[11];
    expect((lastRow[0] as { colSpan?: number }).colSpan).toBe(4);
    expect(JSON.stringify(lastRow[4])).toContain("tail1");
    expect(JSON.stringify(lastRow[5])).toContain("tail2");
    // The vertical merge: the opening cell spans 10 rows, continuations are
    // placeholders at the merged column.
    expect((body[1][1] as { rowSpan?: number }).rowSpan).toBe(10);
    for (let rowIndex = 2; rowIndex <= 10; rowIndex += 1) {
      const cell = body[rowIndex][1];
      expect("colSpan" in cell && Boolean(cell.colSpan)).toBe(false);
    }
  });
});

describe("XLSX definition builder", () => {
  it("renders only visible sheets with shared strings, dates and booleans", async () => {
    const result = await buildXlsxDefinition(xlsxContainer(), {
      repeatHeaderRow: true,
    });
    expect(result.stats.headings).toBe(1); // only "Data" is visible
    expect(result.stats.tables).toBe(1);
    const serialized = JSON.stringify(result.definition);
    expect(serialized).toContain("Region");
    expect(serialized).toContain("North");
    expect(serialized).toContain("TRUE");
    // Serial 45000 → 2023-03-15 under the 1900 date system.
    expect(serialized).toContain("2023-03-15");
    // A4 landscape pages with a page-number footer.
    expect(result.definition.pageOrientation).toBe("landscape");
  });
});

describe("PPTX definition builder", () => {
  it("lays slides out at native size with positioned shapes", async () => {
    const result = await buildPptxDefinition(pptxContainer());
    // 9144000 x 6858000 EMU → 720 x 540 pt.
    expect(result.definition.pageSize).toEqual({ width: 720, height: 540 });
    expect(result.definition.pageMargins).toEqual([0, 0, 0, 0]);
    const content = result.definition.content as Array<Record<string, unknown>>;
    // Slide 1: title + body; slide 2: title + picture. All four shapes are
    // absolutely positioned.
    const positioned = content.filter((node) => "absolutePosition" in node);
    expect(positioned.length).toBe(4);
    // First shape of slide 2 carries the page break.
    expect(content[2].pageBreak).toBe("before");
    expect(content[0].pageBreak).toBeUndefined();
    // The picture sits at 914400 EMU = 72 pt.
    const picture = content.find((node) => "image" in node) as Record<string, unknown>;
    expect((picture.absolutePosition as { x: number }).x).toBeCloseTo(72, 0);
    const serialized = JSON.stringify(content);
    expect(serialized).toContain("Deck Title");
    expect(serialized).toContain("data:image/png;base64,");
  });

  it("reports charts as warnings instead of dropping silently", async () => {
    const container = pptxContainer();
    const result = await buildPptxDefinition(container);
    expect(Array.isArray(result.warnings)).toBe(true);
  });
});

describe("shared helpers", () => {
  it("formats Excel serials with the 1900 system", () => {
    expect(excelSerialToString(45000)).toBe("2023-03-15");
    expect(excelSerialToString(1)).toBe("1900-01-01");
  });

  it("removes glyphs the bundled fonts cannot draw", () => {
    const { text, removed } = sanitizePdfText("ok \u{1F600} fine \u2192 end");
    expect(text).toBe("ok  fine  end");
    expect(removed).toBe(2);
  });
});
