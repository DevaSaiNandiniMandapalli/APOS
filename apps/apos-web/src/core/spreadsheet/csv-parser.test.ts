import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv-parser";

describe("APOS CSV parser", () => {
  it("parses quoted commas and embedded newlines", () => {
    const parsed = parseCsv(
      'Name,City,Note\nAlice,"Paris, France","Line one\nLine two"\n',
      { delimiter: "auto" },
    );
    expect(parsed.delimiter).toBe(",");
    expect(parsed.rows).toEqual([
      ["Name", "City", "Note"],
      ["Alice", "Paris, France", "Line one\nLine two"],
    ]);
    expect(parsed.columns).toBe(3);
  });

  it("detects tab-delimited files and escaped quotes", () => {
    const parsed = parseCsv(
      'Name\tNote\nAlice\t"Quoted ""value"""\n',
      { delimiter: "auto" },
    );
    expect(parsed.delimiter).toBe("\t");
    expect(parsed.rows[1]).toEqual(["Alice", 'Quoted "value"']);
  });

  it("counts formula-like values without evaluating them", () => {
    const parsed = parseCsv(
      "A,B\n=SUM(A1:A2),+10\n-SECRET,@mention\n",
      { delimiter: "auto" },
    );
    expect(parsed.formulaLikeCells).toBe(4);
    expect(parsed.rows[1][0]).toBe("=SUM(A1:A2)");
    expect(parsed.rows[2][0]).toBe("-SECRET");
  });

  it("rejects unclosed quoted fields", () => {
    expect(() =>
      parseCsv('Name,Note\nAlice,"unfinished\n', { delimiter: "auto" }),
    ).toThrow(/unclosed/i);
  });

  it("ignores blank trailing rows and a UTF-8 BOM", () => {
    const parsed = parseCsv("\uFEFFA,B\n1,2\n\n", { delimiter: "auto" });
    expect(parsed.rows).toEqual([
      ["A", "B"],
      ["1", "2"],
    ]);
  });
});
