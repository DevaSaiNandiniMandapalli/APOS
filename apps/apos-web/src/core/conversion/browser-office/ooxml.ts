import { zipSync, type Zippable } from "fflate";

/** Package files into a ZIP-backed OOXML document (docx/xlsx/pptx). */
export function packageOoxml(
  files: Record<string, string | Uint8Array>,
): Uint8Array {
  const encoded: Zippable = {};
  for (const [path, contents] of Object.entries(files)) {
    encoded[path] =
      typeof contents === "string"
        ? new TextEncoder().encode(contents)
        : contents;
  }
  return zipSync(encoded, { level: 6 });
}

/** Office Open XML content types header shared by all three builders. */
export function contentTypesXml(overrides: string[]): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    overrides.join("") +
    `</Types>`
  );
}

export function rootRelsXml(officeDocumentTarget: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${officeDocumentTarget}"/>` +
    `</Relationships>`
  );
}

export function relationshipsXml(
  entries: Array<[string, string, string, boolean?]>,
): string {
  const body = entries
    .map(
      ([id, type, target, external]) =>
        `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${escapeXmlAttr(target)}"${external ? ` TargetMode="External"` : ""}/>`,
    )
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`
  );
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
