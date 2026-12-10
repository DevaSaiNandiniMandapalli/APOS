import { describe, expect, it } from "vitest";
import { linesFromTextContent, type RawTextItem } from "./pdf-text-layer";

// pdfjs viewport transform for an unrotated 600x800 page at scale 1:
// user space (bottom-left origin) maps to display space (top-left origin).
const VIEWPORT_TRANSFORM = [1, 0, 0, -1, 0, 800];
const VIEWPORT_HEIGHT = 800;

function item(
  str: string,
  x: number,
  baselineFromTop: number,
  fontSize = 12,
  fontName = "f1",
  width?: number,
): RawTextItem {
  return {
    str,
    // Unrotated text matrix: [size, 0, 0, size, x, y] in user space.
    transform: [fontSize, 0, 0, fontSize, x, 800 - baselineFromTop],
    width: width ?? str.length * fontSize * 0.5,
    height: fontSize,
    fontName,
  };
}

describe("pdf text layer extraction", () => {
  it("groups same-baseline items into one line with a space at word gaps", () => {
    const result = linesFromTextContent(
      [
        item("Hello", 24, 40, 12, "f1", 30),
        item("World", 60, 40, 12, "f1", 30),
      ],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.skippedRotated).toBe(0);
    expect(result.lines).toHaveLength(1);
    const line = result.lines[0];
    expect(line.text).toBe("Hello World");
    expect(line.x).toBeCloseTo(24, 1);
    expect(line.fontSize).toBe(12);
    // Box top sits ~0.95em above the baseline.
    expect(line.y).toBeCloseTo(40 - 12 * 0.95, 1);
    expect(line.font).toBe("helvetica");
  });

  it("splits distinct baselines into separate lines", () => {
    const result = linesFromTextContent(
      [item("First", 24, 40), item("Second", 24, 60)],
      { f1: { fontFamily: "serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].text).toBe("First");
    expect(result.lines[1].text).toBe("Second");
    expect(result.lines[0].font).toBe("times");
  });

  it("keeps distant same-baseline items (table cells) as separate lines", () => {
    const result = linesFromTextContent(
      [item("Marks", 400, 40), item("Explain the question", 40, 40)],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].text).toBe("Explain the question");
    expect(result.lines[1].text).toBe("Marks");
  });

  it("counts rotated text as skipped", () => {
    const rotated: RawTextItem = {
      str: "vertical",
      transform: [0, 12, -12, 0, 40, 700],
      width: 40,
      height: 12,
      fontName: "f1",
    };
    const result = linesFromTextContent(
      [item("normal", 24, 40), rotated],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(1);
    expect(result.skippedRotated).toBe(1);
  });

  it("maps monospace fonts to courier", () => {
    const result = linesFromTextContent(
      [item("code", 24, 40)],
      { f1: { fontFamily: "monospace" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines[0].font).toBe("courier");
  });

  it("collapses duplicate-drawn text (fake bold) into one segment", () => {
    // Some generators draw the same sentence 2-3 times with baselines a
    // fraction of a point apart to fake boldness.
    const result = linesFromTextContent(
      [
        item("Mentored students in VAPT.", 52, 413.2, 9, "f1", 296),
        item("Mentored students in VAPT.", 52, 413.8, 9, "f1", 296),
        item("Mentored students in VAPT.", 52, 402.4, 9, "f1", 296),
        item("Mentored students in VAPT.", 52, 402.9, 9, "f1", 296),
      ],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].text).toBe("Mentored students in VAPT.");
    expect(result.lines[1].text).toBe("Mentored students in VAPT.");
  });

  it("collapses duplicates drawn at offsets beyond the baseline tolerance", () => {
    // Real-world case: same sentence redrawn ~3.1pt apart on a 10pt font —
    // outside the 3pt baseline tolerance but with heavily overlapping boxes.
    const result = linesFromTextContent(
      [
        item("Same sentence here.", 34, 425.2, 10, "f1", 314),
        item("Same sentence here.", 34, 428.3, 10, "f1", 314),
      ],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(1);
  });

  it("keeps genuinely repeated text in different rows (no overlap)", () => {
    const result = linesFromTextContent(
      [item("Repeat", 24, 40), item("Repeat", 24, 60)],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(2);
  });

  it("ignores whitespace-only items", () => {
    const result = linesFromTextContent(
      [item("   ", 24, 40), item("text", 24, 60)],
      { f1: { fontFamily: "sans-serif" } },
      VIEWPORT_TRANSFORM,
      VIEWPORT_HEIGHT,
    );
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0].text).toBe("text");
  });
});
