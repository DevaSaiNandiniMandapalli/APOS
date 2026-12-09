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
import { inspectSelectedPdf, toProcessingInput, type SelectedPdf } from "@/core/pdf/selected-pdf";
import {
  inspectPdfFormBytes,
  validateFormValues,
  type PdfFormInspection,
  type PdfFormValue,
  type PdfFormValues,
} from "@/core/pdf/forms";
import {
  FormFieldEditor,
  FormFileCard,
  XfaWarning,
} from "./FormShared";

function initialValues(inspection: PdfFormInspection): PdfFormValues {
  const values: PdfFormValues = {};
  for (const field of inspection.fields) {
    if (field.supported) values[field.name] = field.value;
  }
  return values;
}

export function FillPdfFormTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [inspection, setInspection] = useState<PdfFormInspection | null>(null);
  const [values, setValues] = useState<PdfFormValues>({});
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
  const validationErrors = useMemo(
    () => (inspection ? validateFormValues(inspection, values) : []),
    [inspection, values],
  );
  const visibleFields = useMemo(() => {
    if (!inspection) return [];
    if (pageFilter === "all") return inspection.fields;
    return inspection.fields.filter(
      (field) => field.pageNumbers.length === 0 || field.pageNumbers.includes(pageFilter),
    );
  }, [inspection, pageFilter]);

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
      setValues(initialValues(inspected));
      setPageFilter("all");
    } catch (cause) {
      setSelected(null);
      setInspection(null);
      setValues({});
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    reset();
    setSelected(null);
    setInspection(null);
    setValues({});
    setFileError(null);
    setPageFilter("all");
  };

  const fill = async () => {
    if (!selected || !inspection) return;
    if (inspection.hasXFA) {
      setFileError(toConversionError(new Error("XFA forms are not supported by APOS.")));
      return;
    }
    if (supportedFields.length === 0) {
      setFileError(toConversionError(new Error("This PDF has no supported AcroForm fields.")));
      return;
    }
    if (validationErrors.length > 0) {
      setFileError(toConversionError(new Error(validationErrors.join(" "))));
      return;
    }
    try {
      const input = await toProcessingInput(selected);
      await run("fill-form", [input], { values });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Fill PDF Forms"
      description="Detect existing AcroForm fields, fill text, checkbox, radio and dropdown fields, validate required values, and download an editable filled PDF."
      icon="FilePenLine"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)}, {PROCESSING_LIMITS.maxPagesPerFile} pages
          and 500 fields. AcroForm only; XFA, signature and unsupported fields are preserved, not claimed as editable.
        </>
      }
      aside={
        <>
          <ConversionPrivacyDisclosure mode="browser" />
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Supported fields</h2>
            <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
              <li>Text fields, including multiline fields.</li>
              <li>Checkboxes.</li>
              <li>Radio groups.</li>
              <li>Dropdowns.</li>
              <li>Required-field validation before saving.</li>
              <li>Fields remain editable in the downloaded PDF.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">Not supported</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              XFA forms, signature fields, buttons and list boxes are not edited.
              They are preserved where the PDF engine can carry them, and shown as
              unsupported rather than silently removed.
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
                <p className="text-[13px] font-medium text-text">Filled form is ready</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {String(result.summary?.filledCount ?? 0)} of{" "}
                  {String(result.summary?.fieldCount ?? 0)} fields updated. The
                  output was reopened and filled values were verified.
                </p>
              </div>
            </div>
          </Card>
          <DownloadPanel
            files={result.files}
            onReset={clearAll}
            title="Filled PDF form is ready"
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
          description="The file is read locally; no upload is required."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF form"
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
              <Badge tone={validationErrors.length > 0 ? "warning" : "success"}>
                {validationErrors.length > 0
                  ? `${validationErrors.length} validation issue${validationErrors.length === 1 ? "" : "s"}`
                  : "Ready to fill"}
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
                an unsupported XFA form. No fake fields are shown.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {visibleFields.map((field) => (
                <FormFieldEditor
                  key={field.name}
                  field={field}
                  value={values[field.name]}
                  onChange={(value: PdfFormValue) =>
                    setValues((current) => ({ ...current, [field.name]: value }))
                  }
                />
              ))}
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
                {unsupportedFields.map((field) => field.name).join(", ")}. These
                fields are not edited or removed.
              </p>
            </Card>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fill()}
              disabled={
                running ||
                inspection.hasXFA ||
                supportedFields.length === 0 ||
                validationErrors.length > 0
              }
              className={buttonClasses("primary", "md")}
            >
              <Icon name="FilePenLine" className="size-4" />
              Fill and download PDF
            </button>
            <span className="text-[11px] text-faint">
              Fields remain editable after download. No flattening is applied.
            </span>
          </div>
        </>
      )}
    </ToolShell>
  );
}
