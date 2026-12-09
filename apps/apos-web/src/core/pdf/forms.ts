import {
  PDFButton,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFField,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFSignature,
  PDFTextField,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { loadPdfDocument } from "./pdf-loader";
import { ProcessingError } from "../engine/processing-errors";
import { safeOutputName } from "../files/file-naming";
import type { ProcessingResult } from "../engine/engine-adapter";
import type { PdfBytesInput } from "./pdf-processor";

export type PdfFormFieldKind =
  | "text"
  | "checkbox"
  | "radio"
  | "dropdown"
  | "option-list"
  | "button"
  | "signature"
  | "unknown";

export type PdfFormValue = string | boolean | string[];

export interface PdfFormField {
  name: string;
  kind: PdfFormFieldKind;
  value: PdfFormValue;
  options: string[];
  required: boolean;
  readOnly: boolean;
  pageNumbers: number[];
  maxLength?: number;
  multiline?: boolean;
  supported: boolean;
  unsupportedReason?: string;
}

export interface PdfFormInspection {
  pageCount: number;
  fields: PdfFormField[];
  hasForm: boolean;
  hasXFA: boolean;
  supportedCount: number;
  unsupportedCount: number;
}

export type PdfFormValues = Record<string, PdfFormValue>;

export interface FormFieldEdit {
  name: string;
  newName?: string;
  value?: PdfFormValue;
  required?: boolean;
  readOnly?: boolean;
  remove?: boolean;
}

export type FormFieldType = "text" | "checkbox" | "radio" | "dropdown";

export interface FormFieldDraft {
  type: FormFieldType;
  name: string;
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  required: boolean;
  defaultValue?: string | boolean;
  options?: string[];
  maxLength?: number;
}

export const PDF_FORM_LIMITS = {
  fields: 500,
  pages: 2000,
  textLength: 10_000,
  nameLength: 80,
  radioOptions: 20,
  dropdownOptions: 100,
  creationFields: 100,
} as const;

function hasXfaMarker(bytes: Uint8Array): boolean {
  // pdf-lib removes XFA data during load. Detect the marker first so an
  // XFA-only form is reported honestly instead of appearing as an empty form.
  const head = new TextDecoder("latin1").decode(bytes);
  return /\/XFA(?:\s|\/|\[|<|\()/.test(head);
}

const SUPPORTED_KINDS = new Set<PdfFormFieldKind>([
  "text",
  "checkbox",
  "radio",
  "dropdown",
]);

function fieldPageNumbers(document: PDFDocument, field: PDFField): number[] {
  const pageRefs = document.getPages().map((page) => page.ref.toString());
  const pages = new Set<number>();
  for (const widget of field.acroField.getWidgets()) {
    const ref = widget.P();
    if (!ref) continue;
    const index = pageRefs.indexOf(ref.toString());
    if (index >= 0) pages.add(index + 1);
  }
  return [...pages].sort((left, right) => left - right);
}

function fieldValue(field: PDFField): PdfFormValue {
  try {
    if (field instanceof PDFTextField) return field.getText() ?? "";
    if (field instanceof PDFCheckBox) return field.isChecked();
    if (field instanceof PDFRadioGroup) return field.getSelected() ?? "";
    if (field instanceof PDFDropdown) return field.getSelected()[0] ?? "";
    if (field instanceof PDFOptionList) return field.getSelected();
    return "";
  } catch {
    return "";
  }
}

function describeField(document: PDFDocument, field: PDFField): PdfFormField {
  let kind: PdfFormFieldKind = "unknown";
  let options: string[] = [];
  let supported = false;
  let unsupportedReason: string | undefined;

  if (field instanceof PDFTextField) {
    kind = "text";
    supported = true;
  } else if (field instanceof PDFCheckBox) {
    kind = "checkbox";
    supported = true;
  } else if (field instanceof PDFRadioGroup) {
    kind = "radio";
    supported = true;
    try {
      options = field.getOptions();
    } catch {
      options = [];
    }
  } else if (field instanceof PDFDropdown) {
    kind = "dropdown";
    supported = true;
    try {
      options = field.getOptions();
    } catch {
      options = [];
    }
  } else if (field instanceof PDFOptionList) {
    kind = "option-list";
    unsupportedReason = "List-box fields are preserved but not editable in this phase.";
    try {
      options = field.getOptions();
    } catch {
      options = [];
    }
  } else if (field instanceof PDFButton) {
    kind = "button";
    unsupportedReason = "Button fields are preserved but not editable in this phase.";
  } else if (field instanceof PDFSignature) {
    kind = "signature";
    unsupportedReason = "Signature fields are preserved but not editable in this phase.";
  } else {
    kind = "unknown";
    unsupportedReason = "This field type is not supported by the current form engine.";
  }

  let maxLength: number | undefined;
  let multiline: boolean | undefined;
  if (field instanceof PDFTextField) {
    try {
      maxLength = field.getMaxLength();
      multiline = field.isMultiline();
    } catch {
      maxLength = undefined;
      multiline = undefined;
    }
  }

  return {
    name: field.getName(),
    kind,
    value: fieldValue(field),
    options,
    required: field.isRequired(),
    readOnly: field.isReadOnly(),
    pageNumbers: fieldPageNumbers(document, field),
    maxLength,
    multiline,
    supported,
    unsupportedReason,
  };
}

interface LoadedForm {
  document: PDFDocument;
  form: ReturnType<PDFDocument["getForm"]>;
  pageCount: number;
  fields: PdfFormField[];
  hasXFA: boolean;
}

async function loadForm(bytes: Uint8Array): Promise<LoadedForm> {
  let document: PDFDocument;
  try {
    document = await loadPdfDocument(bytes);
  } catch (error) {
    throw error;
  }
  const pageCount = document.getPageCount();
  if (pageCount > PDF_FORM_LIMITS.pages) {
    throw new ProcessingError(
      "page-limit",
      `This PDF has ${pageCount} pages. The form limit is ${PDF_FORM_LIMITS.pages}.`,
    );
  }
  let form;
  try {
    form = document.getForm();
  } catch (error) {
    throw new ProcessingError(
      "invalid-pdf",
      "The PDF form structure could not be read safely.",
      error instanceof Error ? error.message : String(error),
    );
  }
  let hasXFA = hasXfaMarker(bytes);
  try {
    hasXFA = hasXFA || form.hasXFA();
  } catch {
    // Keep the raw marker result if the form API cannot be inspected.
  }
  let rawFields: PDFField[] = [];
  try {
    rawFields = form.getFields();
  } catch (error) {
    throw new ProcessingError(
      "invalid-pdf",
      "The PDF form fields could not be read safely.",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (rawFields.length > PDF_FORM_LIMITS.fields) {
    throw new ProcessingError(
      "too-many-files",
      `This PDF has ${rawFields.length} form fields. The limit is ${PDF_FORM_LIMITS.fields}.`,
    );
  }
  return {
    document,
    form,
    pageCount,
    fields: rawFields.map((field) => describeField(document, field)),
    hasXFA,
  };
}

export async function inspectPdfFormBytes(bytes: Uint8Array): Promise<PdfFormInspection> {
  const loaded = await loadForm(bytes);
  return {
    pageCount: loaded.pageCount,
    fields: loaded.fields,
    hasForm: loaded.fields.length > 0,
    hasXFA: loaded.hasXFA,
    supportedCount: loaded.fields.filter((field) => field.supported).length,
    unsupportedCount: loaded.fields.filter((field) => !field.supported).length,
  };
}

function emptyValue(field: PdfFormField): boolean {
  if (field.kind === "checkbox") return field.value !== true;
  if (field.kind === "radio" || field.kind === "dropdown") {
    return !String(field.value ?? "").trim();
  }
  if (Array.isArray(field.value)) return field.value.length === 0;
  return !String(field.value ?? "").trim();
}

function validateValue(field: PdfFormField, value: PdfFormValue): string | null {
  if (field.kind === "text") {
    if (typeof value !== "string") return `${field.name} must be text.`;
    if (value.length > PDF_FORM_LIMITS.textLength) {
      return `${field.name} is too long (limit ${PDF_FORM_LIMITS.textLength}).`;
    }
    if (field.maxLength !== undefined && value.length > field.maxLength) {
      return `${field.name} accepts at most ${field.maxLength} characters.`;
    }
  } else if (field.kind === "checkbox") {
    if (typeof value !== "boolean") return `${field.name} must be checked or unchecked.`;
  } else if (field.kind === "radio" || field.kind === "dropdown") {
    if (typeof value !== "string") return `${field.name} must be a single option.`;
    if (value && field.options.length > 0 && !field.options.includes(value)) {
      return `${field.name} does not contain the option "${value}".`;
    }
  }
  return null;
}

export function validateFormValues(
  inspection: PdfFormInspection,
  values: PdfFormValues,
): string[] {
  const errors: string[] = [];
  for (const field of inspection.fields) {
    if (!field.supported) continue;
    const value = values[field.name];
    if (value === undefined) {
      if (field.required) errors.push(`Required field "${field.name}" is empty.`);
      continue;
    }
    if (field.required && emptyValue({ ...field, value })) {
      errors.push(`Required field "${field.name}" is empty.`);
    }
    const error = validateValue(field, value);
    if (error) errors.push(error);
  }
  return errors;
}

function setFieldValue(field: PDFField, value: PdfFormValue): void {
  if (field instanceof PDFTextField) {
    if (typeof value !== "string") {
      throw new ProcessingError("invalid-options", `${field.getName()} must be text.`);
    }
    try {
      field.setText(value);
    } catch (error) {
      throw new ProcessingError(
        "unsupported-character",
        `${field.getName()} contains characters the standard PDF font cannot display.`,
        error instanceof Error ? error.message : String(error),
      );
    }
  } else if (field instanceof PDFCheckBox) {
    if (typeof value !== "boolean") {
      throw new ProcessingError("invalid-options", `${field.getName()} must be checked or unchecked.`);
    }
    if (value) field.check();
    else field.uncheck();
  } else if (field instanceof PDFRadioGroup) {
    if (typeof value !== "string") {
      throw new ProcessingError("invalid-options", `${field.getName()} must be a single option.`);
    }
    if (value) field.select(value);
    else field.clear();
  } else if (field instanceof PDFDropdown) {
    if (typeof value !== "string") {
      throw new ProcessingError("invalid-options", `${field.getName()} must be a single option.`);
    }
    if (value) field.select(value);
    else field.clear();
  }
}

async function updateAppearances(
  document: PDFDocument,
  form: ReturnType<PDFDocument["getForm"]>,
): Promise<void> {
  try {
    const font: PDFFont = await document.embedFont(StandardFonts.Helvetica);
    form.updateFieldAppearances(font);
  } catch (error) {
    throw new ProcessingError(
      "unsupported-character",
      "The form appearance could not be regenerated safely. Check field values and fonts.",
      error instanceof Error ? error.message : String(error),
    );
  }
}

function assertPageAnnotationsResolve(document: PDFDocument): void {
  for (const page of document.getPages()) {
    const annotations = page.node.Annots();
    if (!annotations) continue;
    for (let index = 0; index < annotations.size(); index += 1) {
      const item = annotations.get(index);
      if (!(item instanceof PDFRef)) continue;
      let resolved;
      try {
        resolved = document.context.lookup(item);
      } catch {
        resolved = undefined;
      }
      if (resolved === undefined) {
        throw new ProcessingError(
          "no-output",
          "The generated form PDF contains a broken page annotation reference.",
        );
      }
    }
  }
}

function detachFieldAnnotations(document: PDFDocument, field: PDFField): void {
  // pdf-lib's removeField looks up the normal appearance stream instead of the
  // widget annotation. Detach the actual widget refs first so the saved page
  // does not keep a dangling /Annots entry.
  const refs = new Set<string>();
  for (const widget of field.acroField.getWidgets()) {
    const ref = document.context.getObjectRef(widget.dict);
    if (ref) refs.add(ref.toString());
  }
  refs.add(field.ref.toString());
  for (const page of document.getPages()) {
    const annotations = page.node.Annots();
    if (!annotations) continue;
    for (let index = annotations.size() - 1; index >= 0; index -= 1) {
      if (refs.has(String(annotations.get(index)))) {
        annotations.remove(index);
      }
    }
  }
}

async function saveAndVerify(
  document: PDFDocument,
  expectedPages: number,
): Promise<Uint8Array> {
  let bytes: Uint8Array;
  try {
    bytes = await document.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
    });
  } catch (error) {
    throw new ProcessingError(
      "worker-failed",
      "The form PDF could not be written.",
      error instanceof Error ? error.message : String(error),
    );
  }
  let verified: PDFDocument;
  try {
    verified = await loadPdfDocument(bytes);
  } catch (error) {
    throw new ProcessingError(
      "invalid-pdf",
      "The generated form PDF could not be reopened.",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (verified.getPageCount() !== expectedPages) {
    throw new ProcessingError("no-output", "The form output changed the page count unexpectedly.");
  }
  assertPageAnnotationsResolve(verified);
  return bytes;
}

function valueMatches(field: PDFField, expected: PdfFormValue): boolean {
  const actual = fieldValue(field);
  if (typeof expected === "boolean") return actual === expected;
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && expected.every((value) => actual.includes(value));
  }
  return String(actual ?? "") === String(expected ?? "");
}

export async function fillPdfForm(
  input: PdfBytesInput,
  values: PdfFormValues,
): Promise<ProcessingResult> {
  const loaded = await loadForm(input.bytes);
  if (loaded.hasXFA) {
    throw new ProcessingError(
      "invalid-options",
      "This PDF uses XFA forms. XFA editing is not supported; use a PDF reader that supports XFA.",
    );
  }
  if (!loaded.fields.length) {
    throw new ProcessingError("no-pages", "This PDF has no fillable AcroForm fields.");
  }
  const inspection: PdfFormInspection = {
    pageCount: loaded.pageCount,
    fields: loaded.fields,
    hasForm: true,
    hasXFA: false,
    supportedCount: loaded.fields.filter((field) => field.supported).length,
    unsupportedCount: loaded.fields.filter((field) => !field.supported).length,
  };
  const errors = validateFormValues(inspection, values);
  if (errors.length > 0) {
    throw new ProcessingError("invalid-options", errors.join(" "));
  }

  const byName = new Map(loaded.form.getFields().map((field) => [field.getName(), field]));
  let filled = 0;
  for (const [name, value] of Object.entries(values)) {
    const field = byName.get(name);
    if (!field || !SUPPORTED_KINDS.has(loaded.fields.find((item) => item.name === name)?.kind ?? "unknown")) {
      continue;
    }
    setFieldValue(field, value);
    filled += 1;
  }
  await updateAppearances(loaded.document, loaded.form);
  const bytes = await saveAndVerify(loaded.document, loaded.pageCount);

  const verified = await PDFDocument.load(bytes, { updateMetadata: false });
  const verifiedForm = verified.getForm();
  for (const [name, value] of Object.entries(values)) {
    const field = verifiedForm.getFieldMaybe(name);
    if (field && !valueMatches(field, value)) {
      throw new ProcessingError("no-output", `The saved form did not preserve the value for "${name}".`);
    }
  }

  return {
    files: [
      {
        name: safeOutputName(input.name, "-filled"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
    summary: {
      fieldCount: loaded.fields.length,
      filledCount: filled,
      requiredCount: loaded.fields.filter((field) => field.required).length,
      xfa: false,
    },
  };
}

function validateNewName(
  name: string,
  existing: Set<string>,
  original?: string,
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Field name cannot be empty.";
  if (trimmed.length > PDF_FORM_LIMITS.nameLength) {
    return `Field names must be at most ${PDF_FORM_LIMITS.nameLength} characters.`;
  }
  if (trimmed.includes(".")) {
    return "Renaming nested/qualified field names is not supported in this phase.";
  }
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(trimmed)) {
    return "Field name contains unsupported characters.";
  }
  if (trimmed !== original && existing.has(trimmed)) {
    return `The field name "${trimmed}" already exists.`;
  }
  return null;
}

export async function editPdfForm(
  input: PdfBytesInput,
  edits: FormFieldEdit[],
): Promise<ProcessingResult> {
  const loaded = await loadForm(input.bytes);
  if (loaded.hasXFA) {
    throw new ProcessingError(
      "invalid-options",
      "This PDF uses XFA forms. XFA editing is not supported.",
    );
  }
  const byName = new Map(loaded.form.getFields().map((field) => [field.getName(), field]));
  const existingNames = new Set(byName.keys());
  let updated = 0;
  let removed = 0;

  for (const edit of edits) {
    const field = byName.get(edit.name);
    if (!field) {
      throw new ProcessingError("invalid-options", `The field "${edit.name}" no longer exists.`);
    }
    const inspected = loaded.fields.find((item) => item.name === edit.name);
    if (!inspected || !inspected.supported) {
      throw new ProcessingError(
        "invalid-options",
        `The field "${edit.name}" is unsupported and was preserved.`,
      );
    }
    if (edit.remove) {
      detachFieldAnnotations(loaded.document, field);
      loaded.form.removeField(field);
      byName.delete(edit.name);
      existingNames.delete(edit.name);
      removed += 1;
      continue;
    }
    if (edit.newName !== undefined) {
      const error = validateNewName(edit.newName, existingNames, edit.name);
      if (error) throw new ProcessingError("invalid-options", error);
      field.acroField.setPartialName(edit.newName.trim());
      existingNames.delete(edit.name);
      existingNames.add(edit.newName.trim());
    }
    if (edit.value !== undefined) {
      const error = validateValue(inspected, edit.value);
      if (error) throw new ProcessingError("invalid-options", error);
      setFieldValue(field, edit.value);
    }
    if (edit.required !== undefined) {
      if (edit.required) field.enableRequired();
      else field.disableRequired();
    }
    if (edit.readOnly !== undefined) {
      if (edit.readOnly) field.enableReadOnly();
      else field.disableReadOnly();
    }
    updated += 1;
  }

  const remainingFields = loaded.form.getFields().map((field) => describeField(loaded.document, field));
  await updateAppearances(loaded.document, loaded.form);
  const bytes = await saveAndVerify(loaded.document, loaded.pageCount);
  const verified = await PDFDocument.load(bytes, { updateMetadata: false });
  const verifiedForm = verified.getForm();
  for (const edit of edits) {
    if (edit.remove) {
      if (verifiedForm.getFieldMaybe(edit.name)) {
        throw new ProcessingError("no-output", `The field "${edit.name}" was not removed.`);
      }
      continue;
    }
    const name = edit.newName ?? edit.name;
    const field = verifiedForm.getFieldMaybe(name);
    if (!field) throw new ProcessingError("no-output", `The field "${name}" did not survive the update.`);
    if (edit.value !== undefined && !valueMatches(field, edit.value)) {
      throw new ProcessingError("no-output", `The value for "${name}" did not persist.`);
    }
  }

  return {
    files: [
      {
        name: safeOutputName(input.name, "-form-edited"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
    summary: {
      fieldCount: remainingFields.length,
      updatedCount: updated,
      removedCount: removed,
      unsupportedPreserved: remainingFields.filter((field) => !field.supported).length,
    },
  };
}

function validateDraft(
  draft: FormFieldDraft,
  pageCount: number,
  existingNames: Set<string>,
): void {
  const nameError = validateNewName(draft.name, existingNames);
  if (nameError) throw new ProcessingError("invalid-options", nameError);
  if (!Number.isInteger(draft.pageNumber) || draft.pageNumber < 1 || draft.pageNumber > pageCount) {
    throw new ProcessingError("invalid-page-range", `Choose a page for "${draft.name}".`);
  }
  if (
    !Number.isFinite(draft.x) ||
    !Number.isFinite(draft.y) ||
    !Number.isFinite(draft.width) ||
    !Number.isFinite(draft.height) ||
    draft.width <= 0 ||
    draft.height <= 0 ||
    draft.x < 0 ||
    draft.y < 0
  ) {
    throw new ProcessingError("invalid-options", `The position/size for "${draft.name}" is invalid.`);
  }
  if (draft.type === "radio") {
    const options = (draft.options ?? []).map((option) => option.trim()).filter(Boolean);
    if (options.length < 2 || options.length > PDF_FORM_LIMITS.radioOptions) {
      throw new ProcessingError("invalid-options", `Radio group "${draft.name}" needs 2–${PDF_FORM_LIMITS.radioOptions} options.`);
    }
    if (new Set(options).size !== options.length) {
      throw new ProcessingError("invalid-options", `Radio group "${draft.name}" has duplicate options.`);
    }
  }
  if (draft.type === "dropdown") {
    const options = (draft.options ?? []).map((option) => option.trim()).filter(Boolean);
    if (options.length < 1 || options.length > PDF_FORM_LIMITS.dropdownOptions) {
      throw new ProcessingError("invalid-options", `Dropdown "${draft.name}" needs 1–${PDF_FORM_LIMITS.dropdownOptions} options.`);
    }
    if (new Set(options).size !== options.length) {
      throw new ProcessingError("invalid-options", `Dropdown "${draft.name}" has duplicate options.`);
    }
  }
}

export async function createPdfForm(
  input: PdfBytesInput | null,
  drafts: FormFieldDraft[],
): Promise<ProcessingResult> {
  if (drafts.length === 0) {
    throw new ProcessingError("invalid-options", "Add at least one form field.");
  }
  if (drafts.length > PDF_FORM_LIMITS.creationFields) {
    throw new ProcessingError("too-many-files", `Create at most ${PDF_FORM_LIMITS.creationFields} fields per run.`);
  }
  let document: PDFDocument;
  if (input) {
    document = await loadPdfDocument(input.bytes);
  } else {
    document = await PDFDocument.create();
    document.addPage([595.28, 841.89]);
  }
  const pageCount = document.getPageCount();
  const form = document.getForm();
  if (form.hasXFA()) {
    throw new ProcessingError("invalid-options", "This PDF uses XFA forms. XFA editing is not supported.");
  }
  const existingNames = new Set(form.getFields().map((field) => field.getName()));
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();

  for (const draft of drafts) {
    validateDraft(draft, pageCount, existingNames);
    const page: PDFPage = pages[draft.pageNumber - 1];
    const pageWidth = page.getWidth();
    const pageHeight = page.getHeight();
    if (draft.x + draft.width > pageWidth || draft.y + draft.height > pageHeight) {
      throw new ProcessingError(
        "invalid-options",
        `Field "${draft.name}" is outside page ${draft.pageNumber}. Use coordinates within the page bounds.`,
      );
    }
    const name = draft.name.trim();
    if (draft.type === "text") {
      const field = form.createTextField(name);
      if (draft.maxLength && draft.maxLength > 0) field.setMaxLength(draft.maxLength);
      field.setText(typeof draft.defaultValue === "string" ? draft.defaultValue : "");
      if (draft.required) field.enableRequired();
      field.addToPage(page, { x: draft.x, y: draft.y, width: draft.width, height: draft.height, font });
    } else if (draft.type === "checkbox") {
      const field = form.createCheckBox(name);
      if (draft.defaultValue === true) field.check();
      if (draft.required) field.enableRequired();
      field.addToPage(page, { x: draft.x, y: draft.y, width: draft.width, height: draft.height });
    } else if (draft.type === "radio") {
      const options = (draft.options ?? []).map((option) => option.trim()).filter(Boolean);
      const field = form.createRadioGroup(name);
      if (draft.required) field.enableRequired();
      for (let index = 0; index < options.length; index += 1) {
        const optionY = draft.y - index * (draft.height + 8);
        if (optionY < 0) {
          throw new ProcessingError("invalid-options", `Radio group "${name}" does not fit on page ${draft.pageNumber}.`);
        }
        field.addOptionToPage(options[index], page, {
          x: draft.x,
          y: optionY,
          width: draft.width,
          height: draft.height,
        });
      }
      if (typeof draft.defaultValue === "string" && options.includes(draft.defaultValue)) {
        field.select(draft.defaultValue);
      }
    } else {
      const options = (draft.options ?? []).map((option) => option.trim()).filter(Boolean);
      const field = form.createDropdown(name);
      field.setOptions(options);
      if (typeof draft.defaultValue === "string" && options.includes(draft.defaultValue)) {
        field.select(draft.defaultValue);
      }
      if (draft.required) field.enableRequired();
      field.addToPage(page, { x: draft.x, y: draft.y, width: draft.width, height: draft.height, font });
    }
    existingNames.add(name);
  }

  await updateAppearances(document, form);
  const bytes = await saveAndVerify(document, pageCount);
  const verified = await PDFDocument.load(bytes, { updateMetadata: false });
  const verifiedForm = verified.getForm();
  for (const draft of drafts) {
    const field = verifiedForm.getFieldMaybe(draft.name.trim());
    if (!field) {
      throw new ProcessingError("no-output", `The created field "${draft.name}" was not found after saving.`);
    }
  }
  return {
    files: [
      {
        name: safeOutputName(input?.name ?? "apos-form.pdf", "-created-form"),
        bytes,
        mimeType: "application/pdf",
      },
    ],
    summary: {
      fieldCount: drafts.length,
      pageCount,
      createdCount: drafts.length,
      xfa: false,
    },
  };
}
