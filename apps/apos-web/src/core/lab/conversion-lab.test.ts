import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { runCompressionLab } from "./conversion-lab";

async function buildImageFreePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 10, y: 10, width: 100, height: 100 });
  }
  return doc.save();
}

describe("Conversion Lab", () => {
  it("runs all three compression presets and verifies page counts", async () => {
    const bytes = await buildImageFreePdf(2);
    const report = await runCompressionLab("lab.pdf", bytes, 2);
    expect(report.runs.map((run) => run.mode)).toEqual(["low", "balanced", "high"]);
    for (const run of report.runs) {
      expect(run.pagesMatch).toBe(true);
      expect(run.sizeBytes).toBeGreaterThan(0);
      expect(run.deltaBytes).toBe(run.sizeBytes - bytes.length);
    }
    expect(report.bestMode).not.toBeNull();
    expect(report.recommendation).toContain("Best preset");
  });

  it("honestly recommends keeping the original when nothing shrinks", async () => {
    // A tiny, structure-minimal PDF is already well compressed; whatever
    // direction the lab goes, its recommendation must state the real math.
    const bytes = await buildImageFreePdf(1);
    const report = await runCompressionLab("tiny.pdf", bytes, 1);
    const best = report.runs
      .filter((run) => run.pagesMatch)
      .reduce<null | { mode: string; sizeBytes: number; deltaBytes: number }>(
        (current, run) =>
          current === null || run.sizeBytes < current.sizeBytes
            ? { mode: run.mode, sizeBytes: run.sizeBytes, deltaBytes: run.deltaBytes }
            : current,
        null,
      );
    expect(best).not.toBeNull();
    if (best && best.deltaBytes >= 0) {
      expect(report.recommendation).toContain("keeping the original");
    } else {
      expect(report.recommendation).toContain("saves");
    }
  });

  it("records engine failure per preset without killing the lab", async () => {
    // Garbage bytes make every preset fail; the lab must return an honest
    // report rather than throwing.
    const garbage = new TextEncoder().encode("definitely not a pdf");
    const report = await runCompressionLab("bad.pdf", garbage, 0);
    expect(report.runs).toHaveLength(3);
    expect(report.bestMode).toBeNull();
    expect(report.recommendation).toContain("No compression preset produced a valid result");
  });
});
