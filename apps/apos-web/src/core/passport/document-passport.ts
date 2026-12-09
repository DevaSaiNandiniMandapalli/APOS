import { PDFDocument } from "pdf-lib";
import { PROCESSING_LIMITS } from "../engine/processing-limits";
import { ProcessingError } from "../engine/processing-errors";
import { sanitizeBaseName } from "../files/file-naming";

export const PASSPORT_VERSION = "1.0";
export const PASSPORT_KIND = "APOS Document Passport";
export const MAX_PASSPORT_JSON_BYTES = 512 * 1024;

export interface PassportDocumentInfo {
  name: string;
  size: number;
  sha256: string;
  format: string;
  mimeType: string;
  pageCount?: number;
  pdfVersion?: string;
  encrypted?: boolean;
  metadata?: Record<string, string>;
}

export interface DocumentPassport {
  passportVersion: string;
  kind: typeof PASSPORT_KIND;
  createdAt: string;
  document: PassportDocumentInfo;
  processing: {
    mode: "browser-local";
    tool: "document-passport";
    engine: "Web Crypto SHA-256 · pdf-lib";
    sourceFileUnmodified: true;
  };
  verification: {
    identity: "sha256";
    authenticity: "not-evaluated";
    signature: "not-present";
    note: string;
  };
}

export interface PassportFormat {
  format: string;
  mimeType: string;
}

export interface PassportVerification {
  status: "match" | "mismatch" | "invalid-passport";
  hashMatch: boolean;
  sizeMatch: boolean;
  expectedSha256: string;
  actualSha256: string;
  expectedSize: number;
  actualSize: number;
  expectedName: string;
  actualName: string;
  message: string;
}

export interface PassportValidation {
  valid: boolean;
  errors: string[];
  passport?: DocumentPassport;
}

const PDF_HEADER = /^\s*%PDF-\d\.\d/;
const PDF_VERSION = /%PDF-(\d\.\d)/;

function extension(name: string): string {
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(index + 1).toLowerCase() : "";
}

function ascii(bytes: Uint8Array, start = 0, length = 8): string {
  return new TextDecoder("latin1").decode(bytes.slice(start, start + length));
}

export function detectPassportFormat(file: File, bytes: Uint8Array): PassportFormat {
  const head = ascii(bytes, 0, 16);
  if (PDF_HEADER.test(head)) {
    return { format: "PDF", mimeType: "application/pdf" };
  }
  if (head.startsWith("\x89PNG\r\n\x1a\n")) {
    return { format: "PNG", mimeType: "image/png" };
  }
  if (head.startsWith("\xff\xd8\xff")) {
    return { format: "JPEG", mimeType: "image/jpeg" };
  }
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) {
    return { format: "GIF", mimeType: "image/gif" };
  }
  if (head.startsWith("RIFF") && ascii(bytes, 8, 4) === "WEBP") {
    return { format: "WebP", mimeType: "image/webp" };
  }
  if (head.startsWith("BM")) {
    return { format: "BMP", mimeType: "image/bmp" };
  }
  const ext = extension(file.name);
  if (head.startsWith("PK\x03\x04")) {
    if (ext === "docx") {
      return { format: "DOCX", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    }
    if (ext === "xlsx") {
      return { format: "XLSX", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
    }
    if (ext === "pptx") {
      return { format: "PPTX", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
    }
    return { format: "ZIP", mimeType: "application/zip" };
  }
  if (ext === "txt") return { format: "TXT", mimeType: "text/plain" };
  if (ext === "md" || ext === "markdown") return { format: "Markdown", mimeType: "text/markdown" };
  if (ext === "csv") return { format: "CSV", mimeType: "text/csv" };
  if (ext === "json") return { format: "JSON", mimeType: "application/json" };
  if (ext === "pdf") return { format: "PDF", mimeType: "application/pdf" };
  return { format: ext ? ext.toUpperCase() : "Unknown", mimeType: "application/octet-stream" };
}

export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new ProcessingError(
      "worker-failed",
      "Web Crypto is unavailable. Use a secure browser context for SHA-256 fingerprints.",
    );
  }
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    bytes as unknown as BufferSource,
  );
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function metadataValue(value: string | undefined): string | undefined {
  return value && value.trim() ? value.trim() : undefined;
}

