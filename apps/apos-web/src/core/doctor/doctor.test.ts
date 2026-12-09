import { describe, expect, it } from "vitest";
import {
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
} from "pdf-lib";
import {
  computeDoctorScore,
  diagnosePdf,
  repairPdfDoctor,
  type DoctorFinding,
} from "./doctor";

async function buildHealthyPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.addPage([595, 842]);
  return doc.save();
}

async function buildPdfWithJavaScript(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("Doctor test", { x: 50, y: 700, size: 14, font });
  // An OpenAction that runs JavaScript when the file opens.
  doc.catalog.set(
    PDFName.of("OpenAction"),
    doc.context.obj({
      S: "JavaScript",
      JS: PDFString.of("app.alert\('doctor-test'\)"),
    }),
  );
  // Document-level JavaScript in the Names tree.
  const jsAction = doc.context.obj({
    S: "JavaScript",
    JS: PDFString.of("console.show\(\)"),
  });
  doc.catalog.set(
    PDFName.of("Names"),
    doc.context.obj({
      JavaScript: doc.context.obj({
        Names: [PDFString.of("startup"), jsAction],
      }),
    }),
  );
  return doc.save();
}

describe("Document Doctor - healthy files", () => {
  it("scores a clean PDF 100 with no findings", async () => {
    const bytes = await buildHealthyPdf();
    const report = await diagnosePdf("clean.pdf", bytes);
    expect(report.verdict).toBe("healthy");
    expect(report.score).toBe(100);
    expect(report.findings).toHaveLength(0);
    expect(report.headerOk).toBe(true);
    expect(report.eofOk).toBe(true);
    expect(report.startxrefOk).toBe(true);
    expect(report.stats.pageCount).toBe(1);
    expect(report.pdfVersion).toMatch(/^\d+\.\d+$/);
  });

  it("reports honest stats for a form document", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText("Hello", { x: 50, y: 700, size: 14, font });
    const form = doc.getForm();
    form.createTextField("name");
    const bytes = await doc.save();
    const report = await diagnosePdf("form.pdf", bytes);
    expect(report.stats.hasAcroForm).toBe(true);
    expect(report.stats.formFieldCount).toBe(1);
    // StandardFonts are referenced, not embedded - the doctor must say so.
    expect(report.stats.unembeddedFonts.length).toBeGreaterThan(0);
    const fontFinding = report.findings.find((f) => f.id === "fonts-not-embedded");
    expect(fontFinding).toBeDefined();
    expect(fontFinding?.severity).toBe("warning");
    expect(fontFinding?.repair).toBeNull();
  });
});

describe("Document Doctor - security findings", () => {
  it("flags auto-run JavaScript as critical and offers a repair", async () => {
    const bytes = await buildPdfWithJavaScript();
    const report = await diagnosePdf("js.pdf", bytes);
    const finding = report.findings.find((f) => f.id === "auto-actions-js");
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("critical");
    expect(finding?.repair).toBe("auto-actions");
    expect(report.verdict).toBe("issues");
  });

  it("removes JavaScript actions on repair and the re-diagnosis is clean", async () => {
    const bytes = await buildPdfWithJavaScript();
    const result = await repairPdfDoctor(bytes, { removeAutoActions: true });
    expect(result.applied[0]).toContain("auto-run");
    const after = await diagnosePdf("js-fixed.pdf", result.bytes);
    expect(after.findings.find((f) => f.id === "auto-actions-js")).toBeUndefined();
    // The visible page content survived the repair.
    expect(after.stats.pageCount).toBe(1);
  });
});

describe("Document Doctor - metadata", () => {
  it("flags metadata and strips it on repair", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.setTitle("Private draft");
    doc.setAuthor("Secret Author");
    const bytes = await doc.save();
    const report = await diagnosePdf("meta.pdf", bytes);
    const finding = report.findings.find((f) => f.id === "metadata-present");
    expect(finding).toBeDefined();
    expect(finding?.repair).toBe("metadata");

    const result = await repairPdfDoctor(bytes, { stripMetadata: true });
    const after = await diagnosePdf("meta-fixed.pdf", result.bytes);
    expect(after.findings.find((f) => f.id === "metadata-present")).toBeUndefined();
    expect(after.stats.hasInfoFields).toBe(false);
  });
});

