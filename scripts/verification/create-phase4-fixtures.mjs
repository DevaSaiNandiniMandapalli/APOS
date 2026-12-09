#!/usr/bin/env node
/**
 * Generate the Phase 4 conversion corpus with real PDF structures.
 *
 * These fixtures are deliberately generated (not copied from an upstream
 * project) so tests can assert known page counts, table cells, text, images and
 * page orientations. Run from the repository root:
 *
 *   node scripts/verification/create-phase4-fixtures.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const require = createRequire(import.meta.url);
const pdfMake = require("pdfmake");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
mkdirSync(FIXTURES, { recursive: true });

const ROBOTO = path.join(ROOT, "node_modules", "pdfmake", "build", "fonts", "Roboto");
pdfMake.setFonts({
  Roboto: {
    normal: path.join(ROBOTO, "Roboto-Regular.ttf"),
    bold: path.join(ROBOTO, "Roboto-Medium.ttf"),
    italics: path.join(ROBOTO, "Roboto-Italic.ttf"),
    bolditalics: path.join(ROBOTO, "Roboto-MediumItalic.ttf"),
  },
});
pdfMake.setUrlAccessPolicy(() => false);
pdfMake.setLocalAccessPolicy((candidate) => candidate.startsWith(ROBOTO));

const A4 = [595.28, 841.89];
const LETTER = [612, 792];
const LANDSCAPE = [841.89, 595.28];

function drawLines(page, x, y, widths, rowHeight, rows) {
  const totalWidth = widths.reduce((sum, width) => sum + width, 0);
  const totalHeight = rowHeight * rows;
  for (let row = 0; row <= rows; row += 1) {
    page.drawLine({
      start: { x, y: y - row * rowHeight },
      end: { x: x + totalWidth, y: y - row * rowHeight },
      thickness: 0.7,
      color: rgb(0.65, 0.65, 0.65),
    });
  }
  let currentX = x;
  for (const width of [0, ...widths]) {
    currentX += width;
    page.drawLine({
      start: { x: currentX, y },
      end: { x: currentX, y: y - totalHeight },
      thickness: 0.7,
      color: rgb(0.65, 0.65, 0.65),
    });
  }
}

async function addTable(page, font, bold, x, top, widths, rows, rowHeight = 24) {
  drawLines(page, x, top, widths, rowHeight, rows.length);
  let y = top - rowHeight + 7;
  rows.forEach((row, rowIndex) => {
    let cellX = x + 5;
    row.forEach((cell, columnIndex) => {
      page.drawText(String(cell), {
        x: cellX,
        y,
        size: 9,
        font: rowIndex === 0 ? bold : font,
        color: rgb(0.12, 0.12, 0.12),
        maxWidth: widths[columnIndex] - 10,
      });
      cellX += widths[columnIndex];
    });
    y -= rowHeight;
  });
  return top - rowHeight * rows.length;
}

function newDoc() {
  return PDFDocument.create();
}

async function tableFixture() {
  const doc = await newDoc();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage(A4);
  page.drawText("APOS Phase 4 Table Fixture", {
    x: 48,
    y: 790,
    size: 18,
    font: bold,
    color: rgb(0.71, 0.14, 0.09),
  });
  page.drawText("Digitally generated ruled table with numbers and currencies.", {
    x: 48,
    y: 770,
    size: 10,
    font,
  });
  const rows = [
    ["Region", "Units", "Revenue", "Margin %", "Reference"],
    ["North", "120", "$1,240.50", "18.5%", "00123"],
    ["South", "98", "$980.00", "16.0%", "00124"],
    ["East", "143", "$1,563.25", "21.2%", "00125"],
    ["West", "87", "$845.75", "14.8%", "00126"],
  ];
  const bottom = await addTable(page, font, bold, 48, 730, [110, 70, 110, 90, 90], rows);
  page.drawText("Table 1 · Regional performance", {
    x: 48,
    y: bottom - 24,
    size: 10,
    font,
    color: rgb(0.35, 0.35, 0.35),
  });

  const page2 = doc.addPage(LETTER);
  page2.drawText("Second page table", {
    x: 48,
    y: 742,
    size: 16,
    font: bold,
  });
  await addTable(
    page2,
    font,
    bold,
    48,
    710,
    [120, 90, 90],
    [
      ["Product", "Qty", "Price"],
      ["Alpha", "4", "$40.00"],
      ["Beta", "9", "$76.50"],
      ["Gamma", "2", "$19.99"],
    ],
  );
  writeFileSync(path.join(FIXTURES, "phase4-table.pdf"), await doc.save());
}

async function reportFixture() {
  const doc = await newDoc();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const png = await doc.embedPng(readFileSync(path.join(FIXTURES, "sample.png")));

  const page = doc.addPage(A4);
  page.drawText("APOS Quarterly Report", {
    x: 48,
    y: 786,
    size: 25,
    font: bold,
    color: rgb(0.71, 0.14, 0.09),
  });
  page.drawText("Prepared for conversion testing · 22 November 2026", {
    x: 48,
    y: 764,
    size: 10,
    font: italic,
    color: rgb(0.35, 0.35, 0.35),
  });
  page.drawText("Summary", { x: 48, y: 730, size: 16, font: bold });
  const paragraph =
    "APOS converts documents locally. This paragraph is real selectable text, " +
    "not a rendered page image. The paragraph should be reconstructed as editable " +
    "Word text and separate editable PowerPoint text boxes.";
  page.drawText(paragraph, {
    x: 48,
    y: 707,
    size: 10.5,
    font,
    lineHeight: 15,
    maxWidth: 490,
  });
  page.drawText("Embedded image", { x: 48, y: 640, size: 13, font: bold });
  page.drawImage(png, { x: 48, y: 420, width: 260, height: 195 });
  page.drawText("Figure 1 · APOS test image", {
    x: 48,
    y: 405,
    size: 9,
    font: italic,
  });
  await addTable(
    page,
    font,
    bold,
    48,
    370,
    [150, 80, 100, 100],
    [
      ["Metric", "Value", "Change", "Status"],
      ["Documents", "1,248", "+12.4%", "On track"],
      ["Local jobs", "986", "+8.1%", "On track"],
      ["Failures", "3", "-0.4%", "Review"],
    ],
    22,
  );

  const page2 = doc.addPage(A4);
  page2.drawText("Two-column notes", {
    x: 48,
    y: 790,
    size: 18,
    font: bold,
    color: rgb(0.71, 0.14, 0.09),
  });
  const left = [
    "Left column",
    "Local processing keeps",
    "documents inside the",
    "browser or the local",
    "APOS service. No cloud",
    "conversion API is used.",
  ];
  const right = [
    "Right column",
    "Editable outputs preserve",
    "text and table cells.",
    "Scanned pages require",
    "OCR and are reported as",
    "a limitation, not hidden.",
  ];
  left.forEach((line, index) => {
    page2.drawText(line, {
      x: 48,
      y: 745 - index * 17,
      size: index === 0 ? 13 : 10,
      font: index === 0 ? bold : font,
    });
  });
  right.forEach((line, index) => {
    page2.drawText(line, {
      x: 310,
      y: 745 - index * 17,
      size: index === 0 ? 13 : 10,
      font: index === 0 ? bold : font,
    });
  });
  page2.drawText("Landscape appendix", {
    x: 48,
    y: 600,
    size: 14,
    font: bold,
  });

  const page3 = doc.addPage(LANDSCAPE);
  page3.drawText("Landscape Appendix", {
    x: 42,
    y: 550,
    size: 22,
    font: bold,
    color: rgb(0.71, 0.14, 0.09),
  });
  page3.drawText(
    "This page uses a landscape MediaBox so conversion tests can verify mixed page sizes.",
    { x: 42, y: 515, size: 11, font, maxWidth: 740, lineHeight: 16 },
  );
  await addTable(
    page3,
    font,
    bold,
    42,
    470,
    [160, 90, 110, 110],
    [
      ["Orientation", "Width", "Height", "Pages"],
      ["Portrait", "595 pt", "842 pt", "2"],
      ["Landscape", "842 pt", "595 pt", "1"],
    ],
    24,
  );

  writeFileSync(path.join(FIXTURES, "phase4-report.pdf"), await doc.save());
}

async function unicodeFixture() {
  const buffer = await pdfMake
    .createPdf({
      pageSize: "A4",
      pageMargins: [48, 56, 48, 56],
      defaultStyle: {
        font: "Roboto",
        fontSize: 11,
        color: "#222222",
        lineHeight: 1.35,
      },
      info: {
        title: "APOS Unicode fixture",
        author: "APOS QA",
      },
      content: [
        {
          text: "Unicode and typography",
          fontSize: 20,
          bold: true,
          color: "#B42318",
          marginBottom: 16,
        },
        "Café naïve résumé — déjà vu.",
        "Currency: €25.00, £18.50, ¥2,400.",
        "Punctuation: “quoted text”, ‘single’, and an ellipsis…",
        "Names: Renée Müller, José Álvarez, Søren Kierkegaard.",
        "Greek: Ελληνικά — Καλημέρα κόσμε.",
        "Cyrillic: Кириллица — Привет, мир.",
        "Symbols: ± 12%, × 3, ÷ 4, ° 45, ½, © APOS.",
        {
          text: "This text must survive PDF-to-Word extraction.",
          marginTop: 18,
        },
      ],
    })
    .getBuffer();
  writeFileSync(path.join(FIXTURES, "phase4-unicode.pdf"), buffer);
}

async function scannedFixture() {
  const doc = await newDoc();
  const png = await doc.embedPng(readFileSync(path.join(FIXTURES, "sample.png")));
  const page = doc.addPage(A4);
  page.drawImage(png, { x: 47, y: 221, width: 500, height: 375 });
  writeFileSync(path.join(FIXTURES, "phase4-scanned.pdf"), await doc.save());
}

async function mixedFixture() {
  const doc = await newDoc();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.addPage([400, 600]).drawText("Portrait 400 × 600", {
    x: 32,
    y: 550,
    size: 16,
    font: bold,
  });
  doc.addPage([700, 400]).drawText("Landscape 700 × 400", {
    x: 32,
    y: 350,
    size: 16,
    font: bold,
  });
  doc.addPage([300, 500]).drawText("Portrait 300 × 500", {
    x: 24,
    y: 450,
    size: 14,
    font,
  });
  writeFileSync(path.join(FIXTURES, "phase4-mixed.pdf"), await doc.save());
}

async function malformedFixture() {
  writeFileSync(
    path.join(FIXTURES, "phase4-malformed.pdf"),
    "%PDF-1.7\nThis is not a valid PDF page tree.\n%%EOF\n",
  );
}

await tableFixture();
await reportFixture();
await unicodeFixture();
await scannedFixture();
await mixedFixture();
await malformedFixture();
console.log(`Phase 4 fixtures written to ${FIXTURES}`);
