import { ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { formatBytes } from "@/core/engine/processing-limits";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import type { SelectedPdf } from "@/core/pdf/selected-pdf";

export function ServerPdfFileStep({
  selected,
  onFiles,
  onClear,
  loading,
  disabled,
}: {
  selected: SelectedPdf | null;
  onFiles: (files: File[]) => void;
  onClear: () => void;
  loading: boolean;
  disabled?: boolean;
}) {
  return (
    <ToolStep
      step={1}
      title="Choose a PDF"
      description="The PDF is inspected locally first, then uploaded only when you start the conversion."
    >
      {!selected ? (
        <ConversionDropzone
          accept=".pdf,application/pdf"
          onFiles={onFiles}
          disabled={loading || disabled}
          title="Drop a PDF here"
          hint="Choose a PDF from your device"
          note="PDF only · up to 50 MB · page count checked before upload"
          inputLabel="Choose a PDF file to convert"
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
            <Icon name="FileText" className="size-4 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-text">
                {selected.name}
              </p>
              <p className="text-[11px] text-faint">
                {selected.pageCount} pages · {formatBytes(selected.size)} · PDF{" "}
                {selected.pdfVersion}
              </p>
            </div>
            <button
              type="button"
              onClick={onClear}
              disabled={disabled}
              className={buttonClasses("ghost", "sm")}
            >
              Replace
            </button>
          </div>
          <div className="mt-3 max-w-[260px]">
            <PdfThumbnailGrid
              file={selected.file}
              maxPages={4}
              compact
              label="First pages"
            />
          </div>
        </>
      )}
      {loading ? (
        <p className="mt-2 text-[11.5px] text-muted">Inspecting the PDF…</p>
      ) : null}
    </ToolStep>
  );
}

export function ServerEngineCard({
  title,
  lines,
}: {
  title: string;
  lines: string[];
}) {
  return (
    <Card>
      <h2 className="text-[13px] font-semibold text-text">{title}</h2>
      <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}
