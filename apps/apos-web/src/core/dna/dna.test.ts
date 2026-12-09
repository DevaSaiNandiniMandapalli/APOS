import { describe, expect, it } from "vitest";
import {
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFString,
  StandardFonts,
} from "pdf-lib";
import { analyzeFileDna } from "./dna";

describe("File DNA - clean document", () => {
  it("fingerprints a simple PDF completely", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([595, 842]);
    doc.addPage([842, 595]); // second page, landscape
    const bytes = await doc.save();
    const report = await analyzeFileDna("simple.pdf", bytes);

    expect(report.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(report.pdfVersion).toMatch(/^\d+\.\d+$/);
    expect(report.headerOk).toBe(true);
    expect(report.eofOk).toBe(true);
    expect(report.encrypted).toBe(false);
    expect(report.pageGeometry.pageCount).toBe(2);
    expect(report.pageGeometry.sizeHistogram).toHaveLength(2);
    expect(report.sizeBytes).toBe(bytes.length);
    // Fingerprint is deterministic for identical bytes.
    const again = await analyzeFileDna("simple.pdf", bytes);
    expect(again.sha256).toBe(report.sha256);
  });

  it("separates embedded from unembedded fonts", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const page = doc.addPage([595, 842]);
    // StandardFonts are referenced, not embedded.
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText("dna test", { x: 50, y: 700, size: 14, font });
    const bytes = await doc.save();
    const report = await analyzeFileDna("font.pdf", bytes);
    expect(report.fonts.total).toBe(1);
    expect(report.fonts.embedded).toBe(0);
    expect(report.fonts.unembedded).toContain("Helvetica");
  });

  it("counts images including nested Form XObjects", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const imageDict = doc.context.obj({
      Type: "XObject",
      Subtype: "Image",
      Width: 800,
      Height: 600,
      ColorSpace: "DeviceGray",
      BitsPerComponent: 8,
    });
    const imageRef = doc.context.register(
      PDFRawStream.of(imageDict, new Uint8Array(8)),
    );
    page.node.set(
      PDFName.of("Resources"),
      doc.context.obj({ XObject: { Im0: imageRef } }),
    );
    const bytes = await doc.save();
    const report = await analyzeFileDna("img.pdf", bytes);
    expect(report.images.count).toBe(1);
    expect(report.images.largest).toEqual({ width: 800, height: 600 });
  });

  it("counts URI link annotations as external links", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const page = doc.addPage([595, 842]);
    const linkDict = doc.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [50, 700, 200, 720],
      A: { S: "URI", URI: PDFString.of("https://example.com") },
    });
    const linkRef = doc.context.register(linkDict);
    page.node.set(PDFName.of("Annots"), doc.context.obj([linkRef]));
    const bytes = await doc.save();
    const report = await analyzeFileDna("links.pdf", bytes);
    expect(report.links.total).toBe(1);
    expect(report.links.external).toBe(1);
    expect(report.annotations[0]).toEqual({ subtype: "Link", count: 1 });
  });

  it("reads metadata fields honestly", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.setTitle("DNA Report");
    doc.setProducer("APOS Test Producer");
    const bytes = await doc.save();
    const report = await analyzeFileDna("meta.pdf", bytes);
    expect(report.metadata.title).toBe("DNA Report");
    expect(report.metadata.producer).toBe("APOS Test Producer");
  });

  it("counts appended %%EOF markers as incremental updates", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([595, 842]);
    const bytes = await doc.save();
    const appended = new Uint8Array(bytes.length + 8);
    appended.set(bytes, 0);
    appended.set(new TextEncoder().encode("\n%%EOF\n"), bytes.length);
    const report = await analyzeFileDna("rev.pdf", appended);
    expect(report.incrementalUpdates).toBe(1);
  });
});
