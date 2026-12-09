import MarkdownIt from "markdown-it";
import { describe, expect, it } from "vitest";
import {
  buildMarkdownDefinition,
  type MarkdownPdfOptions,
} from "./markdown-document";

const options: MarkdownPdfOptions = {
  pageSize: "A4",
  orientation: "portrait",
  margin: 36,
  header: "APOS",
  footer: "Generated locally",
  pageNumbers: true,
};

function build(source: string) {
  const parser = new MarkdownIt({ html: false, linkify: false, typographer: true });
  const tokens = parser.parse(source, {});
  return buildMarkdownDefinition(tokens, source, options, "fixture");
}

describe("Markdown PDF document builder", () => {
  it("builds headings, paragraphs, lists, tables and code blocks", () => {
    const result = build(
      [
        "# Title",
        "",
        "Paragraph with **bold** and `code`.",
        "",
        "- One",
        "- Two",
        "",
        "| A | B |",
        "| --- | --- |",
        "| 1 | 2 |",
        "",
        "```ts",
        "const x = 1;",
        "```",
      ].join("\n"),
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(result.stats.headings).toBe(1);
    expect(result.stats.tables).toBe(1);
    expect(result.stats.codeBlocks).toBe(1);
    expect(serialized).toContain("Title");
    expect(serialized).toContain("const x = 1");
    expect(result.definition.pageSize).toBe("A4");
    expect(result.definition.pageOrientation).toBe("portrait");
    expect(result.warnings).not.toContain(
      "Raw HTML was ignored. Markdown content was still converted.",
    );
  });

  it("keeps safe links clickable and strips unsafe schemes", () => {
    const safe = build("[APOS](https://example.com)");
    expect(JSON.stringify(safe.definition.content)).toContain(
      '"link":"https://example.com"',
    );

    const unsafe = build("[bad](javascript:alert(1))");
    expect(JSON.stringify(unsafe.definition.content)).not.toContain(
      '"link":"javascript:',
    );
    expect(unsafe.warnings.join(" ")).toContain("Unsafe link schemes");
  });

  it("does not load external images", () => {
    const result = build("![tracker](https://example.com/pixel.png)");
    expect(JSON.stringify(result.definition.content)).toContain("tracker");
    expect(JSON.stringify(result.definition.content)).not.toContain(
      "https://example.com/pixel.png",
    );
    expect(result.warnings.join(" ")).toContain("Images in Markdown are not loaded");
  });

  it("never turns raw HTML into a script or executable node", () => {
    const result = build(
      ["<script>alert('xss')</script>", "", "# Safe"].join("\n"),
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).not.toContain('"link"');
    expect(serialized).not.toContain('"image"');
    expect(result.warnings.join(" ")).toContain(
      "Raw HTML is displayed as plain text",
    );
  });

  it("records headings, tables, links and words for the conversion summary", () => {
    const result = build(
      ["## Report", "", "| A | B |", "| --- | --- |", "| 1 | 2 |"].join("\n"),
    );
    expect(result.stats.headings).toBeGreaterThanOrEqual(1);
    expect(result.stats.tables).toBe(1);
    expect(result.stats.words).toBeGreaterThan(0);
  });
});
