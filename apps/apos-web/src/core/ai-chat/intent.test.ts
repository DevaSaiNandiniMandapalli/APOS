import { describe, expect, it } from "vitest";
import {
  chatFileKind,
  parseChatIntent,
  parseRangesToIndices,
} from "./intent";

const pdfFile = { name: "report.pdf", kind: "pdf" as const };
const wordFile = { name: "notes.docx", kind: "word" as const };
const imageFile = { name: "scan.png", kind: "image" as const };

describe("chatFileKind", () => {
  it("classifies common extensions", () => {
    expect(chatFileKind("a.pdf")).toBe("pdf");
    expect(chatFileKind("a.docx")).toBe("word");
    expect(chatFileKind("a.XLSX")).toBe("excel");
    expect(chatFileKind("a.pptx")).toBe("powerpoint");
    expect(chatFileKind("a.jpeg")).toBe("image");
    expect(chatFileKind("a.md")).toBe("markdown");
    expect(chatFileKind("a.html")).toBe("html");
    expect(chatFileKind("a.txt")).toBe("text");
    expect(chatFileKind("a.xyz")).toBe("unknown");
  });
});

describe("parseChatIntent - conversions", () => {
  it("parses convert to PDF for office files", () => {
    const intent = parseChatIntent("convert this to pdf", [wordFile]);
    expect(intent).toEqual({ kind: "convert", target: "pdf" });
  });

  it("parses make it a pdf phrasing", () => {
    const intent = parseChatIntent("make it a pdf please", [imageFile]);
    expect(intent).toEqual({ kind: "convert", target: "pdf" });
  });

  it("refuses pdf target when the file is already pdf", () => {
    const intent = parseChatIntent("convert this to pdf", [pdfFile]);
    expect(intent.kind).toBe("unknown");
  });

  it("parses pdf to word", () => {
    const intent = parseChatIntent("pdf to word", [pdfFile]);
    expect(intent).toEqual({ kind: "convert", target: "docx" });
  });

  it("parses convert to excel phrasing", () => {
    const intent = parseChatIntent("convert this to excel", [pdfFile]);
    expect(intent).toEqual({ kind: "convert", target: "xlsx" });
  });

  it("parses convert to powerpoint", () => {
    const intent = parseChatIntent("turn this into powerpoint slides", [pdfFile]);
    expect(intent).toEqual({ kind: "convert", target: "pptx" });
  });

  it("parses pdf to jpg", () => {
    const intent = parseChatIntent("convert this pdf to jpg", [pdfFile]);
    expect(intent).toEqual({ kind: "convert", target: "jpg" });
  });

  it("parses image format conversion", () => {
    const intent = parseChatIntent("convert to png", [imageFile]);
    expect(intent).toEqual({ kind: "convert", target: "png" });
  });

  it("refuses office output without a pdf source", () => {
    const intent = parseChatIntent("convert this to word", [imageFile]);
    expect(intent.kind).toBe("unknown");
  });

  it("asks for files when none are attached", () => {
    const intent = parseChatIntent("convert this to word", []);
    expect(intent.kind).toBe("unknown");
  });
});

describe("parseChatIntent - pdf operations", () => {
  it("parses merge", () => {
    const intent = parseChatIntent("merge these", [pdfFile, pdfFile]);
    expect(intent).toEqual({ kind: "merge" });
  });

  it("parses split every page", () => {
    const intent = parseChatIntent("split every page", [pdfFile]);
    expect(intent).toEqual({ kind: "split", mode: "every-page" });
  });

  it("parses split every n pages", () => {
    const intent = parseChatIntent("split every 5 pages", [pdfFile]);
    expect(intent).toEqual({ kind: "split", mode: "every-n", pagesPerFile: 5 });
  });

  it("parses split with ranges", () => {
    const intent = parseChatIntent("split pages 1-3, 7", [pdfFile]);
    expect(intent).toEqual({ kind: "split", mode: "ranges", ranges: "1-3,7" });
  });

  it("parses extract pages", () => {
    const intent = parseChatIntent("extract pages 2-4", [pdfFile]);
    expect(intent).toEqual({ kind: "extract", ranges: "2-4" });
  });

  it("parses rotate with degrees", () => {
    const intent = parseChatIntent("rotate 180 degrees", [pdfFile]);
    expect(intent).toEqual({ kind: "rotate", angle: 180 });
  });

  it("parses rotate clockwise default", () => {
    const intent = parseChatIntent("rotate the pages", [pdfFile]);
    expect(intent).toEqual({ kind: "rotate", angle: 90 });
  });

  it("parses counterclockwise rotation", () => {
    const intent = parseChatIntent("rotate counterclockwise", [pdfFile]);
    expect(intent).toEqual({ kind: "rotate", angle: 270 });
  });

  it("parses compress with default mode", () => {
    const intent = parseChatIntent("compress this", [pdfFile]);
    expect(intent).toEqual({ kind: "compress", mode: "balanced" });
  });

  it("parses strong compression", () => {
    const intent = parseChatIntent("compress it as much as possible, maximum", [pdfFile]);
    expect(intent).toEqual({ kind: "compress", mode: "high" });
  });
});

describe("parseChatIntent - fallbacks", () => {
  it("returns help for empty input", () => {
    expect(parseChatIntent("", [])).toEqual({ kind: "help" });
    expect(parseChatIntent("help", [])).toEqual({ kind: "help" });
  });

  it("returns an honest unknown for unrecognized commands", () => {
    const intent = parseChatIntent("make me a sandwich", [pdfFile]);
    expect(intent.kind).toBe("unknown");
  });
});

describe("parseRangesToIndices", () => {
  it("converts 1-based ranges to 0-based indices", () => {
    expect(parseRangesToIndices("1-3, 5", 10)).toEqual([0, 1, 2, 4]);
  });

  it("clamps to the page count and deduplicates", () => {
    expect(parseRangesToIndices("4-99, 4", 5)).toEqual([3, 4]);
  });

  it("returns nothing when all pages are out of range", () => {
    expect(parseRangesToIndices("9-12", 5)).toEqual([]);
  });
});
