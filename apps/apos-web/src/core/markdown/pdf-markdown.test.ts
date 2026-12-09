import { describe, expect, it } from "vitest";
import { applyPdfMatrix, normalizeViewportRect } from "./pdf-coordinates";
import {
  buildHeadingClusters,
  buildLines,
  buildMarkdownBlocks,
  detectColumns,
  detectHeadingLevel,
  detectRepeatedHeaderFooter,
  detectTables,
  headingLevelForSize,
  orderPageLines,
  parseListLine,
} from "./pdf-structure";
import {
  convertPdfToMarkdown,
  escapeMarkdownText,
  renderMarkdown,
  renderMarkdownTable,
  safeLinkUrl,
  validateMarkdownOutput,
} from "./pdf-markdown";
import type {
  PdfLine,
  PdfMarkdownOptions,
  PdfPageModel,
  PdfTextItem,
} from "./pdf-markdown-types";

const options: PdfMarkdownOptions = {
  pages: [],
  detectHeadings: true,
  pageMarkerMode: "comments",
  detectTables: true,
  preserveLinks: true,
  includeImageReferences: true,
  headerFooterMode: "preserve",
};

function item(
  text: string,
  x: number,
  y: number,
  height = 10,
  width = text.length * 5,
  page = 1,
): PdfTextItem {
  return {
    page,
    text,
    x,
    y,
    width,
    height,
    fontName: "g_d0_f1",
    direction: "ltr",
  };
}

function page(items: PdfTextItem[], pageNumber = 1, width = 595, height = 842): PdfPageModel {
  return {
    pageNumber,
    width,
    height,
    rotation: 0,
    items,
    lines: [],
    links: [],
    images: [],
  };
}

function line(text: string, x0: number, y: number, width = text.length * 5): PdfLine {
  return {
    page: 1,
    y,
    x0,
    x1: x0 + width,
    text,
    items: [item(text, x0, y, 10, width)],
    fontSize: 10,
    column: -1,
  };
}

describe("PDF coordinate normalization", () => {
  it("applies translation and rotation matrices", () => {
    expect(applyPdfMatrix([1, 0, 0, 1, 10, 20], 5, 7)).toEqual({ x: 15, y: 27 });
    expect(applyPdfMatrix([0, 1, -1, 0, 100, 200], 5, 0)).toEqual({ x: 100, y: 205 });
  });

  it("normalizes reversed annotation rectangles", () => {
    expect(normalizeViewportRect([1, 0, 0, 1, 0, 0], [20, 30, 10, 15])).toEqual({
      x0: 10,
      y0: 15,
      x1: 20,
      y1: 30,
    });
  });
});

describe("line and column reconstruction", () => {
  it("groups items and splits clear column gutters", () => {
    const lines = buildLines([
      item("Left column text that is long", 50, 100, 10, 140),
      item("Right column text that is long", 350, 100, 10, 150),
      item("Another left line that is long", 50, 120, 10, 150),
      item("Another right line that is long", 350, 120, 10, 160),
    ]);
    expect(lines).toHaveLength(4);
    expect(lines.map((entry) => entry.x0)).toEqual([50, 350, 50, 350]);
  });

  it("detects a two-column gutter and preserves heading/note flow", () => {
    const lines = [
      line("Document heading", 50, 50, 120),
      line("Left column text that is long", 50, 100, 160),
      line("Left second line that is long", 50, 120, 160),
      line("Left third line that is long", 50, 140, 150),
      line("Right column text that is long", 350, 100, 170),
      line("Right second line that is long", 350, 120, 170),
      line("Right third line that is long", 350, 140, 160),
      line("Closing note below columns", 50, 200, 170),
    ];
    const columns = detectColumns(lines, 595);
    expect(columns.count).toBe(2);
    const warnings: Array<{ code: string; message: string }> = [];
    const ordered = orderPageLines(lines, columns, 595, warnings, 1);
    expect(ordered.map((entry) => entry.text)).toEqual([
      "Document heading",
      "Left column text that is long",
      "Left second line that is long",
      "Left third line that is long",
      "Right column text that is long",
      "Right second line that is long",
      "Right third line that is long",
      "Closing note below columns",
    ]);
  });

  it("falls back when no reliable gutter exists", () => {
    const lines = [
      line("Single column line one", 50, 100, 180),
      line("Single column line two", 50, 120, 180),
      line("Single column line three", 50, 140, 180),
    ];
    expect(detectColumns(lines, 595).count).toBe(1);
  });

  it("detects repeated header/footer text across pages", () => {
    const pages = [1, 2, 3].map((pageNumber) => {
      const value = page([], pageNumber);
      value.lines = [
        line("APOS Quarterly Report", 50, 40, 120),
        line(`Body text page ${pageNumber}`, 50, 100, 120),
        line(`Page ${pageNumber}`, 50, 810, 30),
      ];
      return value;
    });
    const repeated = detectRepeatedHeaderFooter(pages);
    expect(repeated.size).toBeGreaterThan(0);
  });
});

