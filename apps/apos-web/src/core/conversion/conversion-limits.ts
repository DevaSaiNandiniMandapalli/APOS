/**
 * Phase 4 conversion limits.
 *
 * Browser and local-service operations have different budgets. The UI must show
 * the correct mode; these limits are enforced again in the converter or API.
 */
export const CONVERSION_LIMITS = {
  localServiceMaxBytes: 50 * 1024 * 1024,
  localServiceMaxPages: 300,
  localServiceTimeoutSeconds: 120,

  pdfToImagesMaxPages: 100,
  pdfToImagesMaxPixels: 50_000_000,
  pdfToImagesMaxDimension: 6000,

  imagesToPdfMaxFiles: 40,
  imageMaxBytes: 25 * 1024 * 1024,
  imagesTotalBytes: 150 * 1024 * 1024,
  imageMaxDimension: 6000,

  markdownMaxBytes: 2 * 1024 * 1024,
  markdownMaxCharacters: 400_000,
  markdownPreviewCharacters: 120_000,

  ocrMaxPages: 25,
  ocrMaxFileBytes: 25 * 1024 * 1024,
  ocrMaxImageDimension: 6000,

  pdfToMarkdownMaxBytes: 50 * 1024 * 1024,
  pdfToMarkdownMaxPages: 300,
  pdfToMarkdownMaxTextItems: 200_000,
  pdfToMarkdownMaxCharacters: 8_000_000,
  pdfToMarkdownMaxOutputBytes: 5 * 1024 * 1024,
  pdfToMarkdownMaxOutputCharacters: 2_000_000,
  pdfToMarkdownMaxTableRows: 5_000,
  pdfToMarkdownMaxTableCells: 50_000,
  pdfToMarkdownMaxImages: 150,
  pdfToMarkdownMaxLinks: 500,

  pdfToHtmlMaxBytes: 50 * 1024 * 1024,
  pdfToHtmlMaxPages: 300,
  pdfToHtmlMaxOutputBytes: 5 * 1024 * 1024,
  pdfToHtmlMaxOutputCharacters: 2_000_000,
  pdfToHtmlPreviewCharacters: 120_000,

  htmlToPdfMaxBytes: 2 * 1024 * 1024,
  htmlMaxCharacters: 400_000,
  htmlMaxElements: 50_000,
  htmlPreviewCharacters: 120_000,

  officeMaxBytes: 50 * 1024 * 1024,
  officeMaxPages: 300,
  officeMaxSlides: 300,
  xlsxMaxRows: 20_000,
  xlsxMaxColumns: 100,
} as const;

export function pdfToImagesWarning(pageCount: number): string | null {
  if (pageCount <= CONVERSION_LIMITS.pdfToImagesMaxPages) return null;
  return `This PDF has ${pageCount} pages. PDF to Images supports up to ${CONVERSION_LIMITS.pdfToImagesMaxPages} pages per export; select a range.`;
}
