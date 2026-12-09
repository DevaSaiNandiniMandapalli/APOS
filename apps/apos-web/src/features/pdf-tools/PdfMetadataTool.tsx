import { useState } from "react";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import {
  formatBytes,
  formatPageSize,
} from "@/core/engine/processing-limits";
import {
  ProcessingError,
  toProcessingError,
} from "@/core/engine/processing-errors";
import {
  inspectSelectedPdf,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";
import type { MetadataField } from "@/core/pdf/pdf-inspector";

function metadataTone(field: MetadataField) {
  if (field.state === "value") return "success" as const;
  if (field.state === "empty") return "warning" as const;
  return "neutral" as const;
}

function metadataText(field: MetadataField) {
  if (field.state === "value") return field.value ?? "";
  if (field.state === "empty") return "Empty value";
  return "Unavailable";
}

export function PdfMetadataTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ProcessingError | null>(null);

  const addFile = async (incoming: File[]) => {
    const file = incoming[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setSelected(null);
    try {
      setSelected(await inspectSelectedPdf(file));
    } catch (cause) {
      setError(toProcessingError(cause));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell
      title="PDF Metadata"
      description="Read the document's real metadata, page count, version, dimensions and file size. Empty values and missing values are shown differently."
      icon="Info"
      aside={
        <Card>
          <h2 className="text-[14px] font-semibold text-text">Read-only</h2>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            This first implementation inspects metadata. Editing metadata will
            be a separate, validated operation in a later phase.
          </p>
        </Card>
      }
    >
      {error ? <ToolErrorPanel error={error} /> : null}

      <ToolStep
        step={1}
        title="Choose a PDF"
        description="Metadata is read from the PDF's Info dictionary and document header."
      >
        {!selected ? (
          <PdfDropzone
            onFiles={(incoming) => void addFile(incoming)}
            disabled={loading}
            title="Drop a PDF to inspect"
            hint="Choose a PDF from your device"
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
            <Icon name="FileText" className="size-4 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-text">
                {selected.name}
              </p>
              <p className="text-[12px] text-faint">
                {formatBytes(selected.size)} · {selected.pageCount} pages
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setError(null);
              }}
              className={buttonClasses("ghost", "sm")}
            >
              Replace
            </button>
          </div>
        )}
        {loading ? (
          <p className="mt-2 text-[12.5px] text-muted">Reading metadata…</p>
        ) : null}
      </ToolStep>

      {selected ? (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-text">
                  Document metadata
                </h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Values are shown exactly as stored or marked as unavailable/empty.
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <Badge tone="neutral">{selected.pdfVersion}</Badge>
                <Badge tone="neutral">{selected.pageCount} pages</Badge>
                <Badge tone="neutral">{formatBytes(selected.size)}</Badge>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {selected.inspection.metadata.map((field) => (
                <div
                  key={field.key}
                  className="rounded-[8px] border border-border bg-surface-2 px-3 py-2"
                >
                  <dt className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-faint">
                      {field.label}
                    </span>
                    <Badge tone={metadataTone(field)}>{field.state}</Badge>
                  </dt>
                  <dd className="mt-1 break-words text-[13px] text-text">
                    {metadataText(field)}
                  </dd>
                </div>
              ))}
              <div className="rounded-[8px] border border-border bg-surface-2 px-3 py-2">
                <dt className="text-[12px] font-medium text-faint">
                  Page count
                </dt>
                <dd className="mt-1 text-[13px] text-text">
                  {selected.pageCount}
                </dd>
              </div>
              <div className="rounded-[8px] border border-border bg-surface-2 px-3 py-2">
                <dt className="text-[12px] font-medium text-faint">
                  PDF version
                </dt>
                <dd className="mt-1 text-[13px] text-text">
                  {selected.pdfVersion === "Unknown"
                    ? "Unavailable"
                    : selected.pdfVersion}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-[15px] font-semibold text-text">Page dimensions</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Unique page sizes in PDF points (72 pt = 1 inch).
            </p>
            <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {selected.inspection.pages.slice(0, 20).map((page) => (
                <li
                  key={page.index}
                  className="flex items-center justify-between rounded-[6px] bg-surface-2 px-2.5 py-1.5 text-[12.5px]"
                >
                  <span className="text-text">Page {page.index + 1}</span>
                  <span className="text-muted">
                    {formatPageSize(page.width, page.height)} · {page.rotation}°
                  </span>
                </li>
              ))}
            </ul>
            {selected.inspection.pages.length > 20 ? (
              <p className="mt-2 text-[12px] text-faint">
                Showing the first 20 of {selected.inspection.pages.length} pages.
              </p>
            ) : null}
          </Card>
        </>
      ) : null}
    </ToolShell>
  );
}
