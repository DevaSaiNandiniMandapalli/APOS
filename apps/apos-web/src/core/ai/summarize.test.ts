import { describe, expect, it } from "vitest";
import { summarizeSource } from "./summarize";
import type { SummarySource } from "./document-text";

const source: SummarySource = {
  fileName: "fixture.txt",
  kind: "text",
  characters: 380,
  warnings: [],
  segments: [
    {
      label: "Page 1",
      text:
        "APOS is a privacy-first document workspace. " +
        "The local summarizer selects source sentences using term frequency. " +
        "It never uploads a document to an external provider. " +
        "Extractive summaries preserve the original wording of selected sentences.",
    },
    {
      label: "Page 2",
      text:
        "Users should verify important claims against the source document. " +
        "Scanned PDFs require OCR before summarization. " +
        "Generated output is labelled as extractive rather than generative.",
    },
  ],
};

describe("APOS extractive summarizer", () => {
  it("selects source sentences in source order", () => {
    const result = summarizeSource(source, { length: "short", format: "markdown" });
    expect(result.selectedCount).toBe(3);
    expect(result.text).toContain("Extractive summary");
    expect(result.text).toContain("Generated locally");
    expect(result.text).toContain("Page 1");
    expect(result.text).toContain("privacy-first");
    expect(result.text).not.toMatch(/hallucinat/i);
  });

  it("supports plain text and longer summaries", () => {
    const result = summarizeSource(source, { length: "long", format: "text" });
    expect(result.selectedCount).toBe(7);
    expect(result.name.endsWith("-summary.txt")).toBe(true);
    expect(result.text).not.toContain("# Extractive summary");
  });

  it("rejects a source with no usable sentences", () => {
    expect(() =>
      summarizeSource(
        {
          fileName: "empty.txt",
          kind: "text",
          characters: 20,
          warnings: [],
          segments: [{ label: "Page 1", text: "short" }],
        },
        { length: "short", format: "text" },
      ),
    ).toThrow(/no complete sentences/i);
  });
});
