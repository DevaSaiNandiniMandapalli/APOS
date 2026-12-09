import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  addBlankPages,
  buildDuplicateOrder,
  deletePages,
  duplicatePages,
  validateBlankPageCount,
  validateDuplicateCount,
  validatePageSelection,
} from "./page-ops";
import { ProcessingError } from "../engine/processing-errors";

async function makePdf(pageCount = 4): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle("APOS page-ops fixture");
  document.setAuthor("APOS test");
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pageCount; index += 1) {
    const page = document.addPage([200 + index * 10, 300 + index * 10]);
    page.drawText(`Source page ${index + 1}`, {
      x: 20,
      y: 250,
      size: 12,
      font,
    });
  }
  return document.save();
}

async function widths(bytes: Uint8Array): Promise<number[]> {
  const document = await PDFDocument.load(bytes);
  return document.getPages().map((page) => Math.round(page.getWidth()));
}

async function pageCount(bytes: Uint8Array): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

function expectProcessingError(
  action: () => unknown | Promise<unknown>,
  code: string,
) {
  return expect(action()).rejects.toMatchObject({ name: "ProcessingError", code });
}

describe("deletePages", () => {
  it("removes selected pages and preserves the order of the rest", async () => {
    const input = { name: "sample.pdf", bytes: await makePdf(4) };
    const result = await deletePages(input, { pages: [1, 3] });
    expect(await pageCount(result.files[0].bytes)).toBe(2);
    expect(await widths(result.files[0].bytes)).toEqual([200, 220]);
    const output = await PDFDocument.load(result.files[0].bytes);
    expect(output.getTitle()).toBe("APOS page-ops fixture");
    expect(output.getAuthor()).toBe("APOS test");
    expect(result.files[0].name).toBe("sample-pages-deleted.pdf");
  });

  it("rejects deleting every page", async () => {
    const input = { name: "sample.pdf", bytes: await makePdf(3) };
    await expectProcessingError(
      () => deletePages(input, { pages: [0, 1, 2] }),
      "no-pages",
    );
  });

  it("rejects empty and invalid selections", async () => {
    const input = { name: "sample.pdf", bytes: await makePdf(3) };
    await expectProcessingError(
      () => deletePages(input, { pages: [] }),
      "no-pages",
    );
    await expectProcessingError(
      () => deletePages(input, { pages: [3] }),
      "invalid-page-range",
    );
    await expectProcessingError(
      () => deletePages(input, { pages: [1, 1] }),
      "invalid-page-range",
    );
  });
});

describe("duplicatePages", () => {
  it("builds the after-each order deterministically", () => {
    expect(
      buildDuplicateOrder(3, {
        pages: [1],
        copies: 2,
        placement: { mode: "after-each" },
      }),
    ).toEqual([0, 1, 1, 1, 2]);
  });

  it("builds the at-end order and preserves selected order", () => {
    expect(
      buildDuplicateOrder(3, {
        pages: [2, 0],
        copies: 1,
        placement: { mode: "at-end" },
      }),
    ).toEqual([0, 1, 2, 0, 2]);
  });

  it("builds before/after insertion orders", () => {
    expect(
      buildDuplicateOrder(3, {
        pages: [0],
        copies: 1,
        placement: { mode: "before", pageIndex: 2 },
      }),
    ).toEqual([0, 1, 0, 2]);
    expect(
      buildDuplicateOrder(3, {
        pages: [2],
        copies: 1,
        placement: { mode: "after", pageIndex: 1 },
      }),
    ).toEqual([0, 1, 2, 2]);
  });

  it("duplicates pages and produces a valid PDF", async () => {
    const input = { name: "sample.pdf", bytes: await makePdf(3) };
    const result = await duplicatePages(input, {
      pages: [0],
      copies: 1,
      placement: { mode: "at-end" },
    });
    expect(await pageCount(result.files[0].bytes)).toBe(4);
    expect(await widths(result.files[0].bytes)).toEqual([200, 210, 220, 200]);
    expect(result.files[0].name).toBe("sample-pages-duplicated.pdf");
  });

  it("rejects invalid copies, placement and output limits", async () => {
    expect(() => validateDuplicateCount(0)).toThrow(ProcessingError);
    expect(() => validateDuplicateCount(21)).toThrow(ProcessingError);
    expect(() =>
      buildDuplicateOrder(3, {
        pages: [0],
        copies: 1,
        placement: { mode: "before", pageIndex: 3 },
      }),
    ).toThrow(ProcessingError);

    const large = { name: "large.pdf", bytes: await makePdf(300) };
    await expectProcessingError(
      () =>
        duplicatePages(large, {
          pages: Array.from({ length: 300 }, (_, index) => index),
          copies: 2,
          placement: { mode: "at-end" },
        }),
      "page-limit",
    );
  });
});

