// Copies the PDF.js runtime assets (standard fonts, CMaps, wasm decoders)
// from node_modules into public/pdfjs so pdfjs can fetch them at runtime.
// Run automatically before build/dev (see package.json "prebuild"/"predev").
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pdfjsDist = path.dirname(require.resolve("pdfjs-dist/package.json"));
const target = path.resolve("public/pdfjs");

mkdirSync(target, { recursive: true });
for (const dir of ["standard_fonts", "cmaps", "wasm"]) {
  const from = path.join(pdfjsDist, dir);
  if (!existsSync(from)) {
    throw new Error(`pdfjs-dist asset directory missing: ${from}`);
  }
  rmSync(path.join(target, dir), { recursive: true, force: true });
  cpSync(from, path.join(target, dir), { recursive: true });
}
console.log("pdfjs assets copied to public/pdfjs");
