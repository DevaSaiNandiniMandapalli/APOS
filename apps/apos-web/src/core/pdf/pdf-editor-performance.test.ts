import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  addPageNumbers,
  addTextOverlays,
  addWatermark,
  cropPdf,
  nupPdf,
  reorderPdfPages,
} from "./pdf-editor-processor";

const REPORT = path.resolve(
  process.cwd(),
  "../../docs/verification/phase5-performance.json",
);

async function makePdf(pages = 100): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pages; index += 1) {
    const page = document.addPage([595.28, 841.89]);
    page.drawText(`APOS editor performance page ${index + 1}`, {
      x: 28,
      y: 800,
      size: 11,
      font,
    });
  }
  return document.save();
}

async function timed(label: string, fn: () => Promise<{ files: Array<{ bytes: Uint8Array }> }>) {
  const started = performance.now();
  const result = await fn();
  const ms = Math.round((performance.now() - started) * 100) / 100;
  const reopened = await PDFDocument.load(result.files[0].bytes);
  return { operation: label, ms, pages: reopened.getPageCount() };
}

describe("Phase 5 editor performance measurements", () => {
  it("records operation timings and writes evidence", async () => {
    const source = await makePdf(100);
    const overlays = Array.from({ length: 20 }, (_, index) => ({
      id: `overlay-${index}`,
      pageIndex: index,
      x: 80,
      y: 100,
      width: 180,
      height: 40,
      text: `Overlay ${index + 1}`,
      font: "helvetica" as const,
      fontSize: 14,
      color: "#111111",
      opacity: 1,
      rotation: 0,
      align: "left" as const,
      bold: false,
      italic: false,
      lineHeight: 1.2,
    }));

    const measurements = [];
    measurements.push(
      await timed("20 text overlays on 100-page PDF", () =>
        addTextOverlays({ name: "source.pdf", bytes: source }, overlays),
      ),
    );
    measurements.push(
      await timed("text watermark on 100 pages", () =>
        addWatermark(
          { name: "source.pdf", bytes: source },
          {
            kind: "text",
            pages: Array.from({ length: 100 }, (_, index) => index),
            text: "CONFIDENTIAL",
            font: "helvetica",
            fontSize: 48,
            color: "#B42318",
            opacity: 0.2,
            rotation: 45,
            position: "center",
            margin: 36,
            tiled: false,
            tileSpacing: 180,
            align: "center",
          },
        ),
      ),
    );
    measurements.push(
      await timed("page numbers on 100 pages", () =>
        addPageNumbers(
          { name: "source.pdf", bytes: source },
          {
            pages: Array.from({ length: 100 }, (_, index) => index),
            startNumber: 1,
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
            totalPages: 100,
          },
        ),
      ),
    );
    measurements.push(
      await timed("reverse 100 pages", () =>
        reorderPdfPages(
          { name: "source.pdf", bytes: source },
          {
            order: Array.from({ length: 100 }, (_, index) => ({
              sourceIndex: 99 - index,
              rotation: 0,
            })),
          },
        ),
      ),
    );
    measurements.push(
      await timed("4-up 100 pages", () =>
        nupPdf(
          { name: "source.pdf", bytes: source },
          {
            pagesPerSheet: 4,
            paper: "A4",
            orientation: "landscape",
            customWidth: 595.28,
            customHeight: 841.89,
            columns: 2,
            rows: 2,
            order: "row",
            margin: 18,
            gutter: 8,
            scaling: "contain",
            background: "#ffffff",
          },
        ),
      ),
    );
    measurements.push(
      await timed("crop 100 pages", () =>
        cropPdf(
          { name: "source.pdf", bytes: source },
          {
            pages: Array.from({ length: 100 }, (_, index) => index),
            top: 24,
            bottom: 24,
            left: 24,
            right: 24,
          },
        ),
      ),
    );

    expect(measurements.every((item) => item.ms > 0)).toBe(true);
    mkdirSync(path.dirname(REPORT), { recursive: true });
    writeFileSync(
      REPORT,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          environment: {
            node: process.version,
            pdfLib: "1.17.1",
            measurement: "Node engine functions, not a browser benchmark",
          },
          fixture: {
            pages: 100,
            pageSize: "595.28 x 841.89 pt",
            textPerPage: "one line",
          },
          results: measurements,
        },
        null,
        2,
      ),
      "utf8",
    );
  });
});