describe("addBlankPages", () => {
  it("adds genuinely empty pages at the beginning", async () => {
    const input = { name: "sample.pdf", bytes: await makePdf(3) };
    const result = await addBlankPages(input, {
      count: 2,
      position: { mode: "start" },
      size: "A4",
      orientation: "portrait",
    });
    expect(await pageCount(result.files[0].bytes)).toBe(5);
    const document = await PDFDocument.load(result.files[0].bytes);
    const pages = document.getPages();
    expect(pages[0].getWidth()).toBeCloseTo(595.28, 1);
    expect(pages[0].getHeight()).toBeCloseTo(841.89, 1);
    expect(pages[0].node.Contents()).toBeUndefined();
    expect(pages[1].node.Contents()).toBeUndefined();
    expect(pages[2].getWidth()).toBe(200);
  });

  it("adds landscape pages in the middle and at the end", async () => {
    const input = { name: "sample.pdf", bytes: await makePdf(3) };
    const middle = await addBlankPages(input, {
      count: 1,
      position: { mode: "before", pageIndex: 1 },
      size: "LETTER",
      orientation: "landscape",
    });
    const middleDoc = await PDFDocument.load(middle.files[0].bytes);
    expect(middleDoc.getPageCount()).toBe(4);
    expect(middleDoc.getPage(1).getWidth()).toBeCloseTo(792, 0);
    expect(middleDoc.getPage(1).getHeight()).toBeCloseTo(612, 0);

    const end = await addBlankPages(input, {
      count: 1,
      position: { mode: "end" },
      size: "LEGAL",
      orientation: "portrait",
    });
    const endDoc = await PDFDocument.load(end.files[0].bytes);
    expect(endDoc.getPageCount()).toBe(4);
    expect(endDoc.getPage(3).getWidth()).toBeCloseTo(612, 0);
    expect(endDoc.getPage(3).getHeight()).toBeCloseTo(1008, 0);
  });

  it("rejects invalid counts, positions and output limits", async () => {
    expect(() => validateBlankPageCount(0)).toThrow(ProcessingError);
    expect(() => validateBlankPageCount(51)).toThrow(ProcessingError);
    const input = { name: "sample.pdf", bytes: await makePdf(3) };
    await expectProcessingError(
      () =>
        addBlankPages(input, {
          count: 1,
          position: { mode: "before", pageIndex: 3 },
          size: "A4",
          orientation: "portrait",
        }),
      "invalid-page-range",
    );
    const large = { name: "large.pdf", bytes: await makePdf(500) };
    await expectProcessingError(
      () =>
        addBlankPages(large, {
          count: 1,
          position: { mode: "end" },
          size: "A4",
          orientation: "portrait",
        }),
      "page-limit",
    );
  });
});

describe("selection validation", () => {
  it("sorts and validates unique page selections", () => {
    expect(validatePageSelection([2, 0], 3)).toEqual([0, 2]);
    expect(() => validatePageSelection([], 3)).toThrow(ProcessingError);
    expect(() => validatePageSelection([3], 3)).toThrow(ProcessingError);
    expect(() => validatePageSelection([0, 0], 3)).toThrow(ProcessingError);
  });
});
