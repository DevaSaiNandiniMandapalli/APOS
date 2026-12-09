import { describe, expect, it } from "vitest";
import { escapeHtml, renderHtml, validateHtmlOutput } from "./pdf-html";
import type {
  PdfMarkdownBlock,
  PdfMarkdownOptions,
  PdfPageModel,
} from "@/core/markdown/pdf-markdown-types";

const options: PdfMarkdownOptions = {
  pages: [1],
  detectHeadings: true,
  pageMarkerMode: "comments",
  detectTables: true,
  preserveLinks: true,
  includeImageReferences: true,
  headerFooterMode: "preserve",
};

const page: PdfPageModel = {
  pageNumber: 1,
  width: 595,
  height: 842,
  rotation: 0,
  items: [],
  lines: [],
  links: [],
  images: [],
};

describe("PDF to HTML rendering", () => {
  it("escapes document text and builds semantic page sections", () => {
    const blocks: PdfMarkdownBlock[] = [
      {
        kind: "heading",
        page: 1,
        order: 0,
        text: "Report <script>",
        level: 1,
        confidence: "high",
      },
      {
        kind: "paragraph",
        page: 1,
        order: 1,
        text: "A & B < C",
        confidence: "high",
        linkUrl: "https://example.com/report",
      },
      {
        kind: "list",
        page: 1,
        order: 2,
        text: "First",
        ordered: false,
        depth: 0,
        confidence: "high",
      },
      {
        kind: "table",
        page: 1,
        order: 3,
        confidence: "high",
        table: {
          page: 1,
          rows: [
            ["Name", "Value"],
            ["Alpha", "1"],
          ],
          header: true,
          top: 10,
          bottom: 20,
          x0: 10,
          x1: 100,
          confidence: "high",
        },
      },
      {
        kind: "image",
        page: 1,
        order: 4,
        confidence: "medium",
        image: { page: 1, index: 1, width: 20, height: 30 },
      },
    ];
    const html = renderHtml([page], blocks, [], options, "Report");
    expect(html).toContain('id="page-1"');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain('href="https://example.com/report"');
    expect(html).toContain("<table>");
    expect(html).toContain("<ul>");
    expect(html).toContain("image-ref");
    expect(html).toContain("apos:page 1");
    expect(() => validateHtmlOutput(html)).not.toThrow();
  });

  it("drops unsafe link schemes", () => {
    const block: PdfMarkdownBlock = {
      kind: "paragraph",
      page: 1,
      order: 0,
      text: "Unsafe",
      confidence: "high",
      linkUrl: "javascript:alert(1)",
    };
    const html = renderHtml([page], [block], [], options, "Unsafe");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("Unsafe");
  });

  it("rejects active content in generated output", () => {
    expect(() => validateHtmlOutput('<script>alert(1)</script>')).toThrow();
    expect(() =>
      validateHtmlOutput('<a href="javascript:alert(1)">x</a>'),
    ).toThrow();
  });

  it("escapes HTML entities", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });
});
