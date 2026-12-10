import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import {
  addPageNumbers,
  addTextOverlays,
  addWatermark,
  cropPdf,
  nupPdf,
  reorderPdfPages,
} from "./pdf-editor-processor";

async function makePdf(pageCount = 20): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const sizes = [
    [400, 600],
    [600, 400],
    [300, 500],
  ];
  for (let index = 0; index < pageCount; index += 1) {
    const [width, height] = sizes[index % sizes.length];
    const page = document.addPage([width, height]);
    page.drawText(`Editor fixture page ${index + 1}`, {
      x: 24,
      y: height - 40,
      size: 12,
      font,
    });
  }
  return document.save();
}

async function open(bytes: Uint8Array) {
  return PDFDocument.load(bytes);
}

describe("PDF editor processor", () => {
  it("adds text overlays and preserves page count", async () => {
    const source = await makePdf(3);
    const result = await addTextOverlays(
      { name: "source.pdf", bytes: source },
      [
        {
          id: "overlay-1",
          pageIndex: 0,
          x: 80,
          y: 80,
          width: 180,
          height: 40,
          text: "APOS overlay",
          font: "helvetica",
          fontSize: 14,
          color: "#111111",
          opacity: 1,
          rotation: 0,
          align: "left",
          bold: false,
          italic: false,
          lineHeight: 1.2,
        },
      ],
    );
    const output = await open(result.files[0].bytes);
    expect(output.getPageCount()).toBe(3);
    expect(result.files[0].name).toBe("source-edited.pdf");
    expect(result.files[0].bytes.byteLength).toBeGreaterThan(source.byteLength);
  });

  it("rejects an empty overlay list", async () => {
    await expect(
      addTextOverlays({ name: "source.pdf", bytes: await makePdf(1) }, []),
    ).rejects.toMatchObject({ code: "no-overlays" });
  });

  it("allows empty text when a cover rect hides the original text", async () => {
    const source = await makePdf(1);
    const result = await addTextOverlays(
      { name: "source.pdf", bytes: source },
      [
        {
          id: "overlay-remove",
          pageIndex: 0,
          x: 20,
          y: 20,
          width: 140,
          height: 18,
          text: "",
          font: "helvetica",
          fontSize: 12,
          color: "#111111",
          opacity: 1,
          rotation: 0,
          align: "left",
          bold: false,
          italic: false,
          lineHeight: 1.2,
          cover: "#ffffff",
        },
      ],
    );
    const output = await open(result.files[0].bytes);
    expect(output.getPageCount()).toBe(1);
  });

  it("still rejects empty text without a cover", async () => {
    await expect(
      addTextOverlays({ name: "source.pdf", bytes: await makePdf(1) }, [
        {
          id: "overlay-empty",
          pageIndex: 0,
          x: 20,
          y: 20,
          width: 140,
          height: 18,
          text: "   ",
          font: "helvetica",
          fontSize: 12,
          color: "#111111",
          opacity: 1,
          rotation: 0,
          align: "left",
          bold: false,
          italic: false,
          lineHeight: 1.2,
        },
      ]),
    ).rejects.toMatchObject({ code: "invalid-options" });
  });

  it("reports unsupported characters instead of corrupting text", async () => {
    await expect(
      addTextOverlays(
        { name: "source.pdf", bytes: await makePdf(1) },
        [
          {
            id: "overlay-emoji",
            pageIndex: 0,
            x: 20,
            y: 20,
            width: 120,
            height: 30,
            text: "Emoji 😀",
            font: "helvetica",
            fontSize: 14,
            color: "#111111",
            opacity: 1,
            rotation: 0,
            align: "left",
            bold: false,
            italic: false,
            lineHeight: 1.2,
          },
        ],
      ),
    ).rejects.toMatchObject({ code: "unsupported-character" });
  });

  it("adds text and image watermarks", async () => {
    const source = await makePdf(3);
    const textResult = await addWatermark(
      { name: "source.pdf", bytes: source },
      {
        kind: "text",
        pages: [0, 1, 2],
        text: "DRAFT",
        font: "helvetica",
        fontSize: 48,
        color: "#B42318",
        opacity: 0.2,
        rotation: 45,
        position: "center",
        margin: 36,
        tiled: false,
        tileSpacing: 120,
        align: "center",
      },
    );
    expect((await open(textResult.files[0].bytes)).getPageCount()).toBe(3);

    const image = readFileSync(
      path.resolve(process.cwd(), "../../.apos/fixtures/sample.png"),
    );
    const imageResult = await addWatermark(
      { name: "source.pdf", bytes: source },
      {
        kind: "image",
        pages: [0],
        imageBytes: new Uint8Array(image),
        mimeType: "image/png",
        imageWidth: 180,
        imageHeight: 135,
        maintainAspect: true,
        opacity: 0.25,
        rotation: 15,
        position: "bottom-right",
        margin: 24,
      },
    );
    expect((await open(imageResult.files[0].bytes)).getPageCount()).toBe(3);
  });

  it("adds page numbers to selected pages", async () => {
    const result = await addPageNumbers(
      { name: "source.pdf", bytes: await makePdf(3) },
      {
        pages: [0, 2],
        startNumber: 10,
        offset: 0,
        prefix: "Page ",
        suffix: "",
        format: "current-total",
        customFormat: "",
        font: "helvetica",
        fontSize: 11,
        color: "#333333",
        opacity: 1,
        align: "center",
        position: "bottom-center",
        margin: 24,
        totalPages: 3,
      },
    );
    expect((await open(result.files[0].bytes)).getPageCount()).toBe(3);
    expect(result.files[0].name).toBe("source-numbered.pdf");
  });

  it("reorders, duplicates and preserves page dimensions", async () => {
    const result = await reorderPdfPages(
      { name: "source.pdf", bytes: await makePdf(3) },
      {
        order: [
          { sourceIndex: 2, rotation: 0 },
          { sourceIndex: 0, rotation: 90 },
          { sourceIndex: 0, rotation: 0 },
        ],
      },
    );
    const output = await open(result.files[0].bytes);
    expect(output.getPageCount()).toBe(3);
    expect(output.getPage(0).getSize()).toEqual({ width: 300, height: 500 });
    expect(output.getPage(1).getSize()).toEqual({ width: 400, height: 600 });
    expect(output.getPage(1).getRotation().angle).toBe(90);
    expect(output.getPage(2).getSize()).toEqual({ width: 400, height: 600 });
  });

  it("imposes 2, 4, 6, 9 and 16 pages per sheet", async () => {
    const source = await makePdf(20);
    const grids: Array<[2 | 4 | 6 | 8 | 9 | 16, number, number]> = [
      [2, 2, 1],
      [4, 2, 2],
      [6, 3, 2],
      [8, 4, 2],
      [9, 3, 3],
      [16, 4, 4],
    ];
    for (const [pagesPerSheet, columns, rows] of grids) {
      const result = await nupPdf(
        { name: "source.pdf", bytes: source },
        {
          pagesPerSheet,
          paper: "A4",
          orientation: "landscape",
          customWidth: 595.28,
          customHeight: 841.89,
          columns,
          rows,
          order: "row",
          margin: 18,
          gutter: 8,
          scaling: "contain",
          background: "#ffffff",
        },
      );
      const output = await open(result.files[0].bytes);
      expect(output.getPageCount()).toBe(Math.ceil(20 / pagesPerSheet));
      expect(output.getPage(0).getSize().width).toBeCloseTo(841.89, 1);
      expect(output.getPage(0).getSize().height).toBeCloseTo(595.28, 1);
    }
  });

  it("adds a repeated text watermark pattern", async () => {
    const result = await addWatermark(
      { name: "source.pdf", bytes: await makePdf(2) },
      {
        kind: "text",
        pages: [0, 1],
        text: "COPY",
        font: "helvetica",
        fontSize: 18,
        color: "#888888",
        opacity: 0.15,
        rotation: 45,
        position: "center",
        margin: 24,
        tiled: true,
        tileSpacing: 120,
        align: "center",
      },
    );
    expect((await open(result.files[0].bytes)).getPageCount()).toBe(2);
  });

  it("accepts custom page-number formats and per-edge crop margins", async () => {
    const numbered = await addPageNumbers(
      { name: "source.pdf", bytes: await makePdf(3) },
      {
        pages: [1, 2],
        startNumber: 1,
        offset: 5,
        prefix: "P",
        suffix: "",
        format: "custom",
        customFormat: "{n}/{total}",
        font: "times",
        fontSize: 10,
        color: "#111111",
        opacity: 0.8,
        align: "right",
        position: "top-right",
        margin: 12,
        totalPages: 3,
      },
    );
    expect((await open(numbered.files[0].bytes)).getPageCount()).toBe(3);

    const cropped = await cropPdf(
      { name: "source.pdf", bytes: await makePdf(1) },
      { pages: [0], top: 10, bottom: 20, left: 30, right: 40 },
    );
    const output = await open(cropped.files[0].bytes).then((document) =>
      document.getPage(0),
    );
    // Fixture page 1 is 400x600.
    expect(output.getCropBox()).toMatchObject({
      x: 30,
      y: 20,
      width: 330,
      height: 570,
    });
  });

  it("adds styled overlays with alternate fonts and rotation", async () => {
    const result = await addTextOverlays(
      { name: "source.pdf", bytes: await makePdf(1) },
      [
        {
          id: "overlay-2",
          pageIndex: 0,
          x: 40,
          y: 80,
          width: 220,
          height: 60,
          text: "Styled overlay",
          font: "times",
          fontSize: 18,
          color: "#B42318",
          opacity: 0.7,
          rotation: 90,
          align: "center",
          bold: true,
          italic: true,
          lineHeight: 1.4,
        },
      ],
    );
    const output = await open(result.files[0].bytes);
    expect(output.getPageCount()).toBe(1);
    expect(result.files[0].bytes.byteLength).toBeGreaterThan(1000);
  });

  it("supports custom paper and column-major N-up order", async () => {
    const result = await nupPdf(
      { name: "source.pdf", bytes: await makePdf(4) },
      {
        pagesPerSheet: 4,
        paper: "CUSTOM",
        orientation: "portrait",
        customWidth: 500,
        customHeight: 700,
        columns: 2,
        rows: 2,
        order: "column",
        margin: 10,
        gutter: 4,
        scaling: "contain",
        background: "#f8f8f8",
      },
    );
    const output = await open(result.files[0].bytes);
    expect(output.getPageCount()).toBe(1);
    expect(output.getPage(0).getSize()).toEqual({ width: 500, height: 700 });
  });

  it("imposes a rotated source page without rasterizing", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const page = document.addPage([400, 600]);
    page.setRotation(degrees(90));
    page.drawText("Rotated N-up source", { x: 24, y: 500, size: 12, font });
    const result = await nupPdf(
      { name: "source.pdf", bytes: await document.save() },
      {
        pagesPerSheet: 2,
        paper: "A4",
        orientation: "portrait",
        customWidth: 595.28,
        customHeight: 841.89,
        columns: 1,
        rows: 2,
        order: "row",
        margin: 18,
        gutter: 8,
        scaling: "contain",
        background: "#ffffff",
      },
    );
    expect((await open(result.files[0].bytes)).getPageCount()).toBe(1);
  });

  it("crops rotated pages through CropBox while preserving MediaBox", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([400, 600]);
    page.setRotation(degrees(90));
    const source = await document.save();
    const result = await cropPdf(
      { name: "source.pdf", bytes: source },
      { pages: [0], top: 24, bottom: 24, left: 24, right: 24 },
    );
    const output = await open(result.files[0].bytes);
    const cropped = output.getPage(0);
    expect(cropped.getRotation().angle).toBe(90);
    expect(cropped.getMediaBox()).toMatchObject({ width: 400, height: 600 });
    expect(cropped.getCropBox()).toMatchObject({
      x: 24,
      y: 24,
      width: 352,
      height: 552,
    });
  });
});
