import { PDFDocument } from "pdf-lib";
import { ProcessingError } from "../engine/processing-errors";

export async function loadPdfDocument(
  bytes: Uint8Array,
): Promise<PDFDocument> {
  try {
    const document = await PDFDocument.load(bytes, {
      updateMetadata: false,
    });
    // pdf-lib can resolve a malformed trailer and fail later when the page
    // tree is first touched. Force that validation now so every caller gets a
    // consistent APOS error.
    document.getPageCount();
    return document;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypt|password|decrypt/i.test(message)) {
      throw new ProcessingError(
        "encrypted-pdf",
        "This PDF is password-protected. APOS cannot open it without the password.",
        message,
      );
    }
    throw new ProcessingError(
      "invalid-pdf",
      "This file could not be read as a valid PDF.",
      message,
    );
  }
}

export async function savePdfDocument(
  document: PDFDocument,
): Promise<Uint8Array> {
  try {
    return await document.save();
  } catch (error) {
    throw new ProcessingError(
      "worker-failed",
      "The processed PDF could not be written.",
      error instanceof Error ? error.message : String(error),
    );
  }
}
