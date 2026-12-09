#!/usr/bin/env node
/**
 * Generate Phase 5 editor fixtures with known rotations and page sizes.
 * Run: node scripts/verification/create-phase5-fixtures.mjs
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
mkdirSync(FIXTURES, { recursive: true });

const document = await PDFDocument.create();
const font = await document.embedFont(StandardFonts.Helvetica);
const bold = await document.embedFont(StandardFonts.HelveticaBold);

const pages = [
  { size: [400, 600], rotation: 90, label: "Rotated 90 page" },
  { size: [600, 400], rotation: 180, label: "Rotated 180 page" },
  { size: [300, 500], rotation: 270, label: "Rotated 270 page" },
];

for (const item of pages) {
  const page = document.addPage(item.size);
  page.setRotation(degrees(item.rotation));
  page.drawText(item.label, {
    x: 28,
    y: item.size[1] - 48,
    size: 16,
    font: bold,
    color: rgb(0.71, 0.14, 0.09),
  });
  page.drawText(
    "APOS Phase 5 rotation fixture. Crop and overlay positions must respect page rotation.",
    { x: 28, y: item.size[1] - 76, size: 9.5, font, maxWidth: item.size[0] - 56, lineHeight: 14 },
  );
}

writeFileSync(path.join(FIXTURES, "phase5-rotated.pdf"), await document.save());

const long = await PDFDocument.create();
for (let index = 0; index < 20; index += 1) {
  const page = long.addPage([400, 600]);
  page.drawText(`Phase 5 long fixture page ${index + 1}`, {
    x: 32,
    y: 520,
    size: 16,
    font: bold,
  });
  page.drawText(`This is output source page ${index + 1}.`, {
    x: 32,
    y: 490,
    size: 10,
    font,
  });
}
writeFileSync(path.join(FIXTURES, "phase5-long.pdf"), await long.save());
console.log(`Phase 5 fixtures written to ${FIXTURES}`);
