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
  type FormFieldDraft,
  type FormFieldType,
  type PdfFormInspection,
} from "@/core/pdf/forms";
import { XfaWarning } from "./FormShared";

interface DraftState {
  id: string;
  type: FormFieldType;
  name: string;
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  required: boolean;
  defaultValue?: string | boolean;
  optionsText: string;
  maxLength?: number;
}

const BLANK_SIZE = { width: 595.28, height: 841.89 };

const TYPE_META: Record<FormFieldType, { label: string; width: number; height: number }> = {
  text: { label: "Text field", width: 240, height: 26 },
  checkbox: { label: "Checkbox", width: 20, height: 20 },
  radio: { label: "Radio group", width: 18, height: 18 },
  dropdown: { label: "Dropdown", width: 200, height: 26 },
};

function parseOptions(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((option) => option.trim())
    .filter(Boolean);
}

function nextDraftName(type: FormFieldType, drafts: DraftState[]): string {
  const prefix = type === "text" ? "text" : type;
  let index = 1;
  const names = new Set(drafts.map((draft) => draft.name));
  while (names.has(`${prefix}${index}`)) index += 1;
  return `${prefix}${index}`;
}

function newDraft(type: FormFieldType, drafts: DraftState[], pageNumber = 1): DraftState {
  const meta = TYPE_META[type];
  const slot = drafts.length % 8;
  const column = Math.floor(drafts.length / 8) % 2;
  return {
    id: crypto.randomUUID(),
    type,
    name: nextDraftName(type, drafts),
    pageNumber,
    x: 50 + column * 270,
    y: Math.max(55, 720 - slot * 70),
    width: meta.width,
    height: meta.height,
    required: false,
    defaultValue: type === "checkbox" ? false : "",
    optionsText: type === "radio" || type === "dropdown" ? "Option 1\nOption 2" : "",
    maxLength: type === "text" ? 200 : undefined,
  };
}

function toFormDrafts(drafts: DraftState[]): FormFieldDraft[] {
  return drafts.map((draft) => ({
    type: draft.type,
    name: draft.name.trim(),
    pageNumber: draft.pageNumber,
    x: draft.x,
    y: draft.y,
    width: draft.width,
    height: draft.height,
    required: draft.required,
    defaultValue: draft.defaultValue,
    options:
      draft.type === "radio" || draft.type === "dropdown"
        ? parseOptions(draft.optionsText)
        : undefined,
    maxLength: draft.type === "text" ? draft.maxLength : undefined,
  }));
}

