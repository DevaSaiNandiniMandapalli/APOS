/**
 * Shared pdfmake bootstrap for APOS renderers. The Roboto virtual file
 * system ships with the bundle; no fonts are ever fetched from the network.
 */
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import courierFonts from "pdfmake/build/standard-fonts/Courier";

let ready = false;

export function ensurePdfMakeFonts(): void {
  if (ready) return;
  pdfMake.addVirtualFileSystem(pdfFonts);
  pdfMake.addFontContainer(
    courierFonts as unknown as Parameters<typeof pdfMake.addFontContainer>[0],
  );
  ready = true;
}

export { pdfMake };
