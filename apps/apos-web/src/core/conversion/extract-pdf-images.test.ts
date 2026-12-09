import { describe, expect, it } from "vitest";
import { extractPdfImages } from "./extract-pdf-images";

describe("extractPdfImages", () => {
  it("refuses to run where canvas decoding is unavailable", async () => {
    // The vitest Node environment has no OffscreenCanvas; the guard must
    // fire with a clear error instead of producing partial output.
    const file = new File([new Uint8Array([1, 2, 3, 4])], "fixture.pdf", {
      type: "application/pdf",
    });
    await expect(extractPdfImages(file, { baseName: "fixture" })).rejects.toMatchObject(
      { name: "ConversionError" },
    );
  });
});
