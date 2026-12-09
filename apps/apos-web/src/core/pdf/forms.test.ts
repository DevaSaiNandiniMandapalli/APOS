import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PDFDocument, PDFRef } from "pdf-lib";
import {
  createPdfForm,
  editPdfForm,
  fillPdfForm,
  inspectPdfFormBytes,
} from "./forms";

const FIXTURES = fileURLToPath(new URL("../../../../../.apos/fixtures/", import.meta.url));
const formBytes = () => new Uint8Array(readFileSync(`${FIXTURES}p1_3-form-all.pdf`));
const noFormBytes = () => new Uint8Array(readFileSync(`${FIXTURES}p1_3-no-form.pdf`));
const unsupportedBytes = () => new Uint8Array(readFileSync(`${FIXTURES}p1_3-unsupported.pdf`));
const xfaBytes = () => new Uint8Array(readFileSync(`${FIXTURES}p1_3-xfa.pdf`));
const encryptedBytes = () => new Uint8Array(readFileSync(`${FIXTURES}phase7-encrypted.pdf`));
const malformedBytes = () => new Uint8Array(readFileSync(`${FIXTURES}phase4-malformed.pdf`));

async function fieldValues(bytes: Uint8Array): Promise<Record<string, unknown>> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const form = document.getForm();
  const values: Record<string, unknown> = {};
  for (const field of form.getFields()) {
    const name = field.getName();
    if (field.constructor.name === "PDFTextField") {
      values[name] = (field as unknown as { getText(): string | undefined }).getText() ?? "";
    } else if (field.constructor.name === "PDFCheckBox") {
      values[name] = (field as unknown as { isChecked(): boolean }).isChecked();
    } else if (field.constructor.name === "PDFRadioGroup") {
      values[name] = (field as unknown as { getSelected(): string | undefined }).getSelected() ?? "";
    } else if (field.constructor.name === "PDFDropdown") {
      values[name] = (field as unknown as { getSelected(): string[] }).getSelected()[0] ?? "";
    }
  }
  return values;
}

describe("inspectPdfFormBytes", () => {
  it("detects text, checkbox, radio and dropdown fields", async () => {
    const inspection = await inspectPdfFormBytes(formBytes());
    expect(inspection.pageCount).toBe(2);
    expect(inspection.hasForm).toBe(true);
    expect(inspection.hasXFA).toBe(false);
    expect(inspection.supportedCount).toBe(6);
    expect(inspection.unsupportedCount).toBe(0);

    const byName = new Map(inspection.fields.map((field) => [field.name, field]));
    expect(byName.get("fullName")).toMatchObject({
      kind: "text",
      value: "Alice Example",
      required: true,
      pageNumbers: [1],
    });
    expect(byName.get("agree")).toMatchObject({ kind: "checkbox", value: false, required: true });
    expect(byName.get("plan")).toMatchObject({
      kind: "radio",
      value: "Basic",
      required: true,
      options: ["Basic", "Pro", "Enterprise"],
    });
    expect(byName.get("country")).toMatchObject({
      kind: "dropdown",
      value: "India",
      required: true,
      options: ["United States", "India", "United Kingdom", "Germany"],
    });
    expect(byName.get("comments")?.pageNumbers).toEqual([2]);
  });

  it("reports a PDF with no form fields", async () => {
    const inspection = await inspectPdfFormBytes(noFormBytes());
    expect(inspection.hasForm).toBe(false);
    expect(inspection.fields).toHaveLength(0);
  });

  it("detects XFA without claiming support", async () => {
    const inspection = await inspectPdfFormBytes(xfaBytes());
    expect(inspection.hasXFA).toBe(true);
    expect(inspection.fields).toHaveLength(0);
    await expect(
      fillPdfForm({ name: "xfa.pdf", bytes: xfaBytes() }, {}),
    ).rejects.toMatchObject({ code: "invalid-options" });
  });

  it("reports unsupported list-box and button fields without treating them as editable", async () => {
    const inspection = await inspectPdfFormBytes(unsupportedBytes());
    expect(inspection.supportedCount).toBe(1);
    expect(inspection.unsupportedCount).toBe(2);
    const byName = new Map(inspection.fields.map((field) => [field.name, field]));
    expect(byName.get("note")).toMatchObject({ kind: "text", supported: true });
    expect(byName.get("interests")).toMatchObject({
      kind: "option-list",
      supported: false,
      value: ["Design"],
    });
    expect(byName.get("resetButton")).toMatchObject({
      kind: "button",
      supported: false,
    });
  });

  it("rejects encrypted and malformed PDFs without inventing fields", async () => {
    await expect(inspectPdfFormBytes(encryptedBytes())).rejects.toMatchObject({
      code: "encrypted-pdf",
    });
    await expect(inspectPdfFormBytes(malformedBytes())).rejects.toMatchObject({
      code: "invalid-pdf",
    });
  });
});