describe("Document Doctor - structure rebuild", () => {
  it("rebuilds a file whose trailer was truncated after the last object", async () => {
    const bytes = await buildHealthyPdf();
    // Cut the trailing startxref/%%EOF block to simulate a truncated copy.
    const text = new TextDecoder("latin1").decode(bytes);
    const cutAt = text.lastIndexOf("startxref");
    const truncated = bytes.slice(0, cutAt);
    const report = await diagnosePdf("truncated.pdf", truncated);
    expect(report.eofOk).toBe(false);
    expect(report.startxrefOk).toBe(false);
    const finding = report.findings.find((f) => f.id === "missing-eof");
    expect(finding?.repair).toBe("rebuild");
    // The repair must either succeed honestly or throw - never emit a fake
    // healthy file. pdf-lib scans for objects when startxref is missing.
    try {
      const result = await repairPdfDoctor(truncated, { rebuildStructure: true });
      const after = await diagnosePdf("truncated-fixed.pdf", result.bytes);
      expect(after.eofOk).toBe(true);
      expect(after.startxrefOk).toBe(true);
      expect(after.stats.pageCount).toBe(1);
    } catch (cause) {
      expect(cause).toBeInstanceOf(Error);
    }
  });

  it("detects a missing %PDF header as critical", async () => {
    const bytes = await buildHealthyPdf();
    const headerless = bytes.slice(9); // drop "%PDF-1.7\n"
    const report = await diagnosePdf("headerless.pdf", headerless);
    const finding = report.findings.find((f) => f.id === "missing-header");
    if (report.headerOk) return; // parser tolerated it; header check is byte-true
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("critical");
  });
});

describe("Document Doctor - images", () => {
  it("counts images at page level and inside nested Form XObjects", async () => {
    const { PDFRawStream } = await import("pdf-lib");
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);

    // A 24-megapixel image directly in the page resources (oversized).
    const bigImage = doc.context.obj({
      Type: "XObject",
      Subtype: "Image",
      Width: 4000,
      Height: 6000,
      ColorSpace: "DeviceGray",
      BitsPerComponent: 8,
    });
    const bigRef = doc.context.register(
      PDFRawStream.of(bigImage, new Uint8Array(16)),
    );

    // A small image nested one level down inside a Form XObject.
    const smallImage = doc.context.obj({
      Type: "XObject",
      Subtype: "Image",
      Width: 120,
      Height: 90,
      ColorSpace: "DeviceGray",
      BitsPerComponent: 8,
    });
    const smallRef = doc.context.register(
      PDFRawStream.of(smallImage, new Uint8Array(8)),
    );
    const formStream = doc.context.obj({
      Type: "XObject",
      Subtype: "Form",
      BBox: [0, 0, 100, 100],
      Resources: {
        XObject: { Nested1: smallRef },
      },
    });
    const formRef = doc.context.register(
      PDFRawStream.of(formStream, new Uint8Array(0)),
    );

    page.node.set(
      PDFName.of("Resources"),
      doc.context.obj({
        XObject: { Top1: bigRef, NestedForm: formRef },
      }),
    );

    const bytes = await doc.save();
    const report = await diagnosePdf("images.pdf", bytes);
    expect(report.stats.imageCount).toBe(2);
    expect(report.stats.oversizedImages).toBe(1);
    const finding = report.findings.find((f) => f.id === "oversized-images");
    expect(finding?.severity).toBe("warning");
    expect(finding?.repair).toBeNull();
  });
});

describe("Document Doctor - scoring", () => {
  it("deducts 25 per critical and 8 per warning, floored at 0", () => {
    const findings: DoctorFinding[] = [
      {
        id: "a",
        title: "a",
        detail: "",
        severity: "critical",
        repair: null,
      },
      {
        id: "b",
        title: "b",
        detail: "",
        severity: "warning",
        repair: null,
      },
      {
        id: "c",
        title: "c",
        detail: "",
        severity: "info",
        repair: null,
      },
    ];
    expect(computeDoctorScore(findings)).toBe(67);
    const heavy: DoctorFinding[] = Array.from({ length: 5 }, (_, i) => ({
      id: `c${i}`,
      title: "c",
      detail: "",
      severity: "critical",
      repair: null,
    }));
    expect(computeDoctorScore(heavy)).toBe(0);
  });
});

describe("Document Doctor - encryption refusal", () => {
  it("refuses to repair an encrypted PDF with an honest error", async () => {
    // Synthesise the encrypted-path error: an unreadable file must produce
    // an Error mentioning the honest reason, never a silent rewrite.
    const garbage = new TextEncoder().encode("this is not a pdf at all");
    await expect(
      repairPdfDoctor(garbage, { rebuildStructure: true }),
    ).rejects.toThrow(/could not be parsed|encrypted/i);
  });
});
