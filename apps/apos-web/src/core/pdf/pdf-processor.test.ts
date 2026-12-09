import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { unzipSync } from "fflate";
import {
  extractPages,
  mergePdfs,
  rotatePdf,
  splitPdf,
} from "@/core/pdf/pdf-processor";
import { inspectPdfBytes } from "@/core/pdf/pdf-inspector";
import { ProcessingError } from "@/core/engine/processing-errors";

async function makePdf(pageCount: number, metadata = false): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let index = 0; index < pageCount; index += 1) {
    const page = doc.addPage([300 + index * 10, 400 + index * 10]);
    page.drawText(`APOS test page ${index + 1}`, { x: 24, y: 24, size: 12 });
  }
  if (metadata) {
    doc.setTitle("APOS Test Document");
    doc.setAuthor("APOS QA");
    doc.setSubject("Fixture");
    doc.setCreator("Vitest");
    doc.setProducer("APOS");
    doc.setCreationDate(new Date("2025-01-02T03:04:05Z"));
    doc.setModificationDate(new Date("2025-02-03T04:05:06Z"));
  }
  return doc.save();
}

async function pageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

describe("APOS PDF engine", () => {
  it("merges real PDFs and preserves page dimensions", async () => {
    const first = await makePdf(3);
    const second = await makePdf(2);
    const result = await mergePdfs([
      { name: "first.pdf", bytes: first },
      { name: "second.pdf", bytes: second },
    ]);
    expect(result.files).toHaveLength(1);
    const merged = await PDFDocument.load(result.files[0].bytes);
    expect(merged.getPageCount()).toBe(5);
    expect(merged.getPage(0).getSize()).toEqual({ width: 300, height: 400 });
    expect(merged.getPage(3).getSize()).toEqual({ width: 300, height: 400 });
    expect(result.files[0].name).toBe("first-merged.pdf");
  });

  it("splits every page and creates a valid ZIP", async () => {
    const input = await makePdf(3);
    const result = await splitPdf(
      { name: "source.pdf", bytes: input },
      { mode: "every-page" },
    );
    expect(result.files).toHaveLength(3);
    for (const file of result.files) {
      expect(await pageCount(file.bytes)).toBe(1);
    }
    expect(result.archive?.mimeType).toBe("application/zip");
    const entries = unzipSync(result.archive!.bytes);
    expect(Object.keys(entries)).toHaveLength(3);
    for (const entry of Object.values(entries)) {
      expect(await pageCount(entry)).toBe(1);
    }
  });

  it("splits custom ranges without losing pages", async () => {
    const result = await splitPdf(
      { name: "source.pdf", bytes: await makePdf(5) },
      { mode: "ranges", ranges: "1-2,3,4-5" },
    );
    expect(result.files).toHaveLength(3);
    const counts = await Promise.all(result.files.map((file) => pageCount(file.bytes)));
    expect(counts).toEqual([2, 1, 2]);
  });

  it("splits at boundaries and in equal groups", async () => {
    const boundaries = await splitPdf(
      { name: "source.pdf", bytes: await makePdf(7) },
      { mode: "boundaries", boundaries: "2,5" },
    );
    expect(
      await Promise.all(boundaries.files.map((file) => pageCount(file.bytes))),
    ).toEqual([2, 3, 2]);

    const groups = await splitPdf(
      { name: "source.pdf", bytes: await makePdf(7) },
      { mode: "every-n", pagesPerFile: 3 },
    );
    expect(
      await Promise.all(groups.files.map((file) => pageCount(file.bytes))),
    ).toEqual([3, 3, 1]);
  });

  it("rotates selected pages and leaves others unchanged", async () => {
    const result = await rotatePdf(
      { name: "source.pdf", bytes: await makePdf(3) },
      { rotations: { 0: 90, 2: 180 } },
    );
    const output = await PDFDocument.load(result.files[0].bytes);
    expect(output.getPage(0).getRotation().angle).toBe(90);
    expect(output.getPage(1).getRotation().angle).toBe(0);
    expect(output.getPage(2).getRotation().angle).toBe(180);
    expect(result.files[0].name).toBe("source-rotated.pdf");
  });

  it("extracts pages in the chosen order into one PDF", async () => {
    const result = await extractPages(
      { name: "source.pdf", bytes: await makePdf(3) },
      { pages: [2, 0] },
    );
    expect(result.files).toHaveLength(1);
    const output = await PDFDocument.load(result.files[0].bytes);
    expect(output.getPageCount()).toBe(2);
    expect(output.getPage(0).getSize()).toEqual({ width: 320, height: 420 });
    expect(output.getPage(1).getSize()).toEqual({ width: 300, height: 400 });
    expect(result.files[0].name).toBe("source-extracted.pdf");
  });

  it("rejects invalid or empty selections", async () => {
    const input = { name: "source.pdf", bytes: await makePdf(2) };
    await expect(
      extractPages(input, { pages: [] }),
    ).rejects.toBeInstanceOf(ProcessingError);
    await expect(
      extractPages(input, { pages: [0, 0] }),
    ).rejects.toBeInstanceOf(ProcessingError);
    await expect(
      extractPages(input, { pages: [2] }),
    ).rejects.toBeInstanceOf(ProcessingError);
    await expect(
      rotatePdf(input, { rotations: { 0: 45 } }),
    ).rejects.toBeInstanceOf(ProcessingError);
  });
});