describe("fillPdfForm", () => {
  it("fills all supported fields and preserves them after reopening", async () => {
    const source = formBytes();
    const before = source.slice();
    const result = await fillPdfForm(
      { name: "form.pdf", bytes: source },
      {
        fullName: "Bob Example",
        email: "bob@example.com",
        agree: true,
        plan: "Pro",
        country: "Germany",
        comments: "Line one\nLine two",
      },
    );
    expect(source).toEqual(before);
    const bytes = result.files[0].bytes;
    expect(result.files[0].name).toBe("form-filled.pdf");
    expect(result.summary?.filledCount).toBe(6);

    const verified = await PDFDocument.load(bytes);
    expect(verified.getPageCount()).toBe(2);
    expect(await fieldValues(bytes)).toMatchObject({
      fullName: "Bob Example",
      email: "bob@example.com",
      agree: true,
      plan: "Pro",
      country: "Germany",
      comments: "Line one\nLine two",
    });
  });

  it("rejects missing required fields and invalid options", async () => {
    await expect(
      fillPdfForm(
        { name: "form.pdf", bytes: formBytes() },
        { fullName: "", agree: false, plan: "Basic", country: "India" },
      ),
    ).rejects.toMatchObject({ code: "invalid-options" });

    await expect(
      fillPdfForm(
        { name: "form.pdf", bytes: formBytes() },
        { fullName: "Bob", agree: true, plan: "Unknown", country: "India" },
      ),
    ).rejects.toMatchObject({ code: "invalid-options" });
  });

  it("rejects a PDF with no form fields", async () => {
    await expect(
      fillPdfForm({ name: "none.pdf", bytes: noFormBytes() }, {}),
    ).rejects.toMatchObject({ code: "no-pages" });
  });

  it("preserves unsupported list-box and button fields while filling a text field", async () => {
    const result = await fillPdfForm(
      { name: "unsupported.pdf", bytes: unsupportedBytes() },
      { note: "Updated note" },
    );
    const bytes = result.files[0].bytes;
    const verified = await PDFDocument.load(bytes);
    const form = verified.getForm();
    expect(form.getFields()).toHaveLength(3);
    expect(form.getTextField("note").getText()).toBe("Updated note");
    expect(form.getFieldMaybe("interests")).toBeDefined();
    expect(form.getFieldMaybe("resetButton")).toBeDefined();
    expect(result.summary?.filledCount).toBe(1);
  });
});

describe("editPdfForm", () => {
  it("renames a top-level field, updates properties and removes a field", async () => {
    const result = await editPdfForm(
      { name: "form.pdf", bytes: formBytes() },
      [
        {
          name: "fullName",
          newName: "applicantName",
          value: "Carol Example",
          required: false,
          readOnly: true,
        },
        { name: "comments", remove: true },
      ],
    );
    const bytes = result.files[0].bytes;
    const verified = await PDFDocument.load(bytes);
    const form = verified.getForm();
    expect(form.getFieldMaybe("fullName")).toBeUndefined();
    expect(form.getFieldMaybe("comments")).toBeUndefined();
    const renamed = form.getTextField("applicantName");
    expect(renamed.getText()).toBe("Carol Example");
    expect(renamed.isReadOnly()).toBe(true);
    expect(renamed.isRequired()).toBe(false);
    expect(form.getFieldMaybe("email")).toBeDefined();
    expect(form.getFieldMaybe("agree")).toBeDefined();
    expect(result.summary?.removedCount).toBe(1);

    const pages = verified.getPages();
    expect(pages[0].node.Annots()?.size()).toBe(7);
    expect(pages[1].node.Annots()?.size() ?? 0).toBe(0);
    for (const page of pages) {
      const annotations = page.node.Annots();
      if (!annotations) continue;
      for (let index = 0; index < annotations.size(); index += 1) {
        const item = annotations.get(index);
        if (item instanceof PDFRef) {
          expect(verified.context.lookup(item)).toBeDefined();
        }
      }
    }
  });

  it("rejects renaming a nested or duplicate field", async () => {
    await expect(
      editPdfForm(
        { name: "form.pdf", bytes: formBytes() },
        [{ name: "fullName", newName: "email" }],
      ),
    ).rejects.toMatchObject({ code: "invalid-options" });
  });

  it("preserves unsupported list-box and button fields during an edit", async () => {
    const result = await editPdfForm(
      { name: "unsupported.pdf", bytes: unsupportedBytes() },
      [{ name: "note", newName: "comment", value: "Edited safely", required: true }],
    );
    const verified = await PDFDocument.load(result.files[0].bytes);
    const form = verified.getForm();
    expect(form.getFieldMaybe("note")).toBeUndefined();
    expect(form.getTextField("comment").getText()).toBe("Edited safely");
    expect(form.getFieldMaybe("interests")).toBeDefined();
    expect(form.getFieldMaybe("resetButton")).toBeDefined();
    expect(result.summary?.unsupportedPreserved).toBe(2);
  });
});