function validateCreate(
  drafts: DraftState[],
  pageCount: number,
  pageSize: (pageNumber: number) => { width: number; height: number },
  existingNames: Set<string>,
): string[] {
  const errors: string[] = [];
  if (drafts.length === 0) errors.push("Add at least one form field.");
  if (drafts.length > PDF_FORM_LIMITS.creationFields) {
    errors.push(`Create at most ${PDF_FORM_LIMITS.creationFields} fields per run.`);
  }
  const names = new Set<string>();

  drafts.forEach((draft, index) => {
    const label = draft.name.trim() || `Field ${index + 1}`;
    const name = draft.name.trim();
    if (!name) {
      errors.push(`Field ${index + 1} needs a name.`);
    } else {
      if (name.length > PDF_FORM_LIMITS.nameLength) {
        errors.push(`${label} has a name longer than ${PDF_FORM_LIMITS.nameLength} characters.`);
      }
      if (name.includes(".")) {
        errors.push(`${label} uses a nested/dotted name. Use a flat field name.`);
      }
      if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) {
        errors.push(`${label} has unsupported characters in its name.`);
      }
      if (names.has(name) || existingNames.has(name)) {
        errors.push(`The field name "${name}" already exists in this form.`);
      }
      names.add(name);
    }

    if (!Number.isInteger(draft.pageNumber) || draft.pageNumber < 1 || draft.pageNumber > pageCount) {
      errors.push(`${label} must be placed on a page between 1 and ${pageCount}.`);
    }
    if (
      !Number.isFinite(draft.x) ||
      !Number.isFinite(draft.y) ||
      !Number.isFinite(draft.width) ||
      !Number.isFinite(draft.height) ||
      draft.x < 0 ||
      draft.y < 0 ||
      draft.width <= 0 ||
      draft.height <= 0
    ) {
      errors.push(`${label} needs a positive position and size.`);
    } else if (
      Number.isInteger(draft.pageNumber) &&
      draft.pageNumber >= 1 &&
      draft.pageNumber <= pageCount
    ) {
      const size = pageSize(draft.pageNumber);
      if (draft.x + draft.width > size.width + 0.01 || draft.y + draft.height > size.height + 0.01) {
        errors.push(`${label} is outside page ${draft.pageNumber}.`);
      }
    }

    if (draft.type === "radio" || draft.type === "dropdown") {
      const options = parseOptions(draft.optionsText);
      const minimum = draft.type === "radio" ? 2 : 1;
      const maximum =
        draft.type === "radio" ? PDF_FORM_LIMITS.radioOptions : PDF_FORM_LIMITS.dropdownOptions;
      if (options.length < minimum || options.length > maximum) {
        errors.push(
          `${label} needs ${minimum}–${maximum} options, one per line.`,
        );
      }
      if (new Set(options).size !== options.length) {
        errors.push(`${label} has duplicate options.`);
      }
      if (
        typeof draft.defaultValue === "string" &&
        draft.defaultValue &&
        !options.includes(draft.defaultValue)
      ) {
        errors.push(`${label} has a default value that is not one of its options.`);
      }
      if (draft.type === "radio" && options.length > 0 && Number.isFinite(draft.y)) {
        const lastY = draft.y - (options.length - 1) * (draft.height + 8);
        if (lastY < 0) {
          errors.push(`${label} has too many options to fit above the bottom of page ${draft.pageNumber}.`);
        }
      }
    }

    if (draft.type === "text") {
      if (draft.maxLength !== undefined && draft.maxLength !== 0) {
        if (!Number.isInteger(draft.maxLength) || draft.maxLength < 1 || draft.maxLength > PDF_FORM_LIMITS.textLength) {
          errors.push(`${label} has an invalid maximum length.`);
        } else if (
          typeof draft.defaultValue === "string" &&
          draft.defaultValue.length > draft.maxLength
        ) {
          errors.push(`${label} has a default value longer than its maximum length.`);
        }
      }
    }
  });

  return errors;
}

