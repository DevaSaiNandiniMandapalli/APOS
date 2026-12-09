/** Browser download and object-URL helpers shared by conversion tools. */

export function safeDownloadName(name: string, fallback = "document"): string {
  const basename = name.split(/[/\\]/).pop() ?? "";
  const cleaned = basename
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 140);
  return cleaned || fallback;
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeDownloadName(name);
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadBytes(
  bytes: Uint8Array,
  name: string,
  mimeType: string,
): void {
  downloadBlob(new Blob([bytes as BlobPart], { type: mimeType }), name);
}

export function bytesToBlob(bytes: Uint8Array, mimeType: string): Blob {
  return new Blob([bytes as BlobPart], { type: mimeType });
}
