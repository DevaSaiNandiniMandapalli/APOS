import { describe, expect, it } from "vitest";
import {
  analyzeBatchFile,
  buildBatchPlan,
  classifyFileBytes,
} from "./batch-intel";

const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer<<>>\n%%EOF");
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const ZIP_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
const GIF_BYTES = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const TEXT_BYTES = new TextEncoder().encode("# Notes\n\nSome plain markdown text for the batch.");
const HTML_BYTES = new TextEncoder().encode("<!DOCTYPE html><html><body>page</body></html>");

describe("Batch Intelligence - byte classification", () => {
  it("classifies by magic signature, not extension", () => {
    expect(classifyFileBytes("doc.pdf", PDF_BYTES)).toBe("pdf");
    expect(classifyFileBytes("pic.png", PNG_BYTES)).toBe("png");
    expect(classifyFileBytes("pic.jpg", JPEG_BYTES)).toBe("jpeg");
    expect(classifyFileBytes("anim.gif", GIF_BYTES)).toBe("gif");
    expect(classifyFileBytes("notes.txt", TEXT_BYTES)).toBe("plain-text");
    expect(classifyFileBytes("page.html", HTML_BYTES)).toBe("html");
  });

  it("maps ZIP containers to Office types via extension", () => {
    expect(classifyFileBytes("report.docx", ZIP_BYTES)).toBe("ooxml-word");
    expect(classifyFileBytes("sheet.xlsx", ZIP_BYTES)).toBe("ooxml-excel");
    expect(classifyFileBytes("deck.pptx", ZIP_BYTES)).toBe("ooxml-powerpoint");
    expect(classifyFileBytes("archive.zip", ZIP_BYTES)).toBe("ooxml-unknown");
  });

  it("detects extension mismatch by trusting the bytes", () => {
    const intel = analyzeBatchFile("photo.png", JPEG_BYTES);
    expect(intel.kind).toBe("jpeg");
    expect(intel.signatureMatch).toBe(false);
    expect(intel.flags.some((flag) => flag.id === "extension-mismatch")).toBe(true);
    expect(intel.verdict).toBe("warning");
  });
});

describe("Batch Intelligence - flags", () => {
  it("flags empty files as errors", () => {
    const intel = analyzeBatchFile("empty.pdf", new Uint8Array(0));
    expect(intel.verdict).toBe("error");
    expect(intel.flags.some((flag) => flag.id === "empty-file")).toBe(true);
  });

  it("flags encrypted PDFs", () => {
    const encrypted = new TextEncoder().encode(
      "%PDF-1.7\ntrailer << /Encrypt 5 0 R >>\n%%EOF",
    );
    const intel = analyzeBatchFile("locked.pdf", encrypted);
    expect(intel.flags.some((flag) => flag.id === "encrypted-pdf")).toBe(true);
    expect(intel.verdict).toBe("warning");
  });

  it("flags large files", () => {
    const big = new Uint8Array(26 * 1024 * 1024);
    big.set([0x25, 0x50, 0x44, 0x46], 0);
    const intel = analyzeBatchFile("big.pdf", big);
    expect(intel.flags.some((flag) => flag.id === "large-file")).toBe(true);
  });

  it("excludes unrecognised formats honestly", () => {
    const intel = analyzeBatchFile("mystery.bin", new Uint8Array([0x01, 0x02, 0x00, 0xfe]));
    expect(intel.kind).toBe("unknown");
    expect(intel.verdict).toBe("error");
    expect(intel.recommendedToolId).toBeNull();
  });
});

describe("Batch Intelligence - batch plan", () => {
  it("routes office files to the online service and images to the browser", () => {
    const plan = buildBatchPlan([
      analyzeBatchFile("report.docx", ZIP_BYTES),
      analyzeBatchFile("photo.png", PNG_BYTES),
      analyzeBatchFile("notes.txt", TEXT_BYTES),
    ]);
    expect(plan.summary.total).toBe(3);
    expect(plan.summary.ok).toBe(3);
    const office = plan.files.find((file) => file.fileName === "report.docx");
    expect(office?.route).toBe("local-service");
    expect(office?.recommendedToolId).toBe("office-to-pdf");
    const image = plan.files.find((file) => file.fileName === "photo.png");
    expect(image?.route).toBe("browser");
    expect(plan.summary.routes.length).toBeGreaterThanOrEqual(2);
    expect(plan.advice.join(" ")).toContain("APOS online conversion service");
    expect(plan.advice.join(" ")).toContain("Mixed-format batch");
  });

  it("prioritises large files in advice", () => {
    const big = new Uint8Array(26 * 1024 * 1024);
    big.set([0x25, 0x50, 0x44, 0x46], 0);
    const plan = buildBatchPlan([
      analyzeBatchFile("small.pdf", PDF_BYTES),
      analyzeBatchFile("big.pdf", big),
    ]);
    expect(plan.advice.join(" ")).toContain("large file");
  });

  it("keeps the honest single-route message for clean batches", () => {
    const plan = buildBatchPlan([
      analyzeBatchFile("a.pdf", PDF_BYTES),
      analyzeBatchFile("b.pdf", PDF_BYTES),
    ]);
    expect(plan.advice).toEqual([
      "Batch looks clean - every file has a single, well-defined route.",
    ]);
  });
});
