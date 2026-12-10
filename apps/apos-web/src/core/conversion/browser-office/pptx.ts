import { escapeXml } from "./pdf-text-layout";
import {
  contentTypesXml,
  packageOoxml,
  relationshipsXml,
  rootRelsXml,
} from "./ooxml";
import type { LayoutDocument } from "./pdf-text-layout";

export interface PptxBuildResult {
  bytes: Uint8Array;
  slides: number;
}

const PPTX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** EMU per point (914400 per inch, 72 points per inch). */
const EMU_PER_PT = 12700;

/**
 * Build a genuine .pptx: one slide per source page with the page's text in
 * a single editable text box. Slide size follows the first page (landscape
 * clamped to 16:9-friendly bounds).
 */
export function buildPptx(document: LayoutDocument): PptxBuildResult {
  const first = document.pages[0];
  const slideWidthPt = Math.min(960, Math.max(720, first?.width ?? 792));
  const slideHeightPt = Math.min(540, Math.max(405, first?.height ?? 612));
  const cx = Math.round(slideWidthPt * EMU_PER_PT);
  const cy = Math.round(slideHeightPt * EMU_PER_PT);

  const slides = document.pages.length;
  const slideIds = Array.from({ length: slides }, (_, index) => index);

  const slideParts = slideIds.map((index) => {
    const page = document.pages[index];
    return slideXml(page.width, page.height, page.lines, document.bodySize);
  });

  const files: Record<string, string> = {
    "[Content_Types].xml": contentTypesXml([
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>`,
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>`,
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>`,
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>`,
      ...slideParts.map(
        (_, index) =>
          `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
      ),
    ]),
    "_rels/.rels": rootRelsXml("ppt/presentation.xml"),
    "ppt/presentation.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${slideIds
        .map(
          (index) =>
            `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`,
        )
        .join("")}</p:sldIdLst>` +
      `<p:sldSz cx="${cx}" cy="${cy}"/>` +
      `<p:notesSz cx="6858000" cy="9144000"/>` +
      `</p:presentation>`,
    "ppt/_rels/presentation.xml.rels": relationshipsXml([
      ["rId1", "slideMaster", "slideMasters/slideMaster1.xml"],
      ...slideIds.map(
        (index): [string, string, string] => [
          `rId${index + 2}`,
          "slide",
          `slides/slide${index + 1}.xml`,
        ],
      ),
    ]),
    "ppt/slideMasters/slideMaster1.xml": slideMasterXml(),
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": relationshipsXml([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
      ["rId2", "theme", "../theme/theme1.xml"],
    ]),
    "ppt/slideLayouts/slideLayout1.xml": slideLayoutXml(),
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels": relationshipsXml([
      ["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"],
    ]),
    "ppt/theme/theme1.xml": themeXml(),
  };
  slideParts.forEach((xml, index) => {
    files[`ppt/slides/slide${index + 1}.xml`] = xml;
    files[`ppt/slides/_rels/slide${index + 1}.xml.rels`] = relationshipsXml([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
    ]);
  });

  return { bytes: packageOoxml(files), slides };
}

const NAMESPACES =
  `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
  `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
  `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;

function slideMasterXml(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sldMaster ${NAMESPACES}>` +
    `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
    `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
    `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
    `</p:sldMaster>`
  );
}

function slideLayoutXml(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sldLayout ${NAMESPACES} type="blank" preserve="1">` +
    `<p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
    `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
    `</p:sldLayout>`
  );
}

function slideXml(
  widthPt: number,
  heightPt: number,
  lines: Array<{ text: string; size: number; y: number }>,
  bodySize: number,
): string {
  const margin = 36;
  const boxX = Math.round(margin * EMU_PER_PT);
  const boxY = Math.round(margin * EMU_PER_PT);
  const boxCx = Math.round(Math.max(200, widthPt - margin * 2) * EMU_PER_PT);
  const boxCy = Math.round(Math.max(160, heightPt - margin * 2) * EMU_PER_PT);

  const paragraphs = lines
    .filter((line) => line.text.length > 0)
    .map((line) => {
      const size = Math.min(4000, Math.max(1000, Math.round(line.size * 100)));
      const bold = line.size >= bodySize * 1.25 ? ' b="1"' : "";
      return `<a:p><a:r><a:rPr lang="en-US" sz="${size}"${bold}/><a:t xml:space="preserve">${escapeXml(line.text)}</a:t></a:r></a:p>`;
    });
  if (paragraphs.length === 0) paragraphs.push("<a:p/>");

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sld ${NAMESPACES}>` +
    `<p:cSld><p:spTree>` +
    `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Content"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${boxX}" y="${boxY}"/><a:ext cx="${boxCx}" cy="${boxCy}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>` +
    paragraphs.join("") +
    `</p:txBody></p:sp>` +
    `</p:spTree></p:cSld>` +
    `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
    `</p:sld>`
  );
}

function themeXml(): string {
  const color = (name: string, value: string) =>
    `<a:${name}><a:srgbClr val="${value}"/></a:${name}>`;
  const scheme = [
    color("dk1", "000000"),
    color("lt1", "FFFFFF"),
    color("dk2", "44546A"),
    color("lt2", "E7E6E6"),
    color("accent1", "E5322D"),
    color("accent2", "4472C4"),
    color("accent3", "70AD47"),
    color("accent4", "FFC000"),
    color("accent5", "5B9BD5"),
    color("accent6", "7030A0"),
    color("hlink", "0563C1"),
    color("folHlink", "954F72"),
  ].join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="APOS">` +
    `<a:themeElements><a:clrScheme name="APOS">${scheme}</a:clrScheme>` +
    `<a:fontScheme name="APOS"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>` +
    `<a:fmtScheme name="APOS">` +
    `<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>` +
    `<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>` +
    `<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>` +
    `<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>` +
    `</a:fmtScheme></a:themeElements></a:theme>`
  );
}

export { PPTX_CONTENT_TYPE };
