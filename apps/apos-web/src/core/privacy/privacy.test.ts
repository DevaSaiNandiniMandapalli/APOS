import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, PDFRawStream, PDFString } from "pdf-lib";
import {
  buildPrivacyReport,
  computePrivacyScore,
  findOffPageTextItems,
  isNearWhite,
  isOffPage,
  scanPageHiddenText,
  scanStructuralPrivacy,
  TEXT_OPS,
} from "./privacy";

describe("Privacy Guardian - pure helpers", () => {
  it("detects near-white fills", () => {
    expect(isNearWhite([1, 1, 1])).toBe(true);
    expect(isNearWhite([0.96, 0.99, 1])).toBe(true);
    expect(isNearWhite([0.9, 1, 1])).toBe(false);
    expect(isNearWhite([0, 0, 0])).toBe(false);
  });

  it("detects off-page text positions", () => {
    const view = [0, 0, 595, 842];
    expect(isOffPage([1, 0, 0, 1, 300, 400], view)).toBe(false);
    expect(isOffPage([1, 0, 0, 1, -50, 400], view)).toBe(true);
    expect(isOffPage([1, 0, 0, 1, 300, 900], view)).toBe(true);
    expect(isOffPage([1, 0, 0, 1, 700, 100], view)).toBe(true);
  });
});

describe("Privacy Guardian - operator walk", () => {
  it("flags render mode 3 text as invisible", () => {
    const fnArray = [
      TEXT_OPS.setTextRenderingMode,
      TEXT_OPS.showText,
      TEXT_OPS.showText,
      TEXT_OPS.setTextRenderingMode,
      TEXT_OPS.showText,
    ];
    const argsArray = [[3], ["abc".split("")], ["def".split("")], [0], ["ghi".split("")]];
    const findings = scanPageHiddenText(1, fnArray, argsArray, [0, 0, 595, 842]);
    expect(findings).toHaveLength(1);
    expect(findings[0].category).toBe("invisible-text");
    expect(findings[0].hits).toBe(2);
  });

  it("flags white text drawn with a white fill", () => {
    const fnArray = [
      TEXT_OPS.setFillRGBColor,
      TEXT_OPS.showText,
      TEXT_OPS.setFillRGBColor,
      TEXT_OPS.showText,
    ];
    const argsArray = [
      [1, 1, 1],
      ["secret".split("")],
      [0, 0, 0],
      ["visible".split("")],
    ];
    const findings = scanPageHiddenText(1, fnArray, argsArray, [0, 0, 595, 842]);
    expect(findings).toHaveLength(1);
    expect(findings[0].category).toBe("white-text");
    expect(findings[0].hits).toBe(1);
  });

  it("understands pdf.js 6.x CSS hex colour arguments", () => {
    const fnArray = [
      TEXT_OPS.setFillRGBColor,
      TEXT_OPS.showText,
      TEXT_OPS.setFillRGBColor,
      TEXT_OPS.showText,
      TEXT_OPS.setFillGray,
      TEXT_OPS.showText,
    ];
    const argsArray = [
      ["#ffffff"],
      ["hidden".split("")],
      ["#000000"],
      ["visible".split("")],
      ["#fefefe"],
      ["also-white".split("")],
    ];
    const findings = scanPageHiddenText(1, fnArray, argsArray, [0, 0, 595, 842]);
    expect(findings).toHaveLength(1);
    expect(findings[0].category).toBe("white-text");
    expect(findings[0].hits).toBe(2);
  });

  it("reports nothing for normal visible dark text", () => {
    const fnArray = [TEXT_OPS.setFillRGBColor, TEXT_OPS.showText];
    const argsArray = [[0, 0, 0], ["hello".split("")]];
    const findings = scanPageHiddenText(1, fnArray, argsArray, [0, 0, 595, 842]);
    expect(findings).toHaveLength(0);
  });

  it("flags off-page text items from the text layer", () => {
    const finding = findOffPageTextItems(
      2,
      [
        { transform: [1, 0, 0, 1, 100, 100] },
        { transform: [1, 0, 0, 1, -200, 100] },
        { transform: [1, 0, 0, 1, 100, 1200] },
      ],
      [0, 0, 595, 842],
    );
    expect(finding).not.toBeNull();
    expect(finding?.hits).toBe(2);
    expect(finding?.page).toBe(2);
  });
});

describe("Privacy Guardian - structural scan", () => {
  it("lists metadata fields and computes their score impact", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.setTitle("Confidential draft");
    doc.setAuthor("Jane Doe");
    const bytes = await doc.save();
    const structural = await scanStructuralPrivacy(bytes);
    const keys = structural.metadataFields.map((f) => f.key);
    expect(keys).toContain("Title");
    expect(keys).toContain("Author");
    expect(structural.metadataFields.find((f) => f.key === "Title")?.value).toBe("Confidential draft");

    const report = await buildPrivacyReport("meta.pdf", bytes, [], 1);
    expect(report.score).toBeLessThan(100);
    expect(report.summary.join(" ")).toContain("metadata");
  });

  it("scores a completely clean file at 100", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([595, 842]);
    const bytes = await doc.save();
    const report = await buildPrivacyReport("clean.pdf", bytes, [], 1);
    expect(report.score).toBe(100);
    expect(report.summary).toEqual(["No hidden content or privacy leaks found"]);
  });

  it("flags embedded file attachments", async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([595, 842]);
    const fileStream = doc.context.obj({
      Type: "EmbeddedFile",
      Subtype: "application#2Foctet-stream",
    });
    const fileRef = doc.context.register(
      PDFRawStream.of(fileStream, new Uint8Array(4)),
    );
    doc.catalog.set(
      PDFName.of("Names"),
      doc.context.obj({
        EmbeddedFiles: doc.context.obj({
          Names: [PDFString.of("secret.txt"), fileRef],
        }),
      }),
    );
    const bytes = await doc.save();
    const structural = await scanStructuralPrivacy(bytes);
    expect(structural.embeddedFileCount).toBe(1);
    expect(computePrivacyScore([], structural)).toBeLessThanOrEqual(90);
  });
});