function PlacementPreview({
  drafts,
  pageNumber,
  pageWidth,
  pageHeight,
  pageCount,
  onPageChange,
}: {
  drafts: DraftState[];
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  const visible = drafts.filter((draft) => draft.pageNumber === pageNumber);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold text-text">Placement preview</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            Schematic only. Coordinates are in PDF points from the bottom-left of the page.
          </p>
        </div>
        {pageCount > 1 ? (
          <label className="flex items-center gap-1.5 text-[11px] text-muted">
            Page
            <select
              value={pageNumber}
              onChange={(event) => onPageChange(Number(event.target.value))}
              className="h-8 rounded-[6px] border border-border bg-surface px-2 text-[11.5px] text-text outline-none focus:border-accent/50"
              aria-label="Preview page"
            >
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
                <option key={page} value={page}>
                  {page}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div className="mt-2 flex justify-center rounded-[8px] border border-border bg-surface-3/40 p-3">
        <div
          className="relative w-full max-w-[360px] overflow-hidden rounded-[3px] border border-border-strong bg-white shadow-[var(--shadow-sm)]"
          style={{ aspectRatio: `${pageWidth} / ${pageHeight}` }}
        >
          {visible.length === 0 ? (
            <p className="absolute inset-0 flex items-center justify-center px-3 text-center text-[10.5px] text-neutral-500">
              No fields on this page
            </p>
          ) : (
            visible.map((draft) => {
              const left = (draft.x / pageWidth) * 100;
              const top = ((pageHeight - draft.y - draft.height) / pageHeight) * 100;
              const width = (draft.width / pageWidth) * 100;
              const height = (draft.height / pageHeight) * 100;
              const options =
                draft.type === "radio" || draft.type === "dropdown"
                  ? parseOptions(draft.optionsText)
                  : [];
              const optionStep = draft.type === "radio" ? ((draft.height + 8) / pageHeight) * 100 : 0;
              return (
                <div key={draft.id}>
                  <div
                    title={`${draft.name} (${TYPE_META[draft.type].label})`}
                    className="absolute rounded-[2px] border border-red-500/70 bg-red-500/10"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: `${Math.max(width, 1.5)}%`,
                      height: `${Math.max(height, 1.2)}%`,
                    }}
                  />
                  {draft.type === "radio"
                    ? options.slice(1).map((option, index) => (
                        <div
                          key={`${draft.id}-${option}`}
                          className="absolute rounded-[2px] border border-red-500/60 bg-red-500/10"
                          style={{
                            left: `${left}%`,
                            top: `${top + optionStep * (index + 1)}%`,
                            width: `${Math.max(width, 1.5)}%`,
                            height: `${Math.max(height, 1.2)}%`,
                          }}
                        />
                      ))
                    : null}
                  <span
                    className="absolute max-w-[45%] truncate text-[7px] font-medium text-neutral-700"
                    style={{ left: `${Math.min(left + width + 0.8, 55)}%`, top: `${top}%` }}
                  >
                    {draft.name}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function CreatePdfFormTool() {
  const [source, setSource] = useState<"blank" | "upload" | null>(null);
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [inspection, setInspection] = useState<PdfFormInspection | null>(null);
  const [drafts, setDrafts] = useState<DraftState[]>([]);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const pageCount = selected?.pageCount ?? (source === "blank" ? 1 : 0);
  const pageSize = (pageNumber: number) => {
    const page = selected?.inspection.pages[pageNumber - 1];
    return page ? { width: page.width, height: page.height } : BLANK_SIZE;
  };
  const existingNames = useMemo(
    () => new Set(inspection?.fields.map((field) => field.name) ?? []),
    [inspection],
  );
  const validationErrors = useMemo(
    () =>
      source
        ? validateCreate(drafts, pageCount, pageSize, existingNames)
        : ["Choose a blank page or upload a PDF."],
    // pageSize is derived from the current source and page count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, drafts, pageCount, existingNames],
  );
  const preview = pageSize(previewPage);
  const previewDrafts = drafts.filter((draft) => draft.pageNumber === previewPage);

  const startBlank = () => {
    reset();
    setSource("blank");
    setSelected(null);
    setInspection(null);
    setFileError(null);
    setPreviewPage(1);
    setDrafts([newDraft("text", [], 1)]);
  };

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
      setSource("upload");
      setSelected(selectedPdf);
      setInspection(inspected);
      setDrafts([]);
      setPreviewPage(1);
    } catch (cause) {
      setSource(null);
      setSelected(null);
      setInspection(null);
      setDrafts([]);
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    reset();
    setSource(null);
    setSelected(null);
    setInspection(null);
    setDrafts([]);
    setFileError(null);
    setPreviewPage(1);
  };

  const updateDraft = (id: string, patch: Partial<DraftState>) => {
    setDrafts((current) =>
      current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)),
    );
  };

  const addField = (type: FormFieldType) => {
    setDrafts((current) => [...current, newDraft(type, current, previewPage)]);
  };

  const removeField = (id: string) => {
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  };

  const create = async () => {
    if (!source) {
      setFileError(toConversionError(new Error("Choose a blank page or upload a PDF.")));
      return;
    }
    if (selected && inspection?.hasXFA) {
      setFileError(toConversionError(new Error("XFA forms are not supported by APOS.")));
      return;
    }
    if (validationErrors.length > 0) {
      setFileError(toConversionError(new Error(validationErrors.join(" "))));
      return;
    }
    try {
      const files = selected ? [await toProcessingInput(selected)] : [];
      await run("create-form", files, { fields: toFormDrafts(drafts) });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Create PDF Forms"
      description="Add real interactive AcroForm text fields, checkboxes, radio groups and dropdowns to a blank page or an existing PDF, position them, preview the layout, and download a working form."
      icon="FilePlus2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)}, {PROCESSING_LIMITS.maxPagesPerFile} pages
          and {PDF_FORM_LIMITS.creationFields} new fields per run. Coordinates use PDF points
          from the bottom-left. AcroForm only; XFA is not created.
        </>
      }
      aside={
        <>
          <ConversionPrivacyDisclosure mode="browser" />
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Real PDF fields</h2>
            <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
              <li>Fields are written into the AcroForm dictionary.</li>
              <li>Text, checkbox, radio and dropdown types are supported.</li>
              <li>Required flags and default values are written.</li>
              <li>Radio options are placed vertically below the given position.</li>
              <li>The output is reopened and every field is checked.</li>
              <li>Fields stay interactive in compatible PDF readers.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">Limitations</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              No XFA, JavaScript actions, signature fields, list boxes or push
              buttons are created. Nested/dotted field names are rejected. Existing
              unsupported fields in an uploaded PDF are preserved, not edited.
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
                <p className="text-[13px] font-medium text-text">Interactive form is ready</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {String(result.summary?.createdCount ?? 0)} field
                  {Number(result.summary?.createdCount ?? 0) === 1 ? "" : "s"} created on{" "}
                  {String(result.summary?.pageCount ?? pageCount)} page
                  {Number(result.summary?.pageCount ?? pageCount) === 1 ? "" : "s"}. The
                  output was reopened and every field was found.
                </p>
              </div>
            </div>
          </Card>
          <DownloadPanel
            files={result.files}
            onReset={clearAll}
            title="Created PDF form is ready"
          />
        </div>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!source ? (
        <ToolStep
          step={1}
          title="Choose where the form lives"
          description="Start with a genuinely blank A4 page or add fields to an existing PDF. Both stay in this browser tab."
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-[9px] border border-border bg-surface-2 p-3">
              <p className="text-[13px] font-medium text-text">Blank A4 document</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                One empty 595 × 842 pt page. No template or decorative fields are
                added.
              </p>
              <button
                type="button"
                onClick={startBlank}
                disabled={loadingFile || running}
                className={buttonClasses("secondary", "sm", "mt-3")}
              >
                <Icon name="Plus" className="size-3.5" />
                Start with a blank page
              </button>
            </div>
            <div className="rounded-[9px] border border-border bg-surface-2 p-3">
              <p className="text-[13px] font-medium text-text">Existing PDF</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                Keep the existing pages and content, then add new fields. Existing
                supported fields are detected; unsupported fields are preserved.
              </p>
              <div className="mt-3">
                <PdfDropzone
                  onFiles={(files) => void addFile(files)}
                  disabled={loadingFile || running}
                  title="Drop a PDF"
                  hint="Choose a PDF to add fields to"
                />
              </div>
            </div>
          </div>
          {loadingFile ? <p className="mt-2 text-[11.5px] text-muted">Reading PDF.</p> : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name={selected ? "FileText" : "Plus"} className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-text">
                  {selected?.name ?? "Blank A4 document"}
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {selected
                    ? `${formatBytes(selected.size)} · ${selected.pageCount} page${selected.pageCount === 1 ? "" : "s"} · PDF ${selected.pdfVersion}`
                    : `595 × 842 pt · 1 page`}
                  {" · "}
                  {drafts.length} field{drafts.length === 1 ? "" : "s"}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge tone="success">Browser-local</Badge>
                  {inspection?.hasForm ? <Badge tone="info">Existing AcroForm</Badge> : null}
                  {inspection?.hasXFA ? <Badge tone="warning">XFA present</Badge> : null}
                </div>
              </div>
              <button
                type="button"
                onClick={clearAll}
                disabled={running}
                className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
              >
                Change source
              </button>
            </div>
          </Card>
          {inspection?.hasXFA ? <XfaWarning /> : null}

          {selected ? (
            <Card>
              <h2 className="text-[13px] font-semibold text-text">Source pages</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Page content is preserved. New widgets are added on top.
              </p>
              <div className="mt-2 max-w-xl">
                <PdfThumbnailGrid file={selected.file} maxPages={8} compact label="Source pages" />
              </div>
            </Card>
          ) : null}

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold text-text">New fields</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Each draft becomes a real AcroForm field when you create the PDF.
                </p>
              </div>
              <Badge tone={validationErrors.length > 0 ? "warning" : "success"}>
                {validationErrors.length > 0
                  ? `${validationErrors.length} issue${validationErrors.length === 1 ? "" : "s"}`
                  : `${drafts.length} ready`}
              </Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["text", "checkbox", "radio", "dropdown"] as FormFieldType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addField(type)}
                  disabled={running || drafts.length >= PDF_FORM_LIMITS.creationFields}
                  className={buttonClasses("secondary", "sm")}
                >
                  <Icon name="Plus" className="size-3.5" />
                  Add {TYPE_META[type].label.toLowerCase()}
                </button>
              ))}
            </div>
            {drafts.length === 0 ? (
              <p className="mt-3 rounded-[7px] border border-dashed border-border bg-surface-2 px-3 py-4 text-center text-[11.5px] text-muted">
                No new fields yet. Use the buttons above to add one.
              </p>
            ) : null}
          </Card>

          {drafts.map((draft, index) => {
            const options = parseOptions(draft.optionsText);
            const defaultId = `field-default-${draft.id}`;
            return (
              <Card key={draft.id} data-field-index={index + 1}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Badge tone="accent">{TYPE_META[draft.type].label}</Badge>
                    <span className="truncate text-[12px] font-medium text-text">
                      {draft.name || `Field ${index + 1}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeField(draft.id)}
                    disabled={running}
                    className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11px]")}
                    aria-label={`Remove field ${index + 1}`}
                  >
                    Remove
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <label className="col-span-2 block sm:col-span-3 lg:col-span-2">
                    <span className="text-[10.5px] font-medium text-faint">Field name</span>
                    <input
                      type="text"
                      value={draft.name}
                      maxLength={PDF_FORM_LIMITS.nameLength}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { name: event.target.value })}
                      className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                      aria-label={`Field name ${index + 1}`}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Page</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, pageCount)}
                      step={1}
                      value={draft.pageNumber}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { pageNumber: Number(event.target.value) })}
                      className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                      aria-label={`Field page ${index + 1}`}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">X (left)</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={draft.x}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { x: Number(event.target.value) })}
                      className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                      aria-label={`Field X ${index + 1}`}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Y (bottom)</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={draft.y}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { y: Number(event.target.value) })}
                      className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                      aria-label={`Field Y ${index + 1}`}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Width</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={draft.width}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { width: Number(event.target.value) })}
                      className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                      aria-label={`Field width ${index + 1}`}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Height</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={draft.height}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { height: Number(event.target.value) })}
                      className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                      aria-label={`Field height ${index + 1}`}
                    />
                  </label>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {draft.type === "text" ? (
                    <>
                      <label className="block">
                        <span className="text-[10.5px] font-medium text-faint">Default value</span>
                        <input
                          type="text"
                          value={typeof draft.defaultValue === "string" ? draft.defaultValue : ""}
                          disabled={running}
                          onChange={(event) => updateDraft(draft.id, { defaultValue: event.target.value })}
                          className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                          aria-label={`Field default ${index + 1}`}
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] font-medium text-faint">Maximum length (optional)</span>
                        <input
                          type="number"
                          min={1}
                          max={PDF_FORM_LIMITS.textLength}
                          step={1}
                          value={draft.maxLength ?? 0}
                          disabled={running}
                          onChange={(event) =>
                            updateDraft(draft.id, {
                              maxLength: event.target.value === "" ? undefined : Number(event.target.value),
                            })
                          }
                          className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                          aria-label={`Field max length ${index + 1}`}
                        />
                      </label>
                    </>
                  ) : null}

                  {draft.type === "checkbox" ? (
                    <label className="flex items-center gap-2 text-[12px] text-muted">
                      <input
                        type="checkbox"
                        checked={draft.defaultValue === true}
                        disabled={running}
                        onChange={(event) => updateDraft(draft.id, { defaultValue: event.target.checked })}
                        className="size-4 accent-[var(--color-accent)]"
                        aria-label={`Field default checked ${index + 1}`}
                      />
                      Checked by default
                    </label>
                  ) : null}

                  {draft.type === "radio" || draft.type === "dropdown" ? (
                    <>
                      <label className="block">
                        <span className="text-[10.5px] font-medium text-faint">Options (one per line)</span>
                        <textarea
                          value={draft.optionsText}
                          rows={4}
                          disabled={running}
                          onChange={(event) => updateDraft(draft.id, { optionsText: event.target.value })}
                          className="mt-0.5 w-full rounded-[6px] border border-border bg-surface px-2 py-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                          aria-label={`Field options ${index + 1}`}
                        />
                      </label>
                      <label className="block" htmlFor={defaultId}>
                        <span className="text-[10.5px] font-medium text-faint">Default option</span>
                        <select
                          id={defaultId}
                          value={typeof draft.defaultValue === "string" ? draft.defaultValue : ""}
                          disabled={running}
                          onChange={(event) => updateDraft(draft.id, { defaultValue: event.target.value })}
                          className="mt-0.5 h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
                          aria-label={`Field default ${index + 1}`}
                        >
                          <option value="">— No default —</option>
                          {options.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-[12px] text-muted">
                    <input
                      type="checkbox"
                      checked={draft.required}
                      disabled={running}
                      onChange={(event) => updateDraft(draft.id, { required: event.target.checked })}
                      className="size-4 accent-[var(--color-accent)]"
                      aria-label={`Field required ${index + 1}`}
                    />
                    Required
                  </label>
                  <span className="text-[10.5px] text-faint">
                    {draft.type === "radio"
                      ? "Options stack vertically below Y."
                      : "Placement is in PDF points from the bottom-left."}
                  </span>
                </div>
              </Card>
            );
          })}

          {drafts.length > 0 ? (
            <Card>
              <PlacementPreview
                drafts={drafts}
                pageNumber={previewPage}
                pageWidth={preview.width}
                pageHeight={preview.height}
                pageCount={Math.max(1, pageCount)}
                onPageChange={setPreviewPage}
              />
              {previewDrafts.length !== drafts.length ? (
                <p className="mt-2 text-[10.5px] text-faint">
                  Showing {previewDrafts.length} of {drafts.length} fields on page {previewPage}.
                </p>
              ) : null}
            </Card>
          ) : null}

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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void create()}
              disabled={
                running ||
                drafts.length === 0 ||
                validationErrors.length > 0 ||
                Boolean(inspection?.hasXFA)
              }
              className={buttonClasses("primary", "md")}
            >
              <Icon name="FilePlus2" className="size-4" />
              Create interactive PDF
            </button>
            <span className="text-[11px] text-faint">
              Writes real AcroForm fields, not flattened page graphics.
            </span>
          </div>
        </>
      )}
    </ToolShell>
  );
}
