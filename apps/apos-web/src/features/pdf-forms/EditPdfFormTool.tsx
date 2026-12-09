import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { validatePdfFile } from "@/core/files/file-validator";
import {
  inspectSelectedPdf,
  toProcessingInput,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";
import {
  inspectPdfFormBytes,
  PDF_FORM_LIMITS,
  type FormFieldEdit,
  type PdfFormField,
  type PdfFormInspection,
  type PdfFormValue,
} from "@/core/pdf/forms";
import {
  FormFieldBadge,
  FormFieldSummary,
  FormFileCard,
  FormValueControl,
  XfaWarning,
} from "./FormShared";

interface EditDraft {
  newName: string;
  value: PdfFormValue;
  required: boolean;
  readOnly: boolean;
  remove: boolean;
}

function initialDrafts(inspection: PdfFormInspection): Record<string, EditDraft> {
  const drafts: Record<string, EditDraft> = {};
  for (const field of inspection.fields) {
    if (!field.supported) continue;
    drafts[field.name] = {
      newName: field.name,
      value: field.value,
      required: field.required,
      readOnly: field.readOnly,
      remove: false,
    };
  }
  return drafts;
}

function valuesEqual(left: PdfFormValue, right: PdfFormValue): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false;
    return left.length === right.length && left.every((item, index) => item === right[index]);
  }
  return left === right;
}

function finalName(field: PdfFormField, draft: EditDraft | undefined): string {
  return (draft?.newName ?? field.name).trim();
}

function validateDrafts(
  inspection: PdfFormInspection,
  drafts: Record<string, EditDraft>,
): string[] {
  const errors: string[] = [];
  const names = new Map<string, string>();

  for (const field of inspection.fields) {
    const draft = drafts[field.name];
    if (field.supported && draft?.remove) continue;
    const name = field.supported ? finalName(field, draft) : field.name;
    if (names.has(name)) {
      errors.push(`The field name "${name}" is used more than once.`);
    } else {
      names.set(name, field.name);
    }
  }

  for (const field of inspection.fields) {
    if (!field.supported) continue;
    const draft = drafts[field.name];
    if (!draft || draft.remove) continue;
    const name = draft.newName.trim();
    if (!name) {
      errors.push(`Field "${field.name}" needs a name.`);
      continue;
    }
    if (name.length > PDF_FORM_LIMITS.nameLength) {
      errors.push(`Field "${field.name}" has a name longer than ${PDF_FORM_LIMITS.nameLength} characters.`);
    }
    if (name !== field.name && name.includes(".")) {
      errors.push(`Renaming "${field.name}" to a nested name is not supported. Use a flat name.`);
    }
    if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) {
      errors.push(`Field "${field.name}" has unsupported characters in its name.`);
    }
    if (field.kind === "text") {
      if (typeof draft.value !== "string") {
        errors.push(`Field "${field.name}" must contain text.`);
      } else if (draft.value.length > PDF_FORM_LIMITS.textLength) {
        errors.push(`Field "${field.name}" is longer than ${PDF_FORM_LIMITS.textLength} characters.`);
      } else if (field.maxLength !== undefined && draft.value.length > field.maxLength) {
        errors.push(`Field "${field.name}" accepts at most ${field.maxLength} characters.`);
      }
    }
    if (field.kind === "checkbox" && typeof draft.value !== "boolean") {
      errors.push(`Field "${field.name}" must be checked or unchecked.`);
    }
    if (
      (field.kind === "radio" || field.kind === "dropdown") &&
      typeof draft.value === "string" &&
      draft.value &&
      field.options.length > 0 &&
      !field.options.includes(draft.value)
    ) {
      errors.push(`Field "${field.name}" does not contain the option "${draft.value}".`);
    }
  }

  return errors;
}

