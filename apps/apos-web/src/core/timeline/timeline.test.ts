import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildDocumentTimeline, parsePdfDate } from "./timeline";

describe("Document Timeline - date parsing", () => {
  it("parses standard PDF dates into UTC display", () => {
    expect(parsePdfDate("D:20250105093000Z")).toBe("2025-01-05 09:30:00 UTC");
    expect(parsePdfDate("D:20240722120000+02'00")).toBe("2024-07-22 12:00:00 UTC");
    expect(parsePdfDate("D:2025")).toBe("2025-01-01 00:00:00 UTC");
  });

  it("returns the raw string for malformed dates", () => {
    expect(parsePdfDate("not-a-date")).toBe("not-a-date");
    expect(parsePdfDate(null)).toBeNull();
  });
});

describe("Document Timeline - report", () => {
  it("builds a full history for a dated document", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.setTitle("Timeline test");
    doc.setProducer("APOS Timeline Producer");
    doc.setCreationDate(new Date("2025-01-01T10:00:00Z"));
    doc.setModificationDate(new Date("2025-06-15T12:00:00Z"));
    const bytes = await doc.save();
    const report = await buildDocumentTimeline("dated.pdf", bytes);

    expect(report.created).toBe("2025-01-01 10:00:00 UTC");
    expect(report.modified).toBe("2025-06-15 12:00:00 UTC");
    expect(report.producer).toBe("APOS Timeline Producer");
    expect(report.title).toBe("Timeline test");
    const labels = report.events.map((event) => event.label);
    expect(labels).toContain("Document created");
    expect(labels).toContain("Last modified");
    expect(labels.some((label) => label.includes("APOS Timeline Producer"))).toBe(true);
    // Events are chronologically ordered.
    const withDates = report.events.filter((event) => event.when);
    expect(withDates).toEqual(
      [...withDates].sort((a, b) => (a.when ?? "").localeCompare(b.when ?? "")),
    );
  });

  it("counts appended revisions at byte level", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([595, 842]);
    const bytes = await doc.save();
    const tail = new TextEncoder().encode("\n%%EOF\n%%EOF\n");
    const appended = new Uint8Array(bytes.length + tail.length);
    appended.set(bytes, 0);
    appended.set(tail, bytes.length);
    const report = await buildDocumentTimeline("revisions.pdf", appended);
    expect(report.revisions).toBeGreaterThanOrEqual(3);
    expect(report.incrementalUpdates).toBeGreaterThanOrEqual(2);
    const revisionEvent = report.events.find((event) =>
      event.label.includes("incremental update"),
    );
    expect(revisionEvent).toBeDefined();
    expect(revisionEvent?.source).toBe("Byte structure");
  });

  it("flags modification dates earlier than creation dates", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.setCreationDate(new Date("2025-06-15T12:00:00Z"));
    doc.setModificationDate(new Date("2020-01-01T00:00:00Z"));
    const bytes = await doc.save();
    const report = await buildDocumentTimeline("forged.pdf", bytes);
    const anomaly = report.anomalies.find((a) => a.id === "modified-before-created");
    expect(anomaly).toBeDefined();
  });

  it("is honest when no dates exist at all", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([595, 842]);
    const bytes = await doc.save();
    const report = await buildDocumentTimeline("nodates.pdf", bytes);
    expect(report.created).toBeNull();
    expect(report.modified).toBeNull();
    expect(report.events.some((event) => event.label === "No dates recorded")).toBe(true);
  });
});