describe("inspection and metadata", () => {
  it("reads page count, version, dimensions and metadata", async () => {
    const bytes = await makePdf(2, true);
    const inspection = await inspectPdfBytes(bytes, "metadata.pdf");
    expect(inspection.pageCount).toBe(2);
    expect(inspection.pdfVersion).not.toBe("Unknown");
    expect(inspection.dimensions.length).toBe(2);
    expect(inspection.metadata.find((field) => field.key === "title")).toMatchObject({
      state: "value",
      value: "APOS Test Document",
    });
    expect(inspection.metadata.find((field) => field.key === "author")).toMatchObject({
      state: "value",
      value: "APOS QA",
    });
    expect(
      inspection.metadata.find((field) => field.key === "creationDate")?.value,
    ).toContain("2025-01-02");
  });

  it("distinguishes unavailable metadata from empty metadata", async () => {
    const blank = await makePdf(1);
    const inspection = await inspectPdfBytes(blank, "blank.pdf");
    const title = inspection.metadata.find((field) => field.key === "title");
    expect(title?.state).toBe("unavailable");

    const emptyDoc = await PDFDocument.create();
    emptyDoc.addPage();
    emptyDoc.setTitle("");
    const empty = await emptyDoc.save();
    const emptyInspection = await inspectPdfBytes(empty, "empty.pdf");
    expect(
      emptyInspection.metadata.find((field) => field.key === "title")?.state,
    ).toBe("empty");
  });

  it("rejects a malformed PDF instead of returning a fake count", async () => {
    const invalid = new TextEncoder().encode("%PDF-1.7\nnot a PDF");
    await expect(
      inspectPdfBytes(invalid, "broken.pdf"),
    ).rejects.toBeInstanceOf(ProcessingError);
  });

  it("handles a single-page PDF and a 100-page PDF", async () => {
    const single = await inspectPdfBytes(await makePdf(1), "single.pdf");
    expect(single.pageCount).toBe(1);
    const many = await inspectPdfBytes(await makePdf(100), "many.pdf");
    expect(many.pageCount).toBe(100);
    const split = await splitPdf(
      { name: "many.pdf", bytes: await makePdf(100) },
      { mode: "every-n", pagesPerFile: 10 },
    );
    expect(split.files).toHaveLength(10);
    expect(
      await Promise.all(split.files.map((file) => pageCount(file.bytes))),
    ).toEqual(Array(10).fill(10));
  });

  it("reports a password-protected fixture as encrypted when present", async () => {
    const fixture = path.resolve(
      process.cwd(),
      "../../.apos/fixtures/sample-protected.pdf",
    );
    if (!existsSync(fixture)) return;
    const bytes = new Uint8Array(readFileSync(fixture));
    try {
      await inspectPdfBytes(bytes, "protected.pdf");
      throw new Error("Expected an encrypted PDF error");
    } catch (error) {
      expect(error).toBeInstanceOf(ProcessingError);
      expect((error as ProcessingError).code).toBe("encrypted-pdf");
    }
  });
});
