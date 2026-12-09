# APOS P3.3 - PDF to HTML Limitations

**Date:** 27 November 2026

- Selectable-text PDFs only; scanned/image-only PDFs require OCR.
- Semantic HTML, not a visual PDF replica.
- Complex multi-column, magazine and absolute-positioned layouts may reorder.
- Merged, borderless, nested or multi-page tables may fall back to text.
- Image references are textual; binary image export is not implemented.
- Internal link destinations, forms, comments and attachments are not preserved.
- Hidden/occluded text can be extracted; not secure redaction.
- Maximum 50 MB, 300 pages, 5 MB / 2,000,000-character output.
- Owner acceptance pending.
