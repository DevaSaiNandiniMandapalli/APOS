/**
 * APOS studio catalogue.
 *
 * The 15 studios are the permanent APOS product structure. Tool counts here
 * must always match the tool directory in `tools.ts` - the workspace derives
 * every count from data instead of hard-coding numbers.
 */

export type StudioId =
  | "pdf-essentials"
  | "pdf-conversion"
  | "pdf-editor"
  | "pdf-organizer"
  | "pdf-security"
  | "pdf-repair"
  | "image-studio"
  | "ocr-scanning"
  | "document-studio"
  | "spreadsheet-studio"
  | "presentation-studio"
  | "ai-studio"
  | "automation-studio"
  | "utility-studio"
  | "developer-studio";

export interface Studio {
  id: StudioId;
  number: number;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  accent: "red" | "neutral";
}

export const studios: Studio[] = [
  {
    id: "pdf-essentials",
    number: 1,
    name: "PDF Essentials",
    tagline: "Everyday PDF operations",
    description:
      "The core operations most documents need: combine, divide, shrink, rotate and pull pages out of a PDF.",
    icon: "FileText",
    accent: "red",
  },
  {
    id: "pdf-conversion",
    number: 2,
    name: "PDF Conversion",
    tagline: "Between PDF and everything else",
    description:
      "Convert PDFs to Office, image and text formats, and bring Office documents and images back into PDF.",
    icon: "ArrowLeftRight",
    accent: "neutral",
  },
  {
    id: "pdf-editor",
    number: 3,
    name: "PDF Editor",
    tagline: "Change what the page says",
    description:
      "Edit text and objects, stamp watermarks, and add page numbers without leaving the workspace.",
    icon: "PenLine",
    accent: "red",
  },
  {
    id: "pdf-organizer",
    number: 4,
    name: "PDF Organizer & Layout",
    tagline: "Control page order and geometry",
    description:
      "Reorder, crop, impose and lay out pages for print, booklets and multi-up handouts.",
    icon: "LayoutGrid",
    accent: "neutral",
  },
  {
    id: "pdf-security",
    number: 5,
    name: "PDF Security & Signature",
    tagline: "Protect and authorize",
    description:
      "Apply password protection, remove known passwords from your own files, and place signatures.",
    icon: "ShieldCheck",
    accent: "red",
  },
  {
    id: "pdf-repair",
    number: 6,
    name: "PDF Repair & Optimization",
    tagline: "Recover and slim down",
    description:
      "Repair structurally damaged PDFs, reduce file size, and flatten interactive content into the page.",
    icon: "Wrench",
    accent: "neutral",
  },
  {
    id: "image-studio",
    number: 7,
    name: "Image Studio",
    tagline: "Prepare images for documents",
    description:
      "Convert, compress and resize images before they become part of a document or a PDF.",
    icon: "Image",
    accent: "red",
  },
  {
    id: "ocr-scanning",
    number: 8,
    name: "OCR & Scanning Studio",
    tagline: "Make scans searchable",
    description:
      "Recognize text in scanned pages and images so the content becomes selectable and searchable.",
    icon: "ScanText",
    accent: "neutral",
  },
  {
    id: "document-studio",
    number: 9,
    name: "Document Studio",
    tagline: "Author and convert text documents",
    description:
      "Turn Word, Markdown and plain text into clean PDFs, and extract document text back out.",
    icon: "FileType2",
    accent: "red",
  },
  {
    id: "spreadsheet-studio",
    number: 10,
    name: "Spreadsheet Studio",
    tagline: "Tables into documents",
    description:
      "Render spreadsheets and CSV data as paginated PDFs with predictable column behaviour.",
    icon: "Table2",
    accent: "neutral",
  },
  {
    id: "presentation-studio",
    number: 11,
    name: "Presentation Studio",
    tagline: "Slides into documents",
    description:
      "Convert slide decks to PDF handouts while preserving layout and speaker-visible content.",
    icon: "Presentation",
    accent: "red",
  },
  {
    id: "ai-studio",
    number: 12,
    name: "AI Studio",
    tagline: "Assistive document intelligence",
    description:
      "Optional, explicitly triggered document assistance. No document content leaves the machine without a clear action.",
    icon: "Sparkles",
    accent: "neutral",
  },
  {
    id: "automation-studio",
    number: 13,
    name: "Automation Studio",
    tagline: "Repeatable pipelines",
    description:
      "Batch conversion and multi-step workflows that run the same operations across many files.",
    icon: "Workflow",
    accent: "red",
  },
  {
    id: "utility-studio",
    number: 14,
    name: "Utility Studio",
    tagline: "Inspect and compare",
    description:
      "Metadata, verification, comparison and counting helpers for documents you need to trust.",
    icon: "Settings2",
    accent: "neutral",
  },
  {
    id: "developer-studio",
    number: 15,
    name: "Developer Studio",
    tagline: "Structured output and tooling",
    description:
      "Structured PDF output, low-level inspection and API tooling for integration work.",
    icon: "Code2",
    accent: "red",
  },
];

export const studioById = new Map(studios.map((studio) => [studio.id, studio]));
