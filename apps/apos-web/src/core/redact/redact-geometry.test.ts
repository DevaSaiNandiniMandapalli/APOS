import { describe, expect, it } from "vitest";
import {
  normalizedRect,
  redactionPagesLabel,
  regionFromPoints,
  renderScaleForPage,
  selectionRectsToRegions,
  validateRedactRegions,
  type RedactRegion,
} from "./redact-geometry";
import { PROCESSING_LIMITS } from "../engine/processing-limits";

function region(overrides: Partial<RedactRegion> = {}): RedactRegion {
  return {
    id: "region-1",
    pageNumber: 1,
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.1,
    ...overrides,
  };
}

describe("normalizedRect", () => {
  it("normalizes reversed drag coordinates", () => {
    expect(normalizedRect(0.8, 0.7, -0.2, -0.1)).toEqual({
      x: 0.8,
      y: 0.7,
      width: 0,
      height: 0,
    });
  });

  it("builds a positive rectangle from two drag points", () => {
    const rect = regionFromPoints({ x: 0.2, y: 0.8 }, { x: 0.6, y: 0.3 });
    expect(rect.x).toBeCloseTo(0.2, 10);
    expect(rect.y).toBeCloseTo(0.3, 10);
    expect(rect.width).toBeCloseTo(0.4, 10);
    expect(rect.height).toBeCloseTo(0.5, 10);
  });

  it("clamps a rectangle to the page", () => {
    const rect = normalizedRect(0.9, 0.9, 0.5, 0.5);
    expect(rect.x).toBeCloseTo(0.9, 10);
    expect(rect.y).toBeCloseTo(0.9, 10);
    expect(rect.width).toBeCloseTo(0.1, 10);
    expect(rect.height).toBeCloseTo(0.1, 10);
  });
});

describe("selectionRectsToRegions", () => {
  it("converts visible selection rectangles into normalized regions", () => {
    const regions = selectionRectsToRegions(
      [
        { left: 110, top: 220, width: 100, height: 20 },
        { left: 150, top: 250, width: 40, height: 10 },
      ],
      { left: 100, top: 200, width: 200, height: 100 },
    );
    expect(regions).toEqual([
      { x: 0.05, y: 0.2, width: 0.5, height: 0.2 },
      { x: 0.25, y: 0.5, width: 0.2, height: 0.1 },
    ]);
  });

  it("clips selection rectangles to the page", () => {
    const regions = selectionRectsToRegions(
      [{ left: 80, top: 180, width: 80, height: 40 }],
      { left: 100, top: 200, width: 200, height: 100 },
    );
    expect(regions).toHaveLength(1);
    expect(regions[0].x).toBeCloseTo(0, 10);
    expect(regions[0].y).toBeCloseTo(0, 10);
    expect(regions[0].width).toBeCloseTo(0.3, 10);
    expect(regions[0].height).toBeCloseTo(0.2, 10);
  });

  it("drops sub-pixel selections", () => {
    expect(
      selectionRectsToRegions(
        [{ left: 110, top: 220, width: 0.4, height: 0.4 }],
        { left: 100, top: 200, width: 200, height: 100 },
      ),
    ).toEqual([]);
  });
});

describe("validateRedactRegions", () => {
  it("accepts a valid region set", () => {
    expect(validateRedactRegions([region(), region({ id: "2", pageNumber: 2 })], 2)).toEqual([]);
  });

  it("requires at least one region", () => {
    expect(validateRedactRegions([], 2)).toEqual([
      "Redaction requires at least one marked region.",
    ]);
  });

  it("rejects out-of-range pages and invalid normalized bounds", () => {
    const errors = validateRedactRegions(
      [
        region({ pageNumber: 0 }),
        region({ id: "2", pageNumber: 3 }),
        region({ id: "3", x: 0.9, width: 0.2 }),
        region({ id: "4", width: 0 }),
      ],
      2,
    );
    expect(errors).toHaveLength(4);
  });

  it("rejects too many regions", () => {
    const regions = Array.from(
      { length: PROCESSING_LIMITS.maxRedactRegions + 1 },
      (_, index) => region({ id: `r-${index}` }),
    );
    expect(validateRedactRegions(regions, 1)[0]).toContain("At most");
  });
});

describe("renderScaleForPage", () => {
  it("uses the configured DPI for normal pages", () => {
    expect(renderScaleForPage(595, 842)).toBeCloseTo(
      PROCESSING_LIMITS.redactRenderDpi / 72,
      5,
    );
  });

  it("caps the pixel budget for very large pages", () => {
    const scale = renderScaleForPage(20_000, 20_000);
    expect(scale).toBeLessThan(PROCESSING_LIMITS.redactRenderDpi / 72);
    expect(20_000 * 20_000 * scale * scale).toBeLessThanOrEqual(
      PROCESSING_LIMITS.maxRedactPagePixels + 1,
    );
  });

  it("rejects invalid page dimensions", () => {
    expect(() => renderScaleForPage(0, 842)).toThrow();
  });
});

describe("redactionPagesLabel", () => {
  it("summarizes the affected pages", () => {
    expect(redactionPagesLabel([region()])).toBe("page 1");
    expect(
      redactionPagesLabel([
        region(),
        region({ id: "2", pageNumber: 2 }),
        region({ id: "3", pageNumber: 2 }),
      ]),
    ).toBe("pages 1, 2");
  });
});
