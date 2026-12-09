import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { formatBytes } from "@/core/engine/processing-limits";
import type { ConversionWarning } from "@/core/conversion/conversion-types";
import type {
  SecurityCertificate,
  SecurityOperationResult,
} from "@/core/security/security-types";
import type { SelectedPdf } from "@/core/pdf/selected-pdf";

function labelFor(key: string): string {
  return key
    .split(".")
    .map((part) =>
      part
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[-_]+/g, " ")
        .replace(/^./, (character) => character.toUpperCase()),
    )
    .join(" · ");
}

function flattenSummary(
  value: Record<string, unknown>,
  prefix = "",
  depth = 0,
): Array<[string, string]> {
  const rows: Array<[string, string]> = [];
  for (const [key, entry] of Object.entries(value)) {
    if (key === "signatureSummary" || key === "certificate") continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (entry === null || entry === undefined || entry === "") continue;
    if (typeof entry === "object" && !Array.isArray(entry) && depth < 2) {
      rows.push(
        ...flattenSummary(
          entry as Record<string, unknown>,
          path,
          depth + 1,
        ),
      );
      continue;
    }
    let text: string;
    if (Array.isArray(entry)) {
      text = entry.length ? entry.map(String).join(", ") : "None";
    } else if (typeof entry === "boolean") {
      text = entry ? "Yes" : "No";
    } else {
      text = String(entry);
    }
    rows.push([path, text]);
  }
  return rows;
}

export function SecuritySummary({
  summary,
  title = "Operation report",
}: {
  summary: Record<string, unknown>;
  title?: string;
}) {
  const rows = flattenSummary(summary);
  if (rows.length === 0) return null;
  return (
    <Card>
      <h2 className="text-[13px] font-semibold text-text">{title}</h2>
      <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map(([key, value]) => (
          <div
            key={key}
            className="flex min-w-0 items-start justify-between gap-3 rounded-[7px] bg-surface-2 px-2.5 py-1.5"
          >
            <dt className="min-w-0 text-[11.5px] leading-relaxed text-faint">
              {labelFor(key)}
            </dt>
            <dd className="max-w-[60%] break-words text-right text-[12px] font-medium text-text">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function SecurityWarnings({
  warnings,
}: {
  warnings: ConversionWarning[];
}) {
  return <ConversionWarnings warnings={warnings} />;
}

export function SecurityResult({
  result,
  title,
  onReset,
  children,
}: {
  result: SecurityOperationResult;
  title: string;
  onReset: () => void;
  children?: ReactNode;
}) {
  return (
    <>
      <ConversionDownload
        output={{
          name: result.output.name,
          mimeType: result.output.mimeType,
          size: result.output.size,
          objectUrl: result.output.objectUrl,
        }}
        onReset={onReset}
        title={title}
      />
      {children}
      <SecuritySummary summary={result.summary} />
      <SecurityWarnings warnings={result.warnings} />
      <Card className="border-border bg-surface-2">
        <div className="flex items-start gap-2.5">
          <Icon name="Info" className="mt-0.5 size-4 shrink-0 text-muted" />
          <p className="text-[11.5px] leading-relaxed text-muted">
            The source file was not modified. The local service wrote a new
            output in an isolated temporary workspace and deletes it after the
            single-use download. This is not guaranteed forensic erasure of
            files managed by your operating system or backups.
          </p>
        </div>
      </Card>
    </>
  );
}

export function PdfInputDetails({
  selected,
  onReplace,
  children,
}: {
  selected: SelectedPdf;
  onReplace?: () => void;
  children?: ReactNode;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
          <Icon name="FileText" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-text">
            {selected.name}
          </p>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {selected.pageCount} page(s) · {formatBytes(selected.size)} · PDF{" "}
            {selected.pdfVersion || "version unknown"}
          </p>
          {children}
        </div>
        {onReplace ? (
          <button
            type="button"
            onClick={onReplace}
            className="text-[11.5px] font-medium text-accent hover:underline"
          >
            Replace
          </button>
        ) : null}
      </div>
    </Card>
  );
}

export function FileDetails({
  file,
  onReplace,
  children,
}: {
  file: File;
  onReplace?: () => void;
  children?: ReactNode;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
          <Icon name="FileText" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {formatBytes(file.size)} · PDF · source remains unchanged
          </p>
          {children}
        </div>
        {onReplace ? (
          <button
            type="button"
            onClick={onReplace}
            className="text-[11.5px] font-medium text-accent hover:underline"
          >
            Replace
          </button>
        ) : null}
      </div>
    </Card>
  );
}

export function CertificateDetails({
  certificate,
  title = "Signing certificate",
}: {
  certificate: SecurityCertificate;
  title?: string;
}) {
  const validityTone = certificate.expired
    ? "danger"
    : certificate.notYetValid
      ? "warning"
      : "success";
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-text">{title}</h2>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={certificate.selfSigned ? "warning" : "info"}>
            {certificate.selfSigned ? "Self-signed" : "Issued certificate"}
          </Badge>
          <Badge tone={validityTone}>
            {certificate.expired
              ? "Expired"
              : certificate.notYetValid
                ? "Not yet valid"
                : "Within validity"}
          </Badge>
        </div>
      </div>
      <dl className="mt-2.5 space-y-1.5 text-[11.5px]">
        <div>
          <dt className="text-faint">Subject</dt>
          <dd className="break-words text-text">{certificate.subject}</dd>
        </div>
        <div>
          <dt className="text-faint">Issuer</dt>
          <dd className="break-words text-text">{certificate.issuer}</dd>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <div>
            <dt className="text-faint">Valid from</dt>
            <dd className="text-text">{certificate.notBefore}</dd>
          </div>
          <div>
            <dt className="text-faint">Valid until</dt>
            <dd className="text-text">{certificate.notAfter}</dd>
          </div>
        </div>
        <div>
          <dt className="text-faint">Signature algorithm</dt>
          <dd className="break-words text-text">
            {certificate.signatureAlgorithm}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-[11px] leading-relaxed text-faint">
        Self-signed certificates produce cryptographically intact signatures,
        but PDF viewers will report them as untrusted unless the certificate is
        explicitly trusted on the viewing system.
      </p>
    </Card>
  );
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  hint,
  autoComplete = "new-password",
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  autoComplete?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[11.5px] font-medium text-text">
        {label}
      </label>
      <input
        id={id}
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        disabled={disabled}
        spellCheck={false}
        className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 text-[12.5px] text-text outline-none focus:border-accent/60 disabled:opacity-60"
      />
      {hint ? <p className="mt-1 text-[10.5px] text-faint">{hint}</p> : null}
    </div>
  );
}

export function PermissionToggle({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        className="mt-0.5 size-3.5 accent-[var(--color-accent)]"
      />
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-text">{label}</span>
        <span className="mt-0.5 block text-[10.5px] leading-relaxed text-faint">
          {description}
        </span>
      </span>
    </label>
  );
}
