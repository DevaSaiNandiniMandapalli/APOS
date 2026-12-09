# APOS PDF Flatten Engine

**Engine:** pypdf 7.1.1 AcroForm appearance flattening
**License:** BSD-3-Clause
**Mode:** Local APOS service (`/api/security/flatten`)
**UI:** `apps/apos-web/src/features/pdf-repair/FlattenPdfTool.tsx`

---

## 1. Three different operations

APOS distinguishes:

1. **AcroForm field flattening** - bake the current field appearance into page
   content and remove the interactive widgets. Implemented.
2. **Annotation flattening** - bake arbitrary annotations (links, highlights,
   ink, stamps, comments) into page content. **Not implemented.**
3. **Rasterization** - render pages to images and build a new PDF. **Not
   implemented** and would be lossy.

The tool is labelled **Mode: forms only**. It does not claim that links,
comments or other annotations are flattened.

---

## 2. Source map

```text
apps/apos-api/app/security/pdf_ops.py   flatten_pdf_forms(), _field_value()
apps/apos-api/app/security/router.py    POST /api/security/flatten
apps/apos-web/src/features/pdf-repair/FlattenPdfTool.tsx
```

Core call:

```python
writer.update_page_form_field_values(
    None, values, flatten=True, auto_regenerate=False,
)
```

Supported field types:

- `/Tx` - text fields.
- `/Btn` - checkboxes, radio buttons and push buttons where a value exists.
- `/Ch` - choice fields.

Unsupported field types (for example `/Sig` signature fields) cause a **422
`unsupported-form-fields`** response. The service refuses the operation rather
than deleting an unsupported widget and pretending it was flattened.

---

## 3. Annotation behavior

After flattening:

- Widget annotations are removed.
- Non-widget annotations are preserved.
- The output report includes `annotationsRemaining` and `annotationTypes`.
- If non-widget annotations remain, a warning `annotations-preserved` states
  that annotation flattening is not enabled.

Link annotations are not silently deleted. This was verified by adding a Link
annotation to the form fixture: the output still contained exactly the Link,
with `annotationsRemaining: 1` and `annotationTypes: {"/Link": 1}`.

---

## 4. Output validation

1. Reopen the output.
2. Require the page count to equal the source.
3. Require `reader.get_fields()` to be empty or `None`.
4. Delete the output and return `output-invalid` on failure.

The source form fixture had two fields (`name` text field, `agree` checkbox).
The output reopened with zero fields and retained the visible text
`Alice Example`.

---

## 5. Verified result

- `browser-flattened.pdf`: 4,423 bytes, 1 page.
- `fieldsDetected: 2`, `fieldsFlattened: 2`.
- `annotationsRemaining: 0`, `rasterized: false`.
- `get_fields()` after export: empty.
- Extractable text contains `Alice Example`.
- Source file unchanged.
- No external request.

Performance (`phase6-performance.json`): 47 ms end-to-end for the form fixture.

---

## 6. Limitations

- Appearance-only flattening; the field value is not re-typeset.
- Fonts unavailable to the original field appearance may render differently.
- Unsupported field types reject the whole operation.
- Non-form annotations remain interactive where the viewer supports them.
- No rasterization mode is exposed.
- Flattening a signed PDF is not a supported workflow; `/Sig` fields are
  rejected.
