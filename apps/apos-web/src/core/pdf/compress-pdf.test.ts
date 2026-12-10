import { describe, expect, it } from "vitest";
import { PDFDict, PDFDocument, PDFName, StandardFonts } from "pdf-lib";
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
    // The mode reports the pass that actually produced the output: "Less"
    // escalates automatically when it cannot reach the reduction floor.
    expect(["low", "balanced", "high", "ultra"]).toContain(summary.mode);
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

  it("removes duplicate image streams without touching pixels", async () => {
    const jpeg = await makeJpeg();
    const document = await PDFDocument.load(await makePdf(1));
    const embedded = await document.embedJpg(jpeg);
    const page = document.getPage(0);
    page.drawImage(embedded, { x: 10, y: 10, width: 50, height: 50 });

    // Two extra image objects with identical bytes, wired into the page's
    // XObject resources under different names - the classic repeated-logo
    // pattern that stores one copy of the bytes per reference.
    const resources = page.node.Resources();
    const xdict = resources?.lookup(PDFName.of("XObject"), PDFDict);
    if (!xdict) throw new Error("fixture page has no XObject resources");
    for (const name of ["Dup1", "Dup2"]) {
      const ref = document.context.register(
        document.context.stream(jpeg, {
          Subtype: "Image",
          Type: "XObject",
          Width: 1,
          Height: 1,
          BitsPerComponent: 8,
          ColorSpace: "DeviceRGB",
          Filter: "DCTDecode",
        }),
      );
      xdict.set(PDFName.of(name), ref);
    }

    const bytes = await document.save();
    const original = bytes.byteLength;
    const result = await compressPdf(
      { name: "duplicates.pdf", bytes },
      { mode: "low" },
    );
    const summary = result.summary as Record<string, number>;
    expect(summary.imagesDeduplicated).toBe(2);
    expect(result.files[0].bytes.byteLength).toBeLessThan(original);

    const output = await PDFDocument.load(result.files[0].bytes);
    expect(output.getPageCount()).toBe(1);
  });

  it("deflates stored streams and keeps the document valid", async () => {
    const document = await PDFDocument.load(await makePdf(1));
    // A repetitive unfiltered stream, wired into the page resources so the
    // garbage collector correctly keeps it.
    const repetitive = ("APOS stream recompression fixture. ".repeat(300)).trim();
    const ref = document.context.register(
      document.context.stream(repetitive, {
        Type: "XObject",
        Subtype: "Form",
        BBox: [0, 0, 10, 10],
      }),
    );
    const page = document.getPage(0);
    const resources = page.node.Resources();
    if (!resources) throw new Error("fixture page has no resources");
    let xobjects = resources.lookupMaybe(PDFName.of("XObject"), PDFDict);
    if (!xobjects) {
      resources.set(
        PDFName.of("XObject"),
        document.context.register(document.context.obj({})),
      );
      xobjects = resources.lookup(PDFName.of("XObject"), PDFDict);
    }
    xobjects?.set(PDFName.of("UnusedForm"), ref);

    const bytes = await document.save();
    const result = await compressPdf(
      { name: "stored.pdf", bytes },
      { mode: "low" },
    );
    expect(result.files[0].bytes.byteLength).toBeLessThan(bytes.byteLength);

    const output = await PDFDocument.load(result.files[0].bytes);
    expect(output.getPageCount()).toBe(1);
    // The recompressed stream must still be present and resolvable.
    const surviving = output.context
      .enumerateIndirectObjects()
      .some(([candidate]) => candidate === ref);
    expect(surviving).toBe(true);
  });

  it("removes orphaned objects unreachable from the catalog", async () => {
    const document = await PDFDocument.load(await makePdf(1));
    const orphan = document.context.register(
      document.context.obj({ Type: "Junk", Note: "not referenced anywhere" }),
    );
    const bytes = await document.save();

    const result = await compressPdf(
      { name: "orphan.pdf", bytes },
      { mode: "low" },
    );
    const output = await PDFDocument.load(result.files[0].bytes);
    const surviving = output.context
      .enumerateIndirectObjects()
      .some(([candidate]) => candidate === orphan);
    expect(surviving).toBe(false);
  });
});

async function makeJpeg(): Promise<Uint8Array> {
  // Minimal valid JPEG (1x1 white) as a deterministic fixture.
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
    0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
    0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29,
    0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32,
    0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x1f, 0x00, 0x00,
    0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
    0x09, 0x0a, 0x0b, 0xff, 0xc4, 0x00, 0xb5, 0x10, 0x00, 0x02, 0x01, 0x03,
    0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7d,
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06,
    0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
    0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72,
    0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
    0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45,
    0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
    0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75,
    0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
    0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3,
    0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
    0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9,
    0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
    0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4,
    0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01,
    0x00, 0x00, 0x3f, 0x00, 0x7f, 0xc0, 0xff, 0xd9,
  ]);
}
