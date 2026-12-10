/**
 * Sample the text and background colours of a text-line rectangle from the
 * rendered page canvas, so click-to-edit covers blend into the page and the
 * replacement text keeps the original colour.
 */

export interface SampledColors {
  /** Dominant colour inside the rect — used as the opaque cover. */
  background: string;
  /** Colour of the glyphs (pixels furthest from the background). */
  text: string;
}

interface SampleRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function toHex(value: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(value)));
  return clamped.toString(16).padStart(2, "0");
}

/**
 * Sample colours from a canvas. `rect` is in canvas CSS pixels; the canvas
 * may have a different pixel size, so the caller passes device pixels.
 */
export function sampleTextColors(
  canvas: HTMLCanvasElement | null,
  rect: SampleRect,
): SampledColors {
  if (!canvas || canvas.width === 0 || canvas.height === 0) {
    return { background: "#ffffff", text: "#111111" };
  }
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { background: "#ffffff", text: "#111111" };

  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const width = Math.min(canvas.width - x, Math.ceil(rect.width));
  const height = Math.min(canvas.height - y, Math.ceil(rect.height));
  if (width <= 0 || height <= 0) {
    return { background: "#ffffff", text: "#111111" };
  }

  let pixels: Uint8ClampedArray;
  try {
    pixels = context.getImageData(x, y, width, height).data;
  } catch {
    return { background: "#ffffff", text: "#111111" };
  }

  // Dominant colour (quantised to 16 levels per channel) = background.
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let index = 0; index < pixels.length; index += 4) {
    const r = pixels[index];
    const g = pixels[index + 1];
    const b = pixels[index + 2];
    const alpha = pixels[index + 3];
    if (alpha < 128) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  let background = { r: 255, g: 255, b: 255 };
  let best = 0;
  for (const bucket of buckets.values()) {
    if (bucket.count > best) {
      best = bucket.count;
      background = {
        r: bucket.r / bucket.count,
        g: bucket.g / bucket.count,
        b: bucket.b / bucket.count,
      };
    }
  }

  // Text colour: average the pixels furthest from the background (glyph
  // cores). If the rect has no contrasting pixels, fall back to near-black.
  const candidates: Array<{ r: number; g: number; b: number; d: number }> = [];
  for (let index = 0; index < pixels.length; index += 4) {
    const r = pixels[index];
    const g = pixels[index + 1];
    const b = pixels[index + 2];
    const d =
      (r - background.r) ** 2 + (g - background.g) ** 2 + (b - background.b) ** 2;
    if (d > 3600) candidates.push({ r, g, b, d });
  }
  if (candidates.length < 4) {
    return {
      background: `#${toHex(background.r)}${toHex(background.g)}${toHex(background.b)}`,
      text: "#111111",
    };
  }
  candidates.sort((a, b) => b.d - a.d);
  const core = candidates.slice(0, Math.max(4, Math.ceil(candidates.length * 0.3)));
  const text = core.reduce(
    (acc, pixel) => ({ r: acc.r + pixel.r, g: acc.g + pixel.g, b: acc.b + pixel.b }),
    { r: 0, g: 0, b: 0 },
  );
  return {
    background: `#${toHex(background.r)}${toHex(background.g)}${toHex(background.b)}`,
    text: `#${toHex(text.r / core.length)}${toHex(text.g / core.length)}${toHex(text.b / core.length)}`,
  };
}
