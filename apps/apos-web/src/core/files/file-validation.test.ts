import { describe, expect, it } from "vitest";
import {
  hasPdfSignature,
  pdfVersionFromBytes,
} from "@/core/files/file-types";
import {
  sanitizeBaseName,
  safeOutputName,
  uniqueName,
} from "@/core/files/file-naming";
import {
  everyNPages,
  parseBoundaries,
  parseRangeList,
} from "@/core/pdf/page-ranges";
import { ProcessingError } from "@/core/engine/processing-errors";
import {
  validatePdfFile,
  validateTotalSize,
} from "@/core/files/file-validator";
import { PROCESSING_LIMITS } from "@/core/engine/processing-limits";

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
    throw new Error("Expected a ProcessingError");
  } catch (error) {
    expect(error).toBeInstanceOf(ProcessingError);
    expect((error as ProcessingError).code).toBe(code);
  }
}

describe("file validation and naming", () => {
  it("accepts a PDF signature and reports the version", () => {
    const bytes = new TextEncoder().encode("%PDF-1.7\n");
    expect(hasPdfSignature(bytes)).toBe(true);
    expect(pdfVersionFromBytes(bytes)).toBe("1.7");
  });

  it("accepts leading whitespace before the PDF header", () => {
    expect(hasPdfSignature(new TextEncoder().encode("\n  %PDF-1.4\n"))).toBe(true);
  });

  it("rejects a non-PDF signature", () => {
    expect(hasPdfSignature(new TextEncoder().encode("PK\u0003\u0004"))).toBe(false);
  });

  it("sanitizes path separators, reserved names and long names", () => {
    expect(sanitizeBaseName("../../CON.pdf")).toBe("document");
    expect(sanitizeBaseName("report:final?.pdf")).toBe("report-final-");
    expect(sanitizeBaseName("   ")).toBe("document");
    expect(sanitizeBaseName("a".repeat(300)).length).toBeLessThanOrEqual(120);
  });

  it("creates a safe output name", () => {
    expect(safeOutputName("C:\\docs\\Q1 report.pdf", "-merged")).toBe(
      "Q1 report-merged.pdf",
    );
  });

  it("makes duplicate names unique", () => {
    const used = new Set<string>();
    expect(uniqueName("part.pdf", used)).toBe("part.pdf");
    expect(uniqueName("part.pdf", used)).toBe("part (2).pdf");
    expect(uniqueName("part.pdf", used)).toBe("part (3).pdf");
  });
});

describe("PDF file validation", () => {
  it("rejects a wrong extension", async () => {
    const file = new File(["%PDF-1.7\n"], "notes.txt", {
      type: "application/pdf",
    });
    await expect(validatePdfFile(file)).rejects.toMatchObject({
      code: "invalid-extension",
    });
  });

  it("rejects an empty file", async () => {
    const file = new File([], "empty.pdf", { type: "application/pdf" });
    await expect(validatePdfFile(file)).rejects.toMatchObject({
      code: "empty-file",
    });
  });

  it("rejects a file with a valid name but no PDF signature", async () => {
    const file = new File(["not a pdf"], "fake.pdf", {
      type: "application/pdf",
    });
    await expect(validatePdfFile(file)).rejects.toMatchObject({
      code: "invalid-signature",
    });
  });

  it("enforces a configurable per-file limit", async () => {
    const file = new File([new Uint8Array(11)], "large.pdf", {
      type: "application/pdf",
    });
    await expect(validatePdfFile(file, 10)).rejects.toMatchObject({
      code: "file-too-large",
    });
  });

  it("enforces the total selection limit", () => {
    expectCode(
      () =>
        validateTotalSize([
          { size: PROCESSING_LIMITS.maxTotalBytes },
          { size: 1 },
        ]),
      "total-too-large",
    );
  });
});

describe("page range rules", () => {
  it("parses comma-separated ranges", () => {
    expect(parseRangeList("1-3, 5, 8-9", 10)).toEqual([
      [1, 2, 3],
      [5],
      [8, 9],
    ]);
  });

  it("rejects an empty range", () => {
    expectCode(() => parseRangeList("", 10), "invalid-page-range");
  });

  it("rejects out-of-range pages", () => {
    expectCode(() => parseRangeList("1-11", 10), "invalid-page-range");
    expectCode(() => parseRangeList("0", 10), "invalid-page-range");
  });

  it("rejects backwards ranges", () => {
    expectCode(() => parseRangeList("5-2", 10), "invalid-page-range");
  });

  it("parses boundaries into contiguous ranges", () => {
    expect(parseBoundaries("2, 5", 10)).toEqual([
      [1, 2],
      [3, 4, 5],
      [6, 7, 8, 9, 10],
    ]);
  });

  it("rejects a boundary at the final page", () => {
    expectCode(() => parseBoundaries("10", 10), "invalid-page-range");
  });

  it("creates equal page groups", () => {
    expect(everyNPages(10, 4)).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10],
    ]);
  });
});
