import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { formatBytes } from "@/core/engine/processing-limits";
import type { SelectedPdf } from "@/core/pdf/selected-pdf";
import type {
  PdfFormField,
  PdfFormFieldKind,
  PdfFormValue,
} from "@/core/pdf/forms";

const KIND_LABELS: Record<PdfFormFieldKind, string> = {
  text: "Text",
  checkbox: "Checkbox",
  radio: "Radio group",
  dropdown: "Dropdown",
  "option-list": "List box",
  button: "Button",
  signature: "Signature",
  unknown: "Unknown",
};

const KIND_TONES: Record<string, BadgeTone> = {
  text: "accent",
  checkbox: "info",
  radio: "info",
  dropdown: "info",
  "option-list": "warning",
  button: "neutral",
  signature: "neutral",
  unknown: "warning",
};

export function FormFileCard({
  selected,
  inspection,
  onReplace,
  disabled,
}: {
  selected: SelectedPdf;
  inspection: { pageCount: number; hasXFA: boolean };
  onReplace: () => void;
  disabled?: boolean;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
          <Icon name="FileText" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-text">{selected.name}</p>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {formatBytes(selected.size)} · {inspection.pageCount} page
            {inspection.pageCount === 1 ? "" : "s"} · PDF {selected.pdfVersion}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge tone="success">AcroForm inspected</Badge>
            {inspection.hasXFA ? <Badge tone="warning">XFA present</Badge> : null}
          </div>
        </div>
        <button
          type="button"
          onClick={onReplace}
          disabled={disabled}
          className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
        >
          Replace file
        </button>
      </div>
    </Card>
  );
}

export function FormFieldBadge({ field }: { field: PdfFormField }) {
  return (
    <Badge tone={KIND_TONES[field.kind] ?? "neutral"}>
      {KIND_LABELS[field.kind]}
    </Badge>
  );
}

export function FormFieldSummary({ field }: { field: PdfFormField }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[12.5px] font-medium text-text">{field.name}</p>
      <p className="mt-0.5 text-[10.5px] text-faint">
        {field.pageNumbers.length > 0
          ? `Page${field.pageNumbers.length > 1 ? "s" : ""} ${field.pageNumbers.join(", ")}`
          : "Page not mapped"}
        {field.required ? " · Required" : ""}
        {field.readOnly ? " · Read-only" : ""}
      </p>
    </div>
  );
}

export function FormValueControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: PdfFormField;
  value: PdfFormValue | undefined;
  onChange: (value: PdfFormValue) => void;
  disabled?: boolean;
}) {
  if (!field.supported) {
    return (
      <p className="rounded-[6px] border border-warning/25 bg-warning-soft/40 px-2 py-1.5 text-[11px] leading-relaxed text-muted">
        {field.unsupportedReason ?? "This field is preserved but cannot be edited here."}
      </p>
    );
  }
  const isDisabled = disabled || field.readOnly;
  if (field.kind === "checkbox") {
    return (
      <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted">
        <input
          type="checkbox"
          checked={value === true}
          disabled={isDisabled}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 accent-[var(--color-accent)]"
          aria-label={field.name}
        />
        {value === true ? "Checked" : "Unchecked"}
      </label>
    );
  }
  if (field.kind === "radio" || field.kind === "dropdown") {
    return (
      <select
        value={typeof value === "string" ? value : ""}
        disabled={isDisabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
        aria-label={field.name}
      >
        <option value="">— Not selected —</option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  if (field.kind === "text") {
    if (field.multiline) {
      return (
        <textarea
          value={typeof value === "string" ? value : ""}
          disabled={isDisabled}
          maxLength={field.maxLength}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          className="w-full rounded-[6px] border border-border bg-surface px-2 py-1.5 text-[12px] text-text outline-none focus:border-accent/50"
          aria-label={field.name}
        />
      );
    }
    return (
      <input
        type="text"
        value={typeof value === "string" ? value : ""}
        disabled={isDisabled}
        maxLength={field.maxLength}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text outline-none focus:border-accent/50"
        aria-label={field.name}
      />
    );
  }
  return null;
}

export function FormFieldEditor({
  field,
  value,
  onChange,
}: {
  field: PdfFormField;
  value: PdfFormValue | undefined;
  onChange: (value: PdfFormValue) => void;
}) {
  return (
    <div className="rounded-[8px] border border-border bg-surface-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-medium text-text">{field.name}</p>
          <p className="mt-0.5 text-[10.5px] text-faint">
            {field.required ? "Required" : "Optional"}
            {field.maxLength ? ` · Max ${field.maxLength}` : ""}
          </p>
        </div>
        <FormFieldBadge field={field} />
      </div>
      <div className="mt-2">
        <FormValueControl field={field} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

export function XfaWarning() {
  return (
    <Card className="border-warning/30 bg-warning-soft/40">
      <div className="flex items-start gap-2.5">
        <Icon name="AlertTriangle" className="mt-0.5 size-4 shrink-0 text-warning" />
        <div>
          <p className="text-[12.5px] font-medium text-text">XFA form detected</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            This PDF uses XFA forms. APOS supports AcroForm fields only. XFA data
            is not modified or claimed as supported; use a PDF reader with XFA
            support for this file.
          </p>
        </div>
      </div>
    </Card>
  );
}
