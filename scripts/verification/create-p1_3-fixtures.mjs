#!/usr/bin/env node
/**
 * Create deterministic P1.3 PDF form fixtures.
 *
 * - p1_3-form-all.pdf: two-page AcroForm with text, checkbox, radio and dropdown.
 * - p1_3-no-form.pdf: text-only PDF with no form.
 * - p1_3-unsupported.pdf: text field plus unsupported list-box and push-button fields.
 * - p1_3-xfa.pdf: an explicit /XFA marker without supported AcroForm fields.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
} from "pdf-lib";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
mkdirSync(FIXTURES, { recursive: true });

const font = (document) => document.embedFont(StandardFonts.Helvetica);

async function makeForm() {
  const document = await PDFDocument.create();
  const helvetica = await font(document);
  const page1 = document.addPage([595, 842]);
  const page2 = document.addPage([595, 842]);
  page1.drawText("APOS P1.3 Forms Fixture", { x: 50, y: 790, size: 18, font: helvetica });
  page1.drawText("Full name", { x: 50, y: 730, size: 11, font: helvetica });
  page1.drawText("Email", { x: 50, y: 680, size: 11, font: helvetica });
  page1.drawText("I agree", { x: 80, y: 630, size: 11, font: helvetica });
  page1.drawText("Plan", { x: 50, y: 580, size: 11, font: helvetica });
  page1.drawText("Country", { x: 50, y: 480, size: 11, font: helvetica });
  page2.drawText("Comments (page 2)", { x: 50, y: 760, size: 11, font: helvetica });

  const form = document.getForm();
  const name = form.createTextField("fullName");
  name.setText("Alice Example");
  name.enableRequired();
  name.addToPage(page1, { x: 130, y: 714, width: 300, height: 26 });

  const email = form.createTextField("email");
  email.setMaxLength(120);
  email.addToPage(page1, { x: 130, y: 664, width: 300, height: 26 });

  const agree = form.createCheckBox("agree");
  agree.enableRequired();
  agree.addToPage(page1, { x: 50, y: 620, width: 20, height: 20 });

  const plan = form.createRadioGroup("plan");
  plan.addOptionToPage("Basic", page1, { x: 120, y: 570, width: 18, height: 18 });
  plan.addOptionToPage("Pro", page1, { x: 190, y: 570, width: 18, height: 18 });
  plan.addOptionToPage("Enterprise", page1, { x: 260, y: 570, width: 18, height: 18 });
  plan.select("Basic");
  plan.enableRequired();
  page1.drawText("Basic", { x: 142, y: 575, size: 10, font: helvetica });
  page1.drawText("Pro", { x: 212, y: 575, size: 10, font: helvetica });
  page1.drawText("Enterprise", { x: 282, y: 575, size: 10, font: helvetica });

  const country = form.createDropdown("country");
  country.setOptions(["United States", "India", "United Kingdom", "Germany"]);
  country.select("India");
  country.enableRequired();
  country.addToPage(page1, { x: 130, y: 464, width: 220, height: 26 });

  const comments = form.createTextField("comments");
  comments.enableMultiline();
  comments.addToPage(page2, { x: 50, y: 500, width: 480, height: 200 });

  form.updateFieldAppearances(helvetica);
  writeFileSync(
    path.join(FIXTURES, "p1_3-form-all.pdf"),
    await document.save({ useObjectStreams: true }),
  );
}

async function makeNoForm() {
  const document = await PDFDocument.create();
  const helvetica = await font(document);
  const page = document.addPage([595, 842]);
  page.drawText("APOS P1.3 no-form fixture", { x: 50, y: 760, size: 16, font: helvetica });
  writeFileSync(
    path.join(FIXTURES, "p1_3-no-form.pdf"),
    await document.save({ useObjectStreams: true }),
  );
}

async function makeUnsupported() {
  const document = await PDFDocument.create();
  const helvetica = await font(document);
  const page = document.addPage([595, 842]);
  page.drawText("APOS P1.3 unsupported-field fixture", { x: 50, y: 780, size: 16, font: helvetica });
  const form = document.getForm();

  const note = form.createTextField("note");
  note.setText("Supported text");
  note.addToPage(page, { x: 50, y: 700, width: 280, height: 26, font: helvetica });

  const interests = form.createOptionList("interests");
  interests.setOptions(["Design", "Engineering", "Research"]);
  interests.select("Design");
  interests.addToPage(page, { x: 50, y: 580, width: 180, height: 70, font: helvetica });

  const reset = form.createButton("resetButton");
  reset.addToPage("Reset", page, {
    x: 50,
    y: 520,
    width: 90,
    height: 28,
    font: helvetica,
  });

  form.updateFieldAppearances(helvetica);
  writeFileSync(
    path.join(FIXTURES, "p1_3-unsupported.pdf"),
    await document.save({ useObjectStreams: true }),
  );
}

async function makeXfaMarker() {
  const document = await PDFDocument.create();
  const helvetica = await font(document);
  const page = document.addPage([595, 842]);
  page.drawText("APOS P1.3 XFA marker fixture", { x: 50, y: 760, size: 16, font: helvetica });
  const form = document.getForm();
  form.acroForm.dict.set(PDFName.of("XFA"), PDFString.of("<xfa>unsupported APOS test marker</xfa>"));
  form.updateFieldAppearances(helvetica);
  writeFileSync(
    path.join(FIXTURES, "p1_3-xfa.pdf"),
    // Keep this fixture uncompressed so the raw /XFA marker is visible to the
    // best-effort browser preflight detector before pdf-lib removes XFA.
    await document.save({ useObjectStreams: false }),
  );
}

await makeForm();
await makeNoForm();
await makeUnsupported();
await makeXfaMarker();
console.log("P1.3 form fixtures written to", FIXTURES);
