import { describe, expect, it } from "vitest";
import { dedupeOverlayItems } from "./pdf-text-layout";

type Paint = {
  text: string;
  x: number;
  y: number;
  endX: number;
  size: number;
};

/** Build raw overlay items in stream order (seq assigned here). */
function paints(list: Paint[]) {
  return dedupeOverlayItems(
    list.map((paint, seq) => ({ ...paint, seq })),
  );
}

describe("dedupeOverlayItems", () => {
  it("keeps the final-pass position of a swept element", () => {
    // An animation effect paints the same string 4 times, drifting down; the
    // last paint is the rendered position.
    const kept = paints([
      { text: "Title", x: 100, y: 40, endX: 140, size: 10 },
      { text: "Title", x: 100, y: 42, endX: 140, size: 10 },
      { text: "Title", x: 100, y: 44, endX: 140, size: 10 },
      { text: "Title", x: 100, y: 46, endX: 140, size: 10 },
    ]);
    expect(kept).toHaveLength(1);
    expect(kept[0].y).toBe(46);
  });

  it("keeps one representative per repeated position (list bullets)", () => {
    // Two genuine bullets. Each pass paints both (as real exports do), with
    // a small positional drift per pass; the final pass fixes both bullets.
    const kept = paints([
      { text: "•", x: 40, y: 100, endX: 45, size: 10 },
      { text: "•", x: 40, y: 120, endX: 45, size: 10 },
      { text: "•", x: 40, y: 100.4, endX: 45, size: 10 },
      { text: "•", x: 40, y: 120.4, endX: 45, size: 10 },
      { text: "•", x: 40, y: 100.8, endX: 45, size: 10 },
      { text: "•", x: 40, y: 120.8, endX: 45, size: 10 },
    ]);
    expect(kept).toHaveLength(2);
    expect(Math.round(kept[0].y)).toBe(101);
    expect(Math.round(kept[1].y)).toBe(121);
  });

  it("keeps single-paint text such as annotation layers", () => {
    const kept = paints([
      { text: "Led note", x: 52, y: 348.9, endX: 552, size: 10 },
    ]);
    expect(kept).toHaveLength(1);
    expect(kept[0].text).toBe("Led note");
  });

  it("keeps whitespace-only items untouched", () => {
    const kept = paints([
      { text: " ", x: 10, y: 10, endX: 12, size: 10 },
      { text: " ", x: 20, y: 20, endX: 22, size: 10 },
    ]);
    expect(kept).toHaveLength(2);
  });
});
