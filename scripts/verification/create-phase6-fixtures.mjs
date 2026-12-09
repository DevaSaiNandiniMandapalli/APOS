#!/usr/bin/env node
/**
 * Create the deterministic Phase 6 browser/API fixtures.
 *
 * - phase6-form.pdf: one-page AcroForm with a text field and checkbox.
 * - phase6-damaged-xref.pdf: valid PDF with an invalid startxref pointer.
 *
 * The signing certificate and scanned OCR fixture are created by
 * create-phase6-cert.py.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { PDFDocument, StandardFonts } = require("pdf-lib");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
mkdirSync(FIXTURES, { recursive: true });

async function createForm() {
  const document = await PDFDocument.create();
  const page = document.addPage([595, 842]);
  const font = await document.embedFont(StandardFonts.Helvetica);
  page.drawText("APOS Phase 6 Form Fixture", { x: 50, y: 780, size: 18, font });
  page.drawText("Name:", { x: 50, y: 730, size: 12, font });
  const form = document.getForm();
  const name = form.createTextField("name");
  name.setText("Alice Example");
  name.addToPage(page, { x: 110, y: 715, width: 240, height: 26 });
  const agree = form.createCheckBox("agree");
  agree.addToPage(page, { x: 50, y: 670, width: 18, height: 18 });
  agree.check();
  page.drawText("I agree to the APOS terms.", { x: 78, y: 672, size: 11, font });
  form.updateFieldAppearances(font);
  writeFileSync(
    path.join(FIXTURES, "phase6-form.pdf"),
    await document.save(),
  );
}

function createDamaged() {
  const source = readFileSync(path.join(FIXTURES, "phase4-report.pdf"));
  let text = source.toString("latin1");
  text = text.replace(/startxref\s+\d+/, "startxref 999999");
  writeFileSync(
    path.join(FIXTURES, "phase6-damaged-xref.pdf"),
    Buffer.from(text, "latin1"),
  );
  writeFileSync(
    path.join(FIXTURES, "phase6-unrecoverable.pdf"),
    Buffer.from("%PDF-1.7\nthis is not a valid PDF object graph\n%%EOF\n", "latin1"),
  );
}

if (!existsSync(path.join(FIXTURES, "phase4-report.pdf"))) {
  throw new Error("Run create-phase4-fixtures.mjs before Phase 6 fixtures.");
}
await createForm();
createDamaged();
console.log("Phase 6 form and damaged fixtures written to", FIXTURES);
