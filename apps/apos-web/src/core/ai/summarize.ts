import { ConversionError } from "@/core/conversion/conversion-errors";
import { sanitizeBaseName } from "@/core/files/file-naming";
import type { SummarySource } from "./document-text";

export type SummaryLength = "short" | "medium" | "long";
export type SummaryFormat = "markdown" | "text";

export interface SummarizeOptions {
  length: SummaryLength;
  format: SummaryFormat;
}

export interface SummaryResult {
  text: string;
  bytes: Uint8Array;
  name: string;
  mimeType: string;
  sentenceCount: number;
  selectedCount: number;
  summary: Record<string, unknown>;
  warnings: string[];
}

interface Sentence {
  text: string;
  label: string;
  index: number;
}

const STOPWORDS = new Set(
  "a an and are as at be been being by for from had has have he her hers him his how i if in into is it its itself me my no nor not of on once only or other our ours out over own same she should so some such than that the their theirs them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours".split(
    " ",
  ),
);

function sentenceList(source: SummarySource): Sentence[] {
  const sentences: Sentence[] = [];
  let index = 0;
  for (const segment of source.segments) {
    const matches =
      segment.text
        .replace(/\s+/g, " ")
        .match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [];
    for (const match of matches) {
      const text = match.trim();
      if (text.length < 20 || text.length > 700) continue;
      sentences.push({ text, label: segment.label, index });
      index += 1;
    }
  }
  return sentences;
}

function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .match(/[a-zà-öø-ÿ0-9][a-zà-öø-ÿ0-9'-]{2,}/g) ?? []
  ).filter((word) => !STOPWORDS.has(word));
}

export function summarizeSource(
  source: SummarySource,
  options: SummarizeOptions,
): SummaryResult {
  const sentences = sentenceList(source);
  if (sentences.length === 0) {
    throw new ConversionError(
      "no-sentences",
      "No complete sentences could be found in the extracted text.",
    );
  }
  const frequencies = new Map<string, number>();
  for (const sentence of sentences) {
    for (const word of words(sentence.text)) {
      frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
    }
  }
  const scored = sentences.map((sentence) => {
    const terms = words(sentence.text);
    const unique = [...new Set(terms)];
    let score = 0;
    for (const term of unique) {
      score += frequencies.get(term) ?? 0;
    }
    const lengthPenalty = Math.sqrt(Math.max(1, terms.length));
    score = score / lengthPenalty;
    if (sentence.index < 2) score *= 1.25;
    if (sentence.label.startsWith("Page 1")) score *= 1.08;
    return { sentence, score };
  });
  const target = options.length === "short" ? 3 : options.length === "medium" ? 5 : 8;
  const selected = scored
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.min(target, scored.length))
    .sort((left, right) => left.sentence.index - right.sentence.index)
    .map((item) => item.sentence);

  const keyTerms = [...frequencies.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 10)
    .map(([term]) => term);

  const heading =
    options.format === "markdown"
      ? `# Extractive summary — ${sanitizeBaseName(source.fileName)}\n\n` +
        `> Generated locally by APOS from source sentences. This is an extractive summary, not an AI-generated interpretation.\n\n`
      : `Extractive summary — ${sanitizeBaseName(source.fileName)}\n\n` +
        `Generated locally by APOS from source sentences. This is an extractive summary, not an AI-generated interpretation.\n\n`;
  const bullets = selected
    .map((sentence) =>
      options.format === "markdown"
        ? `- ${sentence.text} _[${sentence.label}]_`
        : `- ${sentence.text} [${sentence.label}]`,
    )
    .join("\n");
  const stats =
    options.format === "markdown"
      ? `\n\n**Source:** ${source.segments.length} section(s), ${source.characters.toLocaleString()} characters, ${sentences.length} sentence(s).\n\n` +
        `**Selected:** ${selected.length} sentence(s).\n\n` +
        `**Key terms:** ${keyTerms.join(", ") || "none"}\n`
      : `\n\nSource: ${source.segments.length} section(s), ${source.characters.toLocaleString()} characters, ${sentences.length} sentence(s).\n` +
        `Selected: ${selected.length} sentence(s).\n` +
        `Key terms: ${keyTerms.join(", ") || "none"}\n`;
  const text = `${heading}${bullets}${stats}`;
  const extension = options.format === "markdown" ? "md" : "txt";
  const warnings = [...source.warnings];
  warnings.push(
    "This is an extractive summary. It selects original sentences and does not generate new facts or verify the source.",
  );
  if (selected.length < target) {
    warnings.push(
      `Only ${selected.length} suitable sentence(s) were found for a ${target}-sentence summary.`,
    );
  }
  return {
    text,
    bytes: new TextEncoder().encode(text),
    name: `${sanitizeBaseName(source.fileName.replace(/\.[^.]+$/, ""))}-summary.${extension}`,
    mimeType: options.format === "markdown" ? "text/markdown" : "text/plain",
    sentenceCount: sentences.length,
    selectedCount: selected.length,
    summary: {
      sourceKind: source.kind,
      sourceSections: source.segments.length,
      sourceCharacters: source.characters,
      sentences: sentences.length,
      selectedSentences: selected.length,
      length: options.length,
      format: options.format.toUpperCase(),
      keyTerms: keyTerms.join(", "),
      local: true,
      externalProvider: "none",
    },
    warnings,
  };
}
