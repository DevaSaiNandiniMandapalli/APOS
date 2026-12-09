import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import {
  cropBoxFromDisplayInsets,
  displayPointToPdf,
  displayRectToPdf,
  geometryForPage,
  normalizeRotation,
  pdfTextRotation,
  rotateDisplayPoint,
} from "./pdf-geometry";

async function pageWith(rotation: number) {
  const document = await PDFDocument.create();
  const page = document.addPage([600, 400]);
  page.setRotation(degrees(rotation));
  return page;
}

describe("PDF editor geometry", () => {
  it("normalizes rotations and display dimensions", async () => {
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(-90)).toBe(270);
    const page = await pageWith(90);
    const geometry = geometryForPage(page);
    expect(geometry.displayWidth).toBe(400);
    expect(geometry.displayHeight).toBe(600);
  });

  it("maps display points to PDF user space for unrotated pages", async () => {
    const geometry = geometryForPage(await pageWith(0));
    expect(displayPointToPdf({ x: 0, y: 0 }, geometry)).toEqual({ x: 0, y: 400 });
    expect(displayPointToPdf({ x: 10, y: 20 }, geometry)).toEqual({
      x: 10,
      y: 380,
    });
  });

  it("maps display rectangles for a 90-degree page", async () => {
    const geometry = geometryForPage(await pageWith(90));
    const rect = displayRectToPdf(
      { x: 10, y: 20, width: 100, height: 50 },
      geometry,
    );
    expect(rect).toEqual({ x: 20, y: 10, width: 50, height: 100 });
  });

  it("rotates display points clockwise around a centre", () => {
    const rotated = rotateDisplayPoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90);
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(10);
  });

  it("computes counter-clockwise PDF text rotation from page rotation", () => {
    expect(pdfTextRotation(0, 0)).toBe(0);
    expect(pdfTextRotation(0, 90)).toBe(90);
    expect(pdfTextRotation(45, 0)).toBe(315);
  });

  it("maps display crop insets into CropBox coordinates for every rotation", async () => {
    expect(
      cropBoxFromDisplayInsets(geometryForPage(await pageWith(0)), {
        top: 10,
        bottom: 20,
        left: 30,
        right: 40,
      }),
    ).toEqual({ x: 30, y: 20, width: 530, height: 370 });

    expect(
      cropBoxFromDisplayInsets(geometryForPage(await pageWith(90)), {
        top: 10,
        bottom: 20,
        left: 30,
        right: 40,
      }),
    ).toEqual({ x: 10, y: 30, width: 570, height: 330 });

    expect(
      cropBoxFromDisplayInsets(geometryForPage(await pageWith(180)), {
        top: 10,
        bottom: 20,
        left: 30,
        right: 40,
      }),
    ).toEqual({ x: 40, y: 10, width: 530, height: 370 });

    expect(
      cropBoxFromDisplayInsets(geometryForPage(await pageWith(270)), {
        top: 10,
        bottom: 20,
        left: 30,
        right: 40,
      }),
    ).toEqual({ x: 20, y: 40, width: 570, height: 330 });
  });

  it("respects a non-zero CropBox origin", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([600, 400]);
    page.setCropBox(50, 25, 500, 350);
    const geometry = geometryForPage(page);
    expect(displayPointToPdf({ x: 0, y: 0 }, geometry)).toEqual({ x: 50, y: 375 });
    const cropped = cropBoxFromDisplayInsets(geometry, {
      top: 5,
      bottom: 10,
      left: 15,
      right: 20,
    });
    expect(cropped).toEqual({ x: 65, y: 35, width: 465, height: 335 });
  });
});