function changesFor(
  inspection: PdfFormInspection,
  drafts: Record<string, EditDraft>,
): FormFieldEdit[] {
  const edits: FormFieldEdit[] = [];
  for (const field of inspection.fields) {
    if (!field.supported) continue;
    const draft = drafts[field.name];
    if (!draft) continue;
    if (draft.remove) {
      edits.push({ name: field.name, remove: true });
      continue;
    }
    const edit: FormFieldEdit = { name: field.name };
    let changed = false;
    const name = draft.newName.trim();
    if (name !== field.name) {
      edit.newName = name;
      changed = true;
    }
    if (!valuesEqual(draft.value, field.value)) {
      edit.value = draft.value;
      changed = true;
    }
    if (draft.required !== field.required) {
      edit.required = draft.required;
      changed = true;
    }
    if (draft.readOnly !== field.readOnly) {
      edit.readOnly = draft.readOnly;
      changed = true;
    }
    if (changed) edits.push(edit);
  }
  return edits;
}

export function EditPdfFormTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [inspection, setInspection] = useState<PdfFormInspection | null>(null);
  const [drafts, setDrafts] = useState<Record<string, EditDraft>>({});
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [pageFilter, setPageFilter] = useState<number | "all">("all");
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const supportedFields = useMemo(
    () => inspection?.fields.filter((field) => field.supported) ?? [],
    [inspection],
  );
  const unsupportedFields = useMemo(
    () => inspection?.fields.filter((field) => !field.supported) ?? [],
    [inspection],
  );
  const visibleFields = useMemo(() => {
    if (!inspection) return [];
    if (pageFilter === "all") return inspection.fields;
    return inspection.fields.filter(
      (field) => field.pageNumbers.length === 0 || field.pageNumbers.includes(pageFilter),
    );
  }, [inspection, pageFilter]);
  const validationErrors = useMemo(
    () => (inspection ? validateDrafts(inspection, drafts) : []),
    [inspection, drafts],
  );
  const edits = useMemo(
    () => (inspection ? changesFor(inspection, drafts) : []),
    [inspection, drafts],
  );

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const selectedPdf = await inspectSelectedPdf(file);
      const input = await validatePdfFile(file);
      const inspected = await inspectPdfFormBytes(input.bytes);
      setSelected(selectedPdf);
      setInspection(inspected);
      setDrafts(initialDrafts(inspected));
      setPageFilter("all");
    } catch (cause) {
      setSelected(null);
      setInspection(null);
      setDrafts({});
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    reset();
    setSelected(null);
    setInspection(null);
    setDrafts({});
    setFileError(null);
    setPageFilter("all");
  };

  const updateDraft = (name: string, patch: Partial<EditDraft>) => {
    setDrafts((current) => ({
      ...current,
      [name]: { ...current[name], ...patch },
    }));
  };

  const save = async () => {
    if (!selected || !inspection) return;
    if (inspection.hasXFA) {
      setFileError(toConversionError(new Error("XFA forms are not supported by APOS.")));
      return;
    }
    if (supportedFields.length === 0) {
      setFileError(toConversionError(new Error("This PDF has no supported AcroForm fields to edit.")));
      return;
    }
    if (validationErrors.length > 0) {
      setFileError(toConversionError(new Error(validationErrors.join(" "))));
      return;
    }
    if (edits.length === 0) {
      setFileError(toConversionError(new Error("Make at least one field change before saving.")));
      return;
    }
    try {
      const input = await toProcessingInput(selected);
      await run("edit-form", [input], { edits });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Edit PDF Forms"
      description="Rename supported AcroForm fields, update values and properties, remove fields deliberately, and preserve unsupported fields instead of silently deleting them."
      icon="PenLine"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)}, {PROCESSING_LIMITS.maxPagesPerFile} pages
          and 500 fields. AcroForm only; XFA, signature, button and list-box fields are never edited.
        </>
      }
      aside={
        <>
          <ConversionPrivacyDisclosure mode="browser" />
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Safe editing</h2>
            <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
              <li>Flat, top-level field renaming only.</li>
              <li>Nested/dotted names cannot be renamed.</li>
              <li>Unsupported fields are preserved and listed.</li>
              <li>Removal is explicit and shown before saving.</li>
              <li>The output is reopened and verified.</li>
              <li>Page content is not rasterized or flattened.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">Not supported</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              XFA forms, signature fields, push buttons and list boxes are not
              edited. Existing digital signatures can be invalidated by changing
              any form bytes.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <div className="space-y-3">
          <Card className="border-success/30 bg-success-soft/40">
            <div className="flex items-start gap-2.5">
              <Icon name="Check" className="mt-0.5 size-4 text-success" />
              <div>
                <p className="text-[13px] font-medium text-text">Edited form is ready</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {String(result.summary?.updatedCount ?? 0)} field
                  {Number(result.summary?.updatedCount ?? 0) === 1 ? "" : "s"} updated
                  {Number(result.summary?.removedCount ?? 0) > 0
                    ? `, ${String(result.summary?.removedCount)} removed`
                    : ""}
                  {Number(result.summary?.unsupportedPreserved ?? 0) > 0
                    ? `, ${String(result.summary?.unsupportedPreserved)} unsupported preserved`
                    : ""}
                  . The output was reopened and checked.
                </p>
              </div>
            </div>
          </Card>
          <DownloadPanel
            files={result.files}
            onReset={clearAll}
            title="Edited PDF form is ready"
          />
        </div>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!selected || !inspection ? (
        <ToolStep
          step={1}
          title="Choose a PDF with form fields"
          description="The file is read locally. No upload is required."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF form to edit"
            hint="Choose a PDF with AcroForm fields"
          />
          {loadingFile ? <p className="mt-2 text-[11.5px] text-muted">Reading form fields.</p> : null}
        </ToolStep>
      ) : (
        <>
          <FormFileCard selected={selected} inspection={inspection} onReplace={clearAll} disabled={running} />
          {inspection.hasXFA ? <XfaWarning /> : null}

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold text-text">Form fields</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {inspection.supportedCount} supported
                  {inspection.unsupportedCount > 0
                    ? ` · ${inspection.unsupportedCount} unsupported/preserved`
                    : ""}
                </p>
              </div>
              <Badge tone={validationErrors.length > 0 ? "warning" : edits.length > 0 ? "success" : "neutral"}>
                {validationErrors.length > 0
                  ? `${validationErrors.length} issue${validationErrors.length === 1 ? "" : "s"}`
                  : edits.length > 0
                    ? `${edits.length} pending change${edits.length === 1 ? "" : "s"}`
                    : "No changes yet"}
              </Badge>
            </div>
            {inspection.pageCount > 1 ? (
              <label className="mt-2 block max-w-xs">
                <span className="text-[10.5px] font-medium text-faint">Show fields for page</span>
                <select
                  value={pageFilter}
                  onChange={(event) =>
                    setPageFilter(event.target.value === "all" ? "all" : Number(event.target.value))
                  }
                  className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[11.5px] text-text outline-none focus:border-accent/50"
                  aria-label="Show fields for page"
                >
                  <option value="all">All pages</option>
                  {Array.from({ length: inspection.pageCount }, (_, index) => index + 1).map((page) => (
                    <option key={page} value={page}>
                      Page {page}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="mt-2 max-w-xl">
              <PdfThumbnailGrid file={selected.file} maxPages={8} compact label="Form pages" />
            </div>
          </Card>

          {inspection.fields.length === 0 ? (
            <Card className="border-warning/30 bg-warning-soft/40">
              <p className="text-[12.5px] font-medium text-text">No AcroForm fields detected</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                This PDF has no editable AcroForm fields. It may be a flat scan or
                an unsupported XFA form. Nothing is invented or shown as editable.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {visibleFields.map((field) => {
                const draft = drafts[field.name];
                if (!field.supported || !draft) {
                  return (
                    <Card key={field.name}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <FormFieldSummary field={field} />
                        <FormFieldBadge field={field} />
                      </div>
                      <p className="mt-2 rounded-[6px] border border-warning/25 bg-warning-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-muted">
                        Preserved without changes. {field.unsupportedReason ?? "This field type is not editable in this phase."}
                      </p>
                    </Card>
                  );
                }
                return (
                  <Card
                    key={field.name}
                    data-field-name={field.name}
                    className={draft.remove ? "border-danger/30" : undefined}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <FormFieldSummary field={field} />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <FormFieldBadge field={field} />
                        <button
                          type="button"
                          onClick={() => updateDraft(field.name, { remove: !draft.remove })}
                          disabled={running}
                          className={buttonClasses(
                            draft.remove ? "secondary" : "ghost",
                            "sm",
                            "h-7 px-2 text-[11px]",
                          )}
                        >
                          {draft.remove ? "Undo removal" : "Remove field"}
                        </button>
                      </div>
                    </div>

                    {draft.remove ? (
                      <p className="mt-2 rounded-[6px] border border-danger/25 bg-danger-soft/40 px-2 py-1.5 text-[11px] text-danger">
                        This field will be removed from the saved PDF. The source
                        file is not changed.
                      </p>
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <label className="block">
                          <span className="text-[10.5px] font-medium text-faint">Field name</span>
                          <input
                            type="text"
                            value={draft.newName}
                            maxLength={PDF_FORM_LIMITS.nameLength}
                            disabled={running}
                            onChange={(event) => updateDraft(field.name, { newName: event.target.value })}
                            className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                            aria-label={`Rename ${field.name}`}
                          />
                          <span className="mt-1 block text-[10px] leading-relaxed text-faint">
                            Flat names only. Nested/dotted renames are rejected.
                          </span>
                        </label>
                        <div className="block">
                          <span className="text-[10.5px] font-medium text-faint">Current value</span>
                          <div className="mt-0.5">
                            <FormValueControl
                              field={field}
                              value={draft.value}
                              onChange={(value) => updateDraft(field.name, { value })}
                              disabled={running || draft.readOnly}
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 md:col-span-2">
                          <label className="flex items-center gap-2 text-[12px] text-muted">
                            <input
                              type="checkbox"
                              checked={draft.required}
                              disabled={running}
                              onChange={(event) => updateDraft(field.name, { required: event.target.checked })}
                              className="size-4 accent-[var(--color-accent)]"
                              aria-label={`Required ${field.name}`}
                            />
                            Required
                          </label>
                          <label className="flex items-center gap-2 text-[12px] text-muted">
                            <input
                              type="checkbox"
                              checked={draft.readOnly}
                              disabled={running}
                              onChange={(event) => updateDraft(field.name, { readOnly: event.target.checked })}
                              className="size-4 accent-[var(--color-accent)]"
                              aria-label={`Read-only ${field.name}`}
                            />
                            Read-only
                          </label>
                          {field.maxLength !== undefined ? (
                            <span className="text-[11px] text-faint">Max {field.maxLength} characters</span>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}

          {validationErrors.length > 0 ? (
            <Card className="border-warning/30 bg-warning-soft/40">
              <p className="text-[12px] font-medium text-text">Validation</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px] text-muted">
                {validationErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </Card>
          ) : null}

          {unsupportedFields.length > 0 ? (
            <Card>
              <p className="text-[12px] font-medium text-text">Preserved but unsupported</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                {unsupportedFields.map((field) => `${field.name} (${field.kind})`).join(", ")}.
                These fields are carried through without modification and are
                not included in the rename, remove or property controls.
              </p>
            </Card>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void save()}
              disabled={
                running ||
                inspection.hasXFA ||
                supportedFields.length === 0 ||
                validationErrors.length > 0 ||
                edits.length === 0
              }
              className={buttonClasses("primary", "md")}
            >
              <Icon name="PenLine" className="size-4" />
              Save edited form
            </button>
            <span className="text-[11px] text-faint">
              The output is reopened and checked before download.
            </span>
          </div>
        </>
      )}
    </ToolShell>
  );
}