describe("heading and list detection", () => {
  it("uses relative size thresholds and rejects page numbers", () => {
    expect(detectHeadingLevel("Main title", 20, 10)).toBe(1);
    expect(detectHeadingLevel("Section title", 14, 10)).toBe(2);
    expect(detectHeadingLevel("Small heading", 12, 10)).toBe(3);
    expect(detectHeadingLevel("Ordinary body text", 10, 10)).toBeNull();
    expect(detectHeadingLevel("12", 20, 10)).toBeNull();
  });

  it("parses ordered, unordered and nested lists without treating negatives as bullets", () => {
    expect(parseListLine(line("- First item", 50, 700), 50)).toMatchObject({
      ordered: false,
      text: "First item",
    });
    expect(parseListLine(line("2. Second item", 50, 700), 50)).toMatchObject({
      ordered: true,
      text: "Second item",
    });
    expect(parseListLine(line("  - Nested item", 72, 700), 50)?.depth).toBe(1);
    expect(parseListLine(line("-5 is negative", 50, 700), 50)).toBeNull();
    expect(parseListLine(line("- Top level", 60, 700), 60)?.depth).toBe(0);
    expect(parseListLine(line("  - Nested", 84, 700), 60)?.depth).toBe(1);
  });

  it("clusters large text sizes into relative heading levels", () => {
    const clusters = buildHeadingClusters([25, 18, 16, 14, 13]);
    expect(headingLevelForSize(25, clusters)).toBe(1);
    expect(headingLevelForSize(18, clusters)).toBe(2);
    expect(headingLevelForSize(16, clusters)).toBe(2);
    expect(headingLevelForSize(14, clusters)).toBe(3);
    expect(headingLevelForSize(13, clusters)).toBe(3);
  });
});

describe("simple table detection", () => {
  it("detects a consistent three-row table", () => {
    const rows = [
      ["Region", "Units", "Revenue"],
      ["North", "120", "$1,240"],
      ["South", "80", "$980"],
    ];
    const items: PdfTextItem[] = [];
    rows.forEach((row, rowIndex) => {
      row.forEach((cell, columnIndex) => {
        items.push(item(cell, 50 + columnIndex * 120, 100 + rowIndex * 24, 10, cell.length * 5));
      });
    });
    const tables = detectTables(page(items), true, []);
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toEqual(rows);
    expect(tables[0].confidence).toBe("high");
  });

  it("does not convert a two-column page into a table", () => {
    const items = [100, 120, 140, 160].flatMap((y) => [
      item("Long left column content", 50, y, 10, 120),
      item("Long right column content", 350, y, 10, 130),
    ]);
    expect(detectTables(page(items), true, [])).toHaveLength(0);
  });
});

describe("Markdown safety and output", () => {
  it("escapes HTML and Markdown structural characters", () => {
    const escaped = escapeMarkdownText("<script>alert(1)</script> # heading | pipe *bold*");
    expect(escaped).not.toContain("<script>");
    expect(escaped).toContain("&lt;script&gt;");
    expect(escaped).toContain("\\#");
    expect(escaped).toContain("\\|");
    expect(escaped).toContain("\\*bold\\*");
  });

  it("allows only safe URL schemes", () => {
    expect(safeLinkUrl("https://example.com/a(b)")).toContain("https://example.com");
    expect(safeLinkUrl("mailto:test@example.com")).toBe("mailto:test@example.com");
    expect(safeLinkUrl("javascript:alert(1)")).toBeNull();
    expect(safeLinkUrl("data:text/html,test")).toBeNull();
    expect(safeLinkUrl("file:///etc/passwd")).toBeNull();
  });

  it("renders tables with escaped pipes and empty cells", () => {
    const table = renderMarkdownTable({
      page: 1,
      rows: [
        ["A|B", "C"],
        ["1", ""],
        ["2", "x"],
      ],
      header: true,
      top: 700,
      bottom: 650,
      x0: 0,
      x1: 200,
      confidence: "high",
    });
    expect(table).toContain("| A\\|B | C |");
    expect(table).toContain("| 1 |  |");
  });

  it("rejects unsafe generated output", () => {
    expect(() => validateMarkdownOutput("> <script>alert(1)</script>")).toThrow();
    expect(() => validateMarkdownOutput("[x](javascript:alert(1))")).toThrow();
    expect(() => validateMarkdownOutput("Safe **markdown**")).not.toThrow();
    expect(() =>
      validateMarkdownOutput(escapeMarkdownText("[x](javascript:alert(1))")),
    ).not.toThrow();
  });
});

describe("full block and document rendering", () => {
  it("builds headings, paragraphs, lists, tables and image references", () => {
    const contentPage = page([
      item("Document title", 50, 100, 20),
      item("Body paragraph text", 50, 140, 10),
      item("- First item", 50, 170, 10),
      item("- Second item", 72, 190, 10),
    ]);
    contentPage.images = [{ page: 1, index: 1, width: 800, height: 600 }];
    const result = buildMarkdownBlocks([contentPage], options);
    expect(result.blocks.some((block) => block.kind === "heading")).toBe(true);
    expect(result.blocks.some((block) => block.kind === "list")).toBe(true);
    const markdown = renderMarkdown(
      [contentPage],
      result.blocks,
      result.emptyPages,
      options,
    );
    expect(markdown).toContain("<!-- apos:page 1 -->");
    expect(markdown).toContain("Image reference");
    expect(markdown).toContain("- First item");
  });

  it("uses a safe placeholder for an empty page when other pages have text", () => {
    const first = page([item("Text on page one", 50, 100, 10)], 1);
    const second = page([], 2);
    const result = buildMarkdownBlocks([first, second], options);
    const markdown = renderMarkdown(
      [first, second],
      result.blocks,
      result.emptyPages,
      options,
    );
    expect(markdown).toContain("_No extractable text on this page._");
  });

  it("honours cancelled conversion before parsing", async () => {
    const controller = new AbortController();
    controller.abort();
    const file = new File([new Uint8Array([1, 2, 3])], "test.pdf", {
      type: "application/pdf",
    });
    await expect(
      convertPdfToMarkdown(file, options, { signal: controller.signal }),
    ).rejects.toMatchObject({ code: "cancelled" });
  });
});
