import { unzipSync } from "fflate";
import { ConversionError } from "@/core/conversion/conversion-errors";
import { extractPdfText } from "@/core/document/extract-text";

export interface SummarySegment {
  label: string;
  text: string;
}

export interface SummarySource {
  fileName: string;
  kind: "pdf" | "docx" | "text";
  segments: SummarySegment[];
  characters: number;
  warnings: string[];
}

const MAX_DOCX_BYTES = 10 * 1024 * 1024;
const MAX_DOCX_XML_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_CHARS = 500_000;

function paragraphsFromDocx(xml: string): string[] {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new ConversionError(
      "invalid-docx",
      "The DOCX document XML could not be parsed.",
    );
  }
  const paragraphs = Array.from(document.getElementsByTagName("w:p"));
  return paragraphs
    .map((paragraph) =>
      Array.from(paragraph.getElementsByTagName("w:t"))
        .map((node) => node.textContent ?? "")
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}

async function extractDocx(file: File, signal?: AbortSignal): Promise<SummarySegment[]> {
  if (file.size > MAX_DOCX_BYTES) {
    throw new ConversionError(
      "file-too-large",
      "Summarize Document accepts DOCX files up to 10 MB.",
    );
  }
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) =>
        entry.name === "word/document.xml" &&
        entry.originalSize <= MAX_DOCX_XML_BYTES,
    });
  } catch (cause) {
    throw new ConversionError(
      "invalid-docx",
      "The DOCX package could not be read.",
      cause instanceof Error ? cause.message : String(cause),
    );
  }
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "Summarization was cancelled.");
  }
  const xmlBytes = archive["word/document.xml"];
  if (!xmlBytes) {
    throw new ConversionError(
      "invalid-docx",
      "The DOCX package does not contain word/document.xml, or the document XML is too large.",
    );
  }
  const xml = new TextDecoder("utf-8").decode(xmlBytes);
  const paragraphs = paragraphsFromDocx(xml);
  if (paragraphs.length === 0) {
    throw new ConversionError("empty-document", "The DOCX has no readable paragraphs.");
  }
  return paragraphs.map((text, index) => ({
    label: `Paragraph ${index + 1}`,
    text,
  }));
}

async function extractPdf(file: File, signal?: AbortSignal): Promise<SummarySegment[]> {
  const result = await extractPdfText(
    file,
    { format: "txt", includePageMarkers: true },
    { signal },
  );
  const parts = result.text.split(/--- Page (\d+) ---/g);
  const segments: SummarySegment[] = [];
  for (let index = 1; index < parts.length; index += 2) {
    const page = parts[index];
    const text = (parts[index + 1] ?? "").trim();
    if (text) segments.push({ label: `Page ${page}`, text });
  }
  if (segments.length === 0 && result.text.trim()) {
    segments.push({ label: "Document", text: result.text.trim() });
  }
  return segments;
}

function textSegments(source: string): SummarySegment[] {
  const blocks = source
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (blocks.length === 0) return [];
  return blocks.map((text, index) => ({
    label: `Text block ${index + 1}`,
    text,
  }));
}

export async function extractSummarySource(
  file: File,
  signal?: AbortSignal,
): Promise<SummarySource> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  let kind: SummarySource["kind"];
  let segments: SummarySegment[];
  const warnings: string[] = [];
  if (extension === "pdf") {
    kind = "pdf";
    segments = await extractPdf(file, signal);
  } else if (extension === "docx") {
    kind = "docx";
    segments = await extractDocx(file, signal);
  } else if (["txt", "md", "markdown"].includes(extension)) {
    kind = "text";
    if (file.size > MAX_DOCX_BYTES) {
      throw new ConversionError(
        "file-too-large",
        "Text input for summarization is limited to 10 MB.",
      );
    }
    segments = textSegments(await file.text());
  } else {
    throw new ConversionError(
      "unsupported-format",
      "Summarize Document accepts PDF, DOCX or TXT files.",
    );
  }
  const characters = segments.reduce((sum, segment) => sum + segment.text.length, 0);
  if (characters === 0) {
    throw new ConversionError(
      "no-text",
      "No extractable text was found. Scanned PDFs need OCR before summarization.",
    );
  }
  if (characters > MAX_TEXT_CHARS) {
    throw new ConversionError(
      "document-too-large",
      `The extracted text exceeds ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
    );
  }
  if (kind === "pdf" && characters < 100) {
    warnings.push(
      "Very little text was extracted. The PDF may be image-only or use unusual text encoding.",
    );
  }
  return {
    fileName: file.name,
    kind,
    segments,
    characters,
    warnings,
  };
}
