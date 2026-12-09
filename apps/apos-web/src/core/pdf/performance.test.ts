import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  extractPages,
  mergePdfs,
  rotatePdf,
  splitPdf,
} from "@/core/pdf/pdf-processor";
import { inspectPdfBytes } from "@/core/pdf/pdf-inspector";

const REPORT = path.resolve(
  process.cwd(),
  "../../docs/verification/phase3-performance.json",
);

async function makePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let index = 0; index < pageCount; index += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`APOS performance fixture page ${index + 1}`, {
      x: 24,
      y: 24,
      size: 11,
    });
  }
  return doc.save();
}

async function timed<T>(label: string, fn: () => Promise<T>) {
  const started = performance.now();
  const value = await fn();
  const ms = Math.round((performance.now() - started) * 100) / 100;
  return { label, ms, value };
}

describe("Phase 3 performance measurements", () => {
  it("records fixture operation timings", async () => {
    const pages100 = await makePdf(100);
    const pages100b = await makePdf(100);

    const merge = await timed("merge 200 pages", () =>
      mergePdfs([
        { name: "one.pdf", bytes: pages100 },
        { name: "two.pdf", bytes: pages100b },
      ]),
    );
    const split = await timed("split 100 pages / 10 per file", () =>
      splitPdf(
        { name: "many.pdf", bytes: pages100 },
        { mode: "every-n", pagesPerFile: 10 },
      ),
    );
    const rotate = await timed("rotate 100 pages", () =>
      rotatePdf(
        { name: "many.pdf", bytes: pages100 },
        {
          rotations: Object.fromEntries(
            Array.from({ length: 100 }, (_, index) => [index, 90]),
          ),
        },
      ),
    );
    const extract = await timed("extract 50 pages", () =>
      extractPages(
        { name: "many.pdf", bytes: pages100 },
        { pages: Array.from({ length: 50 }, (_, index) => index) },
      ),
    );
    const inspect = await timed("inspect 100 pages", () =>
      inspectPdfBytes(pages100, "many.pdf"),
    );

    expect(await PDFDocument.load(merge.value.files[0].bytes)).toBeTruthy();
    expect(split.value.files).toHaveLength(10);
    expect(rotate.value.files).toHaveLength(1);
    expect(extract.value.files[0].bytes.byteLength).toBeGreaterThan(0);
    expect(inspect.value.pageCount).toBe(100);

    const report = {
      generatedAt: new Date().toISOString(),
      environment: {
        node: process.version,
        pdfLib: "1.17.1",
        measurement: "Node engine functions, not a browser benchmark",
      },
      fixture: {
        pageSize: "595 x 842 pt",
        pagesPerSource: 100,
        textPerPage: "one line",
      },
      results: [merge, split, rotate, extract, inspect].map((item) => ({
        operation: item.label,
        ms: item.ms,
        outputFiles:
          "files" in (item.value as object)
            ? (item.value as { files: unknown[] }).files.length
            : 1,
      })),
    };
    mkdirSync(path.dirname(REPORT), { recursive: true });
    writeFileSync(REPORT, JSON.stringify(report, null, 2), "utf8");
  });
});
