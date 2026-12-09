import { PROCESSING_LIMITS } from "../engine/processing-limits";

const RESERVED_WINDOWS_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9",
]);

/** Produce a safe base name, without an extension or path. */
export function sanitizeBaseName(input: string): string {
  // Treat both separators as path components before sanitising. Taking the
  // basename prevents a filename from becoming "-..-CON" or "C--docs-...".
  const basename = input.split(/[/\\]/).pop() ?? "document";
  const withoutExtension = basename.replace(/\.pdf$/i, "");
  const cleaned = withoutExtension
    .replace(/[<>:"|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, PROCESSING_LIMITS.maxFilenameLength);

  if (!cleaned || RESERVED_WINDOWS_NAMES.has(cleaned.toLowerCase())) {
    return "document";
  }
  return cleaned;
}

export function safeOutputName(
  originalName: string,
  suffix: string,
  extension = "pdf",
): string {
  return `${sanitizeBaseName(originalName)}${suffix}.${extension}`;
}

/** Ensure multiple generated files never collide in one ZIP/download list. */
export function uniqueName(name: string, used: Set<string>): string {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = name;
  let index = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${stem} (${index})${ext}`;
    index += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}