describe("createPdfForm", () => {
  it("creates real text, checkbox, radio and dropdown fields on a blank PDF", async () => {
    const result = await createPdfForm(null, [
      {
        type: "text",
        name: "customerName",
        pageNumber: 1,
        x: 50,
        y: 700,
        width: 260,
        height: 26,
        required: true,
        defaultValue: "Dana",
      },
      {
        type: "checkbox",
        name: "consent",
        pageNumber: 1,
        x: 50,
        y: 650,
        width: 20,
        height: 20,
        required: true,
        defaultValue: true,
      },
      {
        type: "radio",
        name: "tier",
        pageNumber: 1,
        x: 50,
        y: 580,
        width: 18,
        height: 18,
        required: true,
        options: ["Basic", "Pro", "Enterprise"],
        defaultValue: "Pro",
      },
      {
        type: "dropdown",
        name: "country",
        pageNumber: 1,
        x: 50,
        y: 500,
        width: 220,
        height: 26,
        required: true,
        options: ["India", "United States", "Germany"],
        defaultValue: "India",
      },
    ]);
    const bytes = result.files[0].bytes;
    const verified = await PDFDocument.load(bytes);
    expect(verified.getPageCount()).toBe(1);
    const form = verified.getForm();
    expect(form.getFields()).toHaveLength(4);
    expect(form.getTextField("customerName").getText()).toBe("Dana");
    expect(form.getCheckBox("consent").isChecked()).toBe(true);
    expect(form.getRadioGroup("tier").getSelected()).toBe("Pro");
    expect(form.getDropdown("country").getSelected()).toEqual(["India"]);
    expect(result.files[0].name).toBe("apos-form-created-form.pdf");
  });

  it("adds fields to an existing PDF and preserves its page count", async () => {
    const result = await createPdfForm(
      { name: "no-form.pdf", bytes: noFormBytes() },
      [
        {
          type: "text",
          name: "notes",
          pageNumber: 1,
          x: 50,
          y: 100,
          width: 300,
          height: 30,
          required: false,
        },
      ],
    );
    const verified = await PDFDocument.load(result.files[0].bytes);
    expect(verified.getPageCount()).toBe(1);
    expect(verified.getForm().getFieldMaybe("notes")).toBeDefined();
  });

  it("adds fields to an existing form and preserves unsupported fields", async () => {
    const result = await createPdfForm(
      { name: "unsupported.pdf", bytes: unsupportedBytes() },
      [
        {
          type: "text",
          name: "addedField",
          pageNumber: 1,
          x: 350,
          y: 700,
          width: 180,
          height: 26,
          required: false,
          defaultValue: "Added",
        },
      ],
    );
    const verified = await PDFDocument.load(result.files[0].bytes);
    const form = verified.getForm();
    expect(form.getFields()).toHaveLength(4);
    expect(form.getTextField("addedField").getText()).toBe("Added");
    expect(form.getFieldMaybe("interests")).toBeDefined();
    expect(form.getFieldMaybe("resetButton")).toBeDefined();
  });

  it("rejects duplicate/out-of-bounds/invalid drafts", async () => {
    const base = {
      type: "text" as const,
      name: "name",
      pageNumber: 1,
      x: 50,
      y: 50,
      width: 200,
      height: 24,
      required: false,
    };
    await expect(createPdfForm(null, [base, { ...base }])).rejects.toMatchObject({
      code: "invalid-options",
    });
    await expect(
      createPdfForm(null, [{ ...base, x: 590, width: 100 }]),
    ).rejects.toMatchObject({ code: "invalid-options" });
    await expect(
      createPdfForm(null, [
        { ...base, type: "radio", name: "radio", options: ["only-one"] },
      ]),
    ).rejects.toMatchObject({ code: "invalid-options" });
  });
});
