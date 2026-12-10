import type {
  ConversionEngineManifest,
  ConversionTarget,
} from "./conversion-types";

/**
 * Conversion engine registry. A tool is listed here only when the engine is
 * actually implemented. Office to PDF is explicitly conditional: LibreOffice is
 * not bundled and the adapter is disabled in this environment.
 */
export const CONVERSION_ENGINES: Record<
  ConversionTarget,
  ConversionEngineManifest
> = {
  "pdf-to-word": {
    id: "apos-pdf-to-word",
    target: "pdf-to-word",
    name: "PDF to editable Word",
    version: "1.0.0",
    license: "BSD-3-Clause (pypdf) + MIT (pdfplumber, python-docx)",
    mode: "local-service",
    status: "available",
    engine: "pypdf 7.1.1 · pdfplumber 0.11.11 · python-docx 1.2.0",
    inputFormats: ["PDF"],
    outputFormats: ["DOCX"],
    limitations: [
      "Scanned PDFs require OCR.",
      "Reading order and layout are reconstructed approximately.",
      "Complex multi-column formatting may differ from the PDF.",
      "Output is editable DOCX, not page screenshots.",
    ],
    testStatus: "verified",
  },
  "pdf-to-excel": {
    id: "apos-pdf-to-excel",
    target: "pdf-to-excel",
    name: "PDF tables to Excel",
    version: "1.0.0",
    license: "MIT (pdfplumber, openpyxl)",
    mode: "local-service",
    status: "available",
    engine: "pdfplumber 0.11.11 · openpyxl 3.1.5",
    inputFormats: ["PDF"],
    outputFormats: ["XLSX"],
    limitations: [
      "Best on ruled or digitally generated tables.",
      "Merged cells may not be preserved exactly.",
      "If no table is detected, APOS reports that instead of making an empty workbook.",
      "Numeric-looking identifiers are kept as text.",
    ],
    testStatus: "verified",
  },
  "pdf-to-powerpoint": {
    id: "apos-pdf-to-powerpoint",
    target: "pdf-to-powerpoint",
    name: "PDF to editable PowerPoint",
    version: "1.0.0",
    license: "MIT (pdfplumber, python-pptx)",
    mode: "local-service",
    status: "available",
    engine: "pdfplumber 0.11.11 · python-pptx 1.0.2",
    inputFormats: ["PDF"],
    outputFormats: ["PPTX"],
    limitations: [
      "Text and images are editable objects, not full-page screenshots.",
      "Object positioning is approximate.",
      "One slide size is used for a whole deck; mixed page sizes are scaled.",
      "Scanned pages require OCR.",
    ],
    testStatus: "verified",
  },
  "pdf-to-images": {
    id: "apos-pdf-to-images",
    target: "pdf-to-images",
    name: "PDF to PNG/JPEG",
    version: "1.0.0",
    license: "Apache-2.0 (PDF.js) + MIT (fflate)",
    mode: "browser",
    status: "available",
    engine: "PDF.js 6.5.438 · Canvas · fflate 0.8.3",
    inputFormats: ["PDF"],
    outputFormats: ["PNG", "JPEG", "ZIP"],
    limitations: [
      "Maximum 100 pages per export.",
      "Resolution is capped to keep canvas memory bounded.",
      "Password-protected PDFs are rejected.",
      "The PDF stays in this browser tab.",
    ],
    testStatus: "verified",
  },
  "images-to-pdf": {
    id: "apos-images-to-pdf",
    target: "images-to-pdf",
    name: "Images to PDF",
    version: "1.0.0",
    license: "MIT (pdf-lib)",
    mode: "browser",
    status: "available",
    engine: "pdf-lib 1.17.1 · Canvas",
    inputFormats: ["PNG", "JPEG", "WebP"],
    outputFormats: ["PDF"],
    limitations: [
      "PNG, JPEG and WebP are supported; TIFF and HEIC are not decoded.",
      "Up to 40 images, 25 MB each and 150 MB total.",
      "Images are re-encoded for rotation/quality; the original files are unchanged.",
      "The images stay in this browser tab.",
    ],
    testStatus: "verified",
  },
  "office-to-pdf": {
    id: "apos-office-to-pdf",
    target: "office-to-pdf",
    name: "Office to PDF",
    version: "1.0.0",
    license: "MIT (pdfmake, fflate)",
    mode: "browser",
    status: "available",
    engine: "APOS OOXML parser · pdfmake 0.3.15 · Roboto fonts",
    inputFormats: ["DOCX", "XLSX", "PPTX"],
    outputFormats: ["PDF"],
    limitations: [
      "Content renderer, not a Word-identical layout clone; exact pagination is approximated.",
      "Excel formulas are not calculated; charts, animations and SmartArt are not rendered and reported as warnings.",
      "Legacy DOC, XLS, PPT and OpenDocument ODT/ODS/ODP are rejected with guidance; re-save as DOCX/XLSX/PPTX first.",
      "Output is reopened and validated page-by-page after rendering.",
    ],
    testStatus: "verified",
  },
  "markdown-to-pdf": {
    id: "apos-markdown-to-pdf",
    target: "markdown-to-pdf",
    name: "Markdown to PDF",
    version: "1.0.0",
    license: "MIT (markdown-it, pdfmake, react-markdown, remark-gfm)",
    mode: "browser",
    status: "available",
    engine: "markdown-it 14.x · pdfmake 0.3.15",
    inputFormats: ["MD", "MARKDOWN", "TXT"],
    outputFormats: ["PDF"],
    limitations: [
      "Raw HTML is not executed or rendered.",
      "External images are not loaded; their alt text is shown instead.",
      "Links remain clickable but are not fetched.",
      "Roboto covers Latin, Greek and Cyrillic; some emoji/CJK glyphs may be missing.",
    ],
    testStatus: "verified",
  },
};

export function conversionEngine(target: ConversionTarget): ConversionEngineManifest {
  return CONVERSION_ENGINES[target];
}
