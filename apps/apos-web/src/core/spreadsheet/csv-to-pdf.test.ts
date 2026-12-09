import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { renderCsvToPdf } from "./csv-to-pdf";

describe("APOS CSV to PDF renderer", () => {
  it("renders a valid PDF with a repeating header and reports rows", async () => {
    const result = await renderCsvToPdf(
      "Region,Units,Revenue\nNorth,120,1240.5\nSouth,80,990\n",
      {
        delimiter: "auto",
        firstRowHeader: true,
        orientation: "landscape",
      },
      {
        baseName: "fixture",
        fileName: "fixture.csv",
      },
    );
    expect(result.pageCount).toBe(1);
    expect(result.summary.rows).toBe(3);
    expect(result.summary.columns).toBe(3);
    expect(result.summary.firstRowHeader).toBe(true);
    expect(result.warnings.join(" ")).toContain("does not create an editable spreadsheet");
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPageCount()).toBe(1);
  });

  it("renders formula-looking text literally and warns", async () => {
    const result = await renderCsvToPdf(
      "A,B\n=SUM(A1:A2),+10\n",
      {
        delimiter: "auto",
        firstRowHeader: true,
        orientation: "portrait",
      },
      {
        baseName: "formula",
        fileName: "formula.csv",
      },
    );
    expect(result.summary.formulaLikeCells).toBe(2);
    expect(result.warnings.join(" ")).toContain("not evaluated");
  });

  it("rejects an empty table", async () => {
    await expect(
      renderCsvToPdf(
        "\n\n",
        {
          delimiter: "auto",
          firstRowHeader: true,
          orientation: "portrait",
        },
        {
          baseName: "empty",
          fileName: "empty.csv",
        },
      ),
    ).rejects.toThrow(/no rows/i);
  });
});
