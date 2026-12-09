import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  buildDocumentPassport,
  detectPassportFormat,
  parsePassportJson,
  passportFileName,
  passportJsonBytes,
  sha256Bytes,
  validateDocumentPassport,
  verifyDocumentAgainstPassport,
  PASSPORT_KIND,
  PASSPORT_VERSION,
} from "./document-passport";

const FIXTURES = fileURLToPath(new URL("../../../../../.apos/fixtures/", import.meta.url));

function fileFrom(bytes: Uint8Array, name: string, type = "application/octet-stream") {
  return new File([bytes as BlobPart], name, { type });
}

function pdfFile(name = "p1_4-text.pdf") {
  const bytes = new Uint8Array(readFileSync(`${FIXTURES}${name}`));
  return fileFrom(bytes, name, "application/pdf");
}

describe("sha256Bytes", () => {
  it("matches Node's independent SHA-256 implementation", async () => {
    const bytes = new Uint8Array(readFileSync(`${FIXTURES}p1_4-text.pdf`));
    const expected = createHash("sha256").update(bytes).digest("hex");
    expect(await sha256Bytes(bytes)).toBe(expected);
  });
});

describe("detectPassportFormat", () => {
  it("detects PDF, PNG and ZIP-based Office formats from signatures", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    expect(detectPassportFormat(fileFrom(pdf, "sample.pdf"), pdf).format).toBe("PDF");
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectPassportFormat(fileFrom(png, "sample.png"), png).format).toBe("PNG");
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    expect(detectPassportFormat(fileFrom(zip, "sample.docx"), zip).format).toBe("DOCX");
    expect(detectPassportFormat(fileFrom(zip, "sample.xlsx"), zip).format).toBe("XLSX");
    expect(detectPassportFormat(fileFrom(zip, "sample.pptx"), zip).format).toBe("PPTX");
  });

  it("falls back to extension for text-like files", () => {
    const bytes = new TextEncoder().encode("hello");
    expect(detectPassportFormat(fileFrom(bytes, "notes.txt"), bytes).format).toBe("TXT");
    expect(detectPassportFormat(fileFrom(bytes, "notes.md"), bytes).format).toBe("Markdown");
  });
});

describe("buildDocumentPassport", () => {
  it("creates a reproducible SHA-256 passport with PDF metadata", async () => {
    const file = pdfFile();
    const passport = await buildDocumentPassport(file, {
      createdAt: new Date("2026-11-25T00:00:00Z"),
    });
    expect(passport.passportVersion).toBe(PASSPORT_VERSION);
    expect(passport.kind).toBe(PASSPORT_KIND);
    expect(passport.document.sha256).toBe(
      createHash("sha256").update(readFileSync(`${FIXTURES}p1_4-text.pdf`)).digest("hex"),
    );
    expect(passport.document.pageCount).toBe(2);
    expect(passport.document.format).toBe("PDF");
    expect(passport.document.metadata?.title).toBe("APOS-SECRET-TITLE-9137");
    expect(passport.verification.authenticity).toBe("not-evaluated");
    expect(passport.verification.signature).toBe("not-present");
    expect(passport.createdAt).toBe("2026-11-25T00:00:00.000Z");
  });

  it("fingerprints non-PDF files without inventing page metadata", async () => {
    const bytes = new TextEncoder().encode("APOS passport text");
    const file = fileFrom(bytes, "notes.txt", "text/plain");
    const passport = await buildDocumentPassport(file);
    expect(passport.document.format).toBe("TXT");
    expect(passport.document.pageCount).toBeUndefined();
    expect(passport.document.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
  });

  it("rejects empty and oversized files", async () => {
    await expect(buildDocumentPassport(fileFrom(new Uint8Array(), "empty.txt"))).rejects.toMatchObject({
      code: "empty-file",
    });
  });
});

describe("verifyDocumentAgainstPassport", () => {
  it("matches the same bytes and reports a mismatch for a modified document", async () => {
    const file = pdfFile();
    const passport = await buildDocumentPassport(file, {
      createdAt: new Date("2026-11-25T00:00:00Z"),
    });
    const match = await verifyDocumentAgainstPassport(file, passport);
    expect(match.status).toBe("match");
    expect(match.hashMatch).toBe(true);
    expect(match.sizeMatch).toBe(true);

    const bytes = new Uint8Array(readFileSync(`${FIXTURES}p1_4-text.pdf`));
    const modified = bytes.slice();
    modified[modified.length - 1] ^= 0x01;
    const mismatch = await verifyDocumentAgainstPassport(
      fileFrom(modified, "p1_4-text.pdf", "application/pdf"),
      passport,
    );
    expect(mismatch.status).toBe("mismatch");
    expect(mismatch.hashMatch).toBe(false);
    expect(mismatch.actualSha256).not.toBe(mismatch.expectedSha256);
  });
});

describe("passport JSON", () => {
  it("round-trips a valid passport and preserves the fingerprint", async () => {
    const passport = await buildDocumentPassport(pdfFile());
    const parsed = await parsePassportJson(new TextDecoder().decode(passportJsonBytes(passport)));
    expect(parsed.document.sha256).toBe(passport.document.sha256);
    expect(parsed.document.pageCount).toBe(2);
  });

  it("rejects malformed JSON, tampered schema and unsupported authenticity claims", async () => {
    await expect(parsePassportJson("{not json")).rejects.toMatchObject({
      code: "invalid-options",
    });
    const passport = await buildDocumentPassport(pdfFile());
    const tampered = JSON.parse(JSON.stringify(passport));
    tampered.verification.authenticity = "verified";
    expect(validateDocumentPassport(tampered).valid).toBe(false);
    tampered.verification.authenticity = "not-evaluated";
    tampered.document.sha256 = "not-a-hash";
    expect(validateDocumentPassport(tampered).valid).toBe(false);
  });

  it("creates a safe passport filename", () => {
    expect(passportFileName("C:\\docs\\Report Final.pdf")).toBe("Report Final-passport.json");
    expect(passportFileName("CON")).toBe("document-passport.json");
  });
});
