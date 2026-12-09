// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  buildHtmlDefinition,
  createHtmlBuildContext,
  sanitizeHtml,
  type HtmlPdfOptions,
} from "./html-document";
const options: HtmlPdfOptions = {
  pageSize: "A4",
  orientation: "portrait",
  margin: 36,
  header: "APOS",
  footer: "Generated locally",
  pageNumbers: true,
};

function build(source: string) {
  const context = createHtmlBuildContext(595.28 - 36 * 2);
  const document_ = sanitizeHtml(source, context);
  return buildHtmlDefinition(document_, options, "fixture", context);
}

describe("HTML PDF document builder", () => {
  it("builds headings, paragraphs, lists, tables and code blocks", () => {
    const result = build(
      [
        "<h1>Title</h1>",
        "<p>Paragraph with <strong>bold</strong> and <code>code</code>.</p>",
        "<ul><li>One</li><li>Two</li></ul>",
        "<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>",
        "<pre><code>const x = 1;</code></pre>",
      ].join("\n"),
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(result.stats.headings).toBe(1);
    expect(result.stats.tables).toBe(1);
    expect(result.stats.codeBlocks).toBe(1);
    expect(result.stats.lists).toBe(1);
    expect(serialized).toContain("Title");
    expect(serialized).toContain("const x = 1;");
    expect(result.definition.pageSize).toBe("A4");
    expect(result.definition.pageOrientation).toBe("portrait");
  });

  it("keeps safe links clickable and strips unsafe schemes", () => {
    const safe = build('<p><a href="https://example.com">APOS</a></p>');
    expect(JSON.stringify(safe.definition.content)).toContain(
      '"link":"https://example.com"',
    );
    expect(safe.stats.links).toBe(1);

    const unsafe = build('<p><a href="javascript:alert(1)">bad</a></p>');
    expect(JSON.stringify(unsafe.definition.content)).not.toContain(
      "javascript:",
    );
    expect(unsafe.stats.links).toBe(0);
    expect(unsafe.warnings.join(" ")).toContain("unsupported scheme");
  });

  it("does not load external images and shows alt text", () => {
    const result = build('<p><img src="https://example.com/pixel.png" alt="tracker" /></p>');
    expect(JSON.stringify(result.definition.content)).toContain("tracker");
    expect(JSON.stringify(result.definition.content)).not.toContain(
      "https://example.com/pixel.png",
    );
    expect(result.warnings.join(" ")).toContain("Images in HTML are not loaded");
  });

  it("removes scripts, styles, iframes and form controls without executing them", () => {
    const result = build(
      [
        "<script>alert('xss')</script>",
        "<style>body { background: red; }</style>",
        "<iframe src=\"https://example.com\"></iframe>",
        "<form><input type=\"text\" value=\"secret\" /></form>",
        "<h1>Safe</h1>",
      ].join("\n"),
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).not.toContain("alert");
    expect(serialized).not.toContain("background: red");
    expect(serialized).not.toContain("secret");
    expect(serialized).toContain("Safe");
    expect(result.stats.removedElements).toBeGreaterThanOrEqual(4);
    expect(result.warnings.join(" ")).toContain("Script elements were removed");
  });

  it("drops event-handler and style attributes", () => {
    const result = build(
      '<p onclick="alert(1)" style="color:red" class="fancy" onmouseover="steal()">text</p>',
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).toContain("text");
    expect(serialized).not.toContain("onclick");
    expect(serialized).not.toContain("onmouseover");
    expect(serialized).not.toContain("color:red");
  });

  it("supports nested lists and ordered lists", () => {
    const result = build(
      [
        "<ol>",
        "  <li>First</li>",
        "  <li>Second",
        "    <ul><li>Nested A</li><li>Nested B</li></ul>",
        "  </li>",
        "</ol>",
      ].join("\n"),
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).toContain("First");
    expect(serialized).toContain("Nested B");
    expect(result.stats.lists).toBe(2);
  });

  it("renders blockquotes with an accent bar and preserves block structure", () => {
    const result = build(
      "<blockquote><p>Quoted wisdom</p></blockquote><hr /><p>After</p>",
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).toContain("Quoted wisdom");
    expect(serialized).toContain("After");
    expect(serialized).toContain('"type":"line"');
  });

  it("supports definition lists", () => {
    const result = build(
      "<dl><dt>Term</dt><dd>Definition</dd></dl>",
    );
    const serialized = JSON.stringify(result.definition.content);
    expect(serialized).toContain("Term");
    expect(serialized).toContain("Definition");
  });

  it("counts words from rendered text only", () => {
    const result = build(
      "<p>one two three</p><!-- comment hidden --><style>ignored { }</style>",
    );
    expect(result.stats.words).toBe(3);
  });

  it("returns sanitized HTML for the preview that matches the PDF", () => {
    const result = build(
      [
        "<h2>Heading</h2>",
        "<script>alert(1)</script>",
        '<p><a href="javascript:x()">no</a> <a href="https://apos.local">yes</a></p>',
      ].join("\n"),
    );
    expect(result.sanitizedHtml).toContain("<h2>Heading</h2>");
    expect(result.sanitizedHtml).not.toContain("<script");
    expect(result.sanitizedHtml).not.toContain("javascript:");
    expect(result.sanitizedHtml).toContain('href="https://apos.local"');
  });

  it("enforces the element budget", () => {
    const context = createHtmlBuildContext(595.28 - 36 * 2);
    context.elementBudget = 10;
    expect(() =>
      sanitizeHtml("<p>".repeat(50) + "x" + "</p>".repeat(50), context),
    ).toThrow();
  });
});