function pdfMetadata(document: PDFDocument): Record<string, string> | undefined {
  const values: Record<string, string> = {};
  const title = metadataValue(document.getTitle());
  const author = metadataValue(document.getAuthor());
  const subject = metadataValue(document.getSubject());
  const keywords = metadataValue(document.getKeywords());
  const creator = metadataValue(document.getCreator());
  const producer = metadataValue(document.getProducer());
  const creationDate = document.getCreationDate();
  const modificationDate = document.getModificationDate();
  if (title) values.title = title;
  if (author) values.author = author;
  if (subject) values.subject = subject;
  if (keywords) values.keywords = keywords;
  if (creator) values.creator = creator;
  if (producer) values.producer = producer;
  if (creationDate) values.creationDate = creationDate.toISOString();
  if (modificationDate) values.modificationDate = modificationDate.toISOString();
  return Object.keys(values).length > 0 ? values : undefined;
}

export async function buildDocumentPassport(
  file: File,
  options: { createdAt?: Date } = {},
): Promise<DocumentPassport> {
  if (file.size === 0) {
    throw new ProcessingError("empty-file", "Choose a non-empty document.");
  }
  if (file.size > PROCESSING_LIMITS.maxFileBytes) {
    throw new ProcessingError(
      "file-too-large",
      `This document exceeds the ${PROCESSING_LIMITS.maxFileBytes / (1024 * 1024)} MB passport limit.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const identity = detectPassportFormat(file, bytes);
  const document: PassportDocumentInfo = {
    name: file.name,
    size: file.size,
    sha256: await sha256Bytes(bytes),
    format: identity.format,
    mimeType: file.type || identity.mimeType,
  };

  if (identity.format === "PDF") {
    try {
      const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
      document.pageCount = pdf.getPageCount();
      document.pdfVersion = ascii(bytes, 0, 16).match(PDF_VERSION)?.[1] ?? "Unknown";
      document.metadata = pdfMetadata(pdf);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/encrypt|password|decrypt/i.test(message)) {
        document.encrypted = true;
      } else {
        throw new ProcessingError(
          "invalid-pdf",
          "This PDF could not be fingerprinted structurally.",
          message,
        );
      }
    }
  }

  const createdAt = options.createdAt ?? new Date();
  return {
    passportVersion: PASSPORT_VERSION,
    kind: PASSPORT_KIND,
    createdAt: createdAt.toISOString(),
    document,
    processing: {
      mode: "browser-local",
      tool: "document-passport",
      engine: "Web Crypto SHA-256 · pdf-lib",
      sourceFileUnmodified: true,
    },
    verification: {
      identity: "sha256",
      authenticity: "not-evaluated",
      signature: "not-present",
      note: "A matching SHA-256 fingerprint proves byte identity only. It does not prove authorship, origin or legal authenticity.",
    },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, max = 512): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

export function validateDocumentPassport(raw: unknown): PassportValidation {
  const errors: string[] = [];
  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["The passport must be a JSON object."] };
  }
  if (raw.passportVersion !== PASSPORT_VERSION) {
    errors.push(`Unsupported passport version. Expected ${PASSPORT_VERSION}.`);
  }
  if (raw.kind !== PASSPORT_KIND) {
    errors.push("The JSON is not an APOS Document Passport.");
  }
  if (!boundedString(raw.createdAt, 64) || Number.isNaN(Date.parse(raw.createdAt))) {
    errors.push("The passport creation timestamp is invalid.");
  }
  if (!isPlainObject(raw.document)) {
    errors.push("The passport document section is missing.");
  } else {
    const document = raw.document;
    if (!boundedString(document.name, 1024)) errors.push("The document name is invalid.");
    if (
      typeof document.size !== "number" ||
      !Number.isFinite(document.size) ||
      document.size < 0 ||
      !Number.isInteger(document.size)
    ) {
      errors.push("The document size is invalid.");
    }
    if (!boundedString(document.sha256, 64) || !/^[a-f0-9]{64}$/i.test(document.sha256)) {
      errors.push("The SHA-256 fingerprint is invalid.");
    }
    if (!boundedString(document.format, 32)) errors.push("The document format is invalid.");
    if (!boundedString(document.mimeType, 128)) errors.push("The document MIME type is invalid.");
    if (
      document.pageCount !== undefined &&
      (typeof document.pageCount !== "number" ||
        !Number.isInteger(document.pageCount) ||
        document.pageCount < 0)
    ) {
      errors.push("The PDF page count is invalid.");
    }
    if (document.metadata !== undefined) {
      if (!isPlainObject(document.metadata)) {
        errors.push("The document metadata section is invalid.");
      } else {
        for (const [key, value] of Object.entries(document.metadata)) {
          if (!boundedString(key, 80) || typeof value !== "string" || value.length > 4096) {
            errors.push("The document metadata contains invalid values.");
            break;
          }
        }
      }
    }
  }
  if (!isPlainObject(raw.processing)) {
    errors.push("The processing section is missing.");
  } else {
    if (raw.processing.mode !== "browser-local") {
      errors.push("Only browser-local passports are accepted.");
    }
    if (raw.processing.tool !== "document-passport") {
      errors.push("The passport tool identifier is invalid.");
    }
    if (raw.processing.sourceFileUnmodified !== true) {
      errors.push("The passport source-file state is invalid.");
    }
  }
  if (!isPlainObject(raw.verification)) {
    errors.push("The verification section is missing.");
  } else {
    if (raw.verification.identity !== "sha256") {
      errors.push("Only SHA-256 identity passports are accepted.");
    }
    if (raw.verification.authenticity !== "not-evaluated") {
      errors.push("This passport makes an unsupported authenticity claim.");
    }
    if (raw.verification.signature !== "not-present") {
      errors.push("This passport claims an unsupported signature state.");
    }
  }
  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, errors: [], passport: raw as unknown as DocumentPassport };
}

export async function verifyDocumentAgainstPassport(
  file: File,
  passport: DocumentPassport,
): Promise<PassportVerification> {
  if (file.size === 0) {
    throw new ProcessingError("empty-file", "Choose a non-empty document.");
  }
  if (file.size > PROCESSING_LIMITS.maxFileBytes) {
    throw new ProcessingError(
      "file-too-large",
      `This document exceeds the ${PROCESSING_LIMITS.maxFileBytes / (1024 * 1024)} MB passport limit.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const actualSha256 = await sha256Bytes(bytes);
  const expectedSha256 = passport.document.sha256.toLowerCase();
  const hashMatch = actualSha256 === expectedSha256;
  const sizeMatch = file.size === passport.document.size;
  const status = hashMatch ? "match" : "mismatch";
  return {
    status,
    hashMatch,
    sizeMatch,
    expectedSha256,
    actualSha256,
    expectedSize: passport.document.size,
    actualSize: file.size,
    expectedName: passport.document.name,
    actualName: file.name,
    message: hashMatch
      ? "The document bytes match the passport fingerprint."
      : "The document does not match the passport fingerprint. It was modified or is a different file.",
  };
}

export function passportJsonBytes(passport: DocumentPassport): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(passport, null, 2)}\n`);
}

export function passportFileName(originalName: string): string {
  return `${sanitizeBaseName(originalName)}-passport.json`;
}

export async function parsePassportJson(text: string): Promise<DocumentPassport> {
  if (new TextEncoder().encode(text).byteLength > MAX_PASSPORT_JSON_BYTES) {
    throw new ProcessingError(
      "invalid-options",
      `Passport JSON must be at most ${MAX_PASSPORT_JSON_BYTES / 1024} KB.`,
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProcessingError("invalid-options", "The passport file is not valid JSON.");
  }
  const validation = validateDocumentPassport(raw);
  if (!validation.valid || !validation.passport) {
    throw new ProcessingError(
      "invalid-options",
      `The passport is invalid: ${validation.errors.slice(0, 3).join(" ")}`,
    );
  }
  return validation.passport;
}
