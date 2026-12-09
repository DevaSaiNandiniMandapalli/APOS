import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { compressPdf } from "./compress-pdf";

async function makePdf(pageCount = 3): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle("APOS compression fixture");
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pageCount; index += 1) {
    const page = document.addPage([400 + index * 10, 600]);
    page.drawText(`Compression fixture page ${index + 1}`, {
      x: 24,
      y: 540,
      size: 14,
      font,
    });
  }
  return document.save();
}

describe("compressPdf", () => {
  it("rewrites structure and reports measured results", async () => {
    const bytes = await makePdf();
    const original = bytes.byteLength;
    const result = await compressPdf(
      { name: "fixture.pdf", bytes },
      { mode: "low" },
    );
    const summary = result.summary as Record<string, number | boolean | string>;
    expect(result.files[0].name).toBe("fixture-compressed.pdf");
    expect(summary.mode).toBe("low");
    expect(summary.pageCount).toBe(3);
    expect(summary.originalBytes).toBe(original);
    expect(summary.outputBytes).toBe(result.files[0].bytes.byteLength);
    expect(summary.bytesSaved).toBe(
      (summary.originalBytes as number) - (summary.outputBytes as number),
    );
    expect(summary.outputLarger).toBe(
      (summary.outputBytes as number) > (summary.originalBytes as number),
    );
    expect(summary.noReduction).toBe(
      (summary.outputBytes as number) >= (summary.originalBytes as number),
    );
    expect(summary.imagesOptimized).toBe(0);
    expect(summary.imagesSkipped).toBe(0);

    const output = await PDFDocument.load(result.files[0].bytes);
    expect(output.getPageCount()).toBe(3);
    expect(output.getTitle()).toBe("APOS compression fixture");
    expect(output.getPage(0).getSize()).toEqual({ width: 400, height: 600 });
    expect(output.getPage(2).getSize()).toEqual({ width: 420, height: 600 });
  });

  it("keeps source bytes untouched", async () => {
    const bytes = await makePdf(2);
    const copy = bytes.slice();
    await compressPdf({ name: "fixture.pdf", bytes }, { mode: "balanced" });
    expect(bytes).toEqual(copy);
  });

  it("rejects an invalid mode", async () => {
    const bytes = await makePdf(1);
    await expect(
      compressPdf(
        { name: "fixture.pdf", bytes },
        { mode: "extreme" as never },
      ),
    ).rejects.toMatchObject({ name: "ProcessingError", code: "invalid-options" });
  });

  it("rejects malformed PDF bytes", async () => {
    await expect(
      compressPdf(
        { name: "malformed.pdf", bytes: new Uint8Array([1, 2, 3, 4]) },
        { mode: "low" },
      ),
    ).rejects.toMatchObject({ name: "ProcessingError", code: "invalid-pdf" });
  });
});
