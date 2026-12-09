/**
 * APOS Document Timeline - reconstruct a PDF's known history.
 *
 * Reads what the file itself reveals: Info-dict dates, byte-level
 * revision markers (%%EOF count and offsets), producer/creator strings
 * and date anomalies. Every event is labelled with its source so the
 * user knows what is fact versus inference.
 */

import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, PDFString } from "pdf-lib";

export interface TimelineEvent {
  when: string | null;
  label: string;
  detail: string;
  source: "Info dict" | "Byte structure" | "Derived";
}

export interface TimelineAnomaly {
  id: string;
  detail: string;
}

export interface DocumentTimelineReport {
  fileName: string;
  sizeBytes: number;
  pdfVersion: string | null;
  revisions: number;
  incrementalUpdates: number;
  eofOffsets: number[];
  created: string | null;
  modified: string | null;
  producer: string | null;
  creator: string | null;
  title: string | null;
  events: TimelineEvent[];
  anomalies: TimelineAnomaly[];
}

const _MAX_SCAN_BYTES = 192 * 1024 * 1024;
const _MAX_EOF_OFFSETS = 12;

function _findEofOffsets(bytes: Uint8Array): number[] {
  const seq: number[] = [];
  for (let i = 0; i < "%%EOF".length; i++) seq.push("%%EOF".charCodeAt(i));
  const last = bytes.length - seq.length;
  const offsets: number[] = [];
  for (let i = 0; i <= last; i++) {
    let matched = true;
    for (let j = 0; j < seq.length; j++) {
      if (bytes[i + j] !== seq[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      offsets.push(i);
      i += seq.length - 1;
      if (offsets.length >= _MAX_EOF_OFFSETS) break;
    }
  }
  return offsets;
}

function _decodeInfo(info: PDFDict | undefined, key: string): string | null {
  if (!info) return null;
  const value = info.lookup(PDFName.of(key));
  if (value instanceof PDFHexString || value instanceof PDFString) {
    try {
      return value.decodeText();
    } catch {
      return null;
    }
  }
  return null;
}

/** Parse a PDF date string D:YYYYMMDDHHmmSS... into ISO-ish display. */
export function parsePdfDate(raw: string | null): string | null {
  if (!raw) return null;
  const match = /^D?:?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(raw);
  if (!match) return raw;
  const defaults = ["01", "01", "01", "00", "00", "00"];
  const [year, month, day, hour, minute, second] = match
    .slice(1)
    .map((part, index) => (part === undefined ? defaults[index] : part));
  if (month && (Number(month) < 1 || Number(month) > 12)) return raw;
  try {
    const date = new Date(
      `${year}-${month}-${day}T${hour}:${minute}:${second}Z`,
    );
    if (Number.isNaN(date.getTime())) return raw;
    return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
  } catch {
    return raw;
  }
}

export async function buildDocumentTimeline(
  fileName: string,
  bytes: Uint8Array,
): Promise<DocumentTimelineReport> {
  const eofOffsets = bytes.length <= _MAX_SCAN_BYTES
    ? _findEofOffsets(bytes)
    : [];
  const revisions = eofOffsets.length;
  const incrementalUpdates = Math.max(0, revisions - 1);

  const headerOk = bytes.length >= 5 &&
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  let pdfVersion: string | null = null;
  if (headerOk) {
    let versionEnd = 5;
    while (versionEnd < Math.min(bytes.length, 16)) {
      const code = bytes[versionEnd];
      if (!((code >= 0x30 && code <= 0x39) || code === 0x2e)) break;
      versionEnd++;
    }
    pdfVersion = String.fromCharCode(...bytes.slice(5, versionEnd));
  }

  let doc: PDFDocument | null = null;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
  } catch {
    doc = null;
  }

  let created: string | null = null;
  let modified: string | null = null;
  let producer: string | null = null;
  let creator: string | null = null;
  let title: string | null = null;

  if (doc) {
    const infoRef = doc.context.trailerInfo?.Info;
    let info: PDFDict | undefined;
    if (infoRef instanceof PDFRef) {
      info = doc.context.lookupMaybe(infoRef, PDFDict) ?? undefined;
    }
    created = parsePdfDate(_decodeInfo(info, "CreationDate"));
    modified = parsePdfDate(_decodeInfo(info, "ModDate"));
    producer = _decodeInfo(info, "Producer");
    creator = _decodeInfo(info, "Creator");
    title = _decodeInfo(info, "Title");
  }

  const events: TimelineEvent[] = [];
  if (created) {
    events.push({
      when: created,
      label: "Document created",
      detail: `Creation date recorded by the generating tool${creator ? ` (${creator})` : ""}.`,
      source: "Info dict",
    });
  }
  if (producer) {
    events.push({
      when: created,
      label: `Produced by ${producer}`,
      detail: "The Producer string names the last tool that wrote the file.",
      source: "Info dict",
    });
  }
  if (modified && created && modified !== created) {
    events.push({
      when: modified,
      label: "Last modified",
      detail: "The modification date differs from the creation date, so the file was rewritten after creation.",
      source: "Info dict",
    });
  }
  if (incrementalUpdates > 0) {
    events.push({
      when: null,
      label: `${incrementalUpdates} incremental update(s)`,
      detail: "The file was appended to rather than fully rewritten. Appended revisions can retain earlier content that was 'deleted' - use Flatten or a full resave to drop old layers.",
      source: "Byte structure",
    });
  }
  if (!created && !modified) {
    events.push({
      when: null,
      label: "No dates recorded",
      detail: "The file carries no creation or modification dates, so a time-based history cannot be reconstructed.",
      source: "Derived",
    });
  }

  const anomalies: TimelineAnomaly[] = [];
  if (created && modified) {
    if (new Date(modified).getTime() < new Date(created).getTime()) {
      anomalies.push({
        id: "modified-before-created",
        detail: "The modification date is earlier than the creation date. This can indicate a clock change or a deliberately forged metadata stamp.",
      });
    }
  }
  if (revisions > 1 && !modified) {
    anomalies.push({
      id: "revisions-without-dates",
      detail: "The file has appended revisions but no modification date, so the update times are unknown.",
    });
  }

  events.sort((a, b) => {
    if (!a.when) return 1;
    if (!b.when) return -1;
    return a.when.localeCompare(b.when);
  });

  return {
    fileName,
    sizeBytes: bytes.length,
    pdfVersion,
    revisions,
    incrementalUpdates,
    eofOffsets,
    created,
    modified,
    producer,
    creator,
    title,
    events,
    anomalies,
  };
}
