export const PDF_MIME = "application/pdf";

export function isPdfExtension(name: string): boolean {
  return name.toLowerCase().endsWith(".pdf");
}

export function isPdfMime(mime: string): boolean {
  return mime === PDF_MIME || mime === "application/x-pdf" || mime === "";
}

export function hasPdfSignature(bytes: Uint8Array): boolean {
  // PDF headers may be preceded by a small amount of whitespace/BOM data.
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 1024));
  return /^\s*%PDF-\d\.\d/.test(head);
}

export function pdfVersionFromBytes(bytes: Uint8Array): string {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 1024));
  return head.match(/%PDF-(\d\.\d)/)?.[1] ?? "Unknown";
}
