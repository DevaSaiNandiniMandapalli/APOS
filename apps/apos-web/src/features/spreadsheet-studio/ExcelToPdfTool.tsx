import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { renderOfficeToPdf } from "@/core/office/office-to-pdf";
import type { OfficeResult } from "@/core/office/office-types";

export function ExcelToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [repeatHeaderRow, setRepeatHeaderRow] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<OfficeResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  };
  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  const addFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    clearObjectUrl();
    setFileError(null);
    setError(null);
    setResult(null);
    setFile(null);
    try {
      if (!/\.xlsx$/i.test(next.name)) {
        throw new ConversionError(
          "unsupported-format",
          "Excel to PDF accepts .xlsx files only. Legacy .xls and ODS are not supported by this renderer.",
        );
      }
      const head = new Uint8Array(await next.slice(0, 4).arrayBuffer());
      if (String.fromCharCode(...head) !== "PK\u0003\u0004") {
        throw new ConversionError(
          "invalid-signature",
          "This file is not a valid XLSX ZIP container.",
        );
      }
      setFile(next);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing the XLSX spreadsheet renderer.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await renderOfficeToPdf(
        file,
        "excel-to-pdf",
        { repeatHeaderRow },
        {
          signal: controller.signal,
          onProgress: setProgress,
        },
      );
      objectUrlRef.current = next.output.objectUrl;
      setResult(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress((current) =>
      current ? { ...current, phase: "cancelled", message: "Workbook render cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Excel to PDF"
      description="Render XLSX worksheets as paginated PDF tables entirely in your browser. Grid content, sheet names, merged ranges and date formatting are preserved; formulas are never recalculated."
      icon="Table2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)} per workbook, 20,000 rows and
          100 columns per sheet. The workbook never leaves this browser tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Workbook behavior
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>All visible worksheets are rendered in order.</li>
              <li>Sheet names, values, dates and booleans are preserved.</li>
              <li>Merged ranges render as one combined cell.</li>
              <li>Formulas use cached values when present.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              No calculation engine
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              The renderer does not calculate Excel formulas. Charts, pivot
              visuals, macros and full Excel print layout are not preserved;
              anything skipped is reported in the render result.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.output.name,
              mimeType: result.output.mimeType,
              size: result.output.size,
              objectUrl: result.output.objectUrl,
            }}
            onReset={reset}
            title="Workbook PDF is ready"
          />
          <ConversionSummary summary={result.summary} title="XLSX render result" />
          <ConversionWarnings warnings={result.warnings} />
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}
      {!file ? (
        <ToolStep
          step={1}
          title="Choose an XLSX workbook"
          description="APOS validates the OOXML container and renders each visible worksheet locally."
        >
          <ConversionDropzone
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop an XLSX workbook"
            hint="XLSX only · processed in your browser"
            note="No macros are executed. CSV has its own browser-local tool."
            icon="Table2"
            inputLabel="Choose an XLSX workbook"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="Table2" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {formatBytes(file.size)} · XLSX · rendered in your browser
                </p>
                <Badge tone="success" className="mt-1.5">
                  No upload · APOS browser renderer
                </Badge>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Replace
              </button>
            </div>
          </Card>
          <ToolStep
            step={2}
            title="Render options"
            description="Choose whether the first row of each sheet repeats on every page."
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2 text-[12.5px] text-text">
                <input
                  type="checkbox"
                  checked={repeatHeaderRow}
                  onChange={(event) => setRepeatHeaderRow(event.target.checked)}
                  disabled={running}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                Repeat first row as header
              </label>
            </div>
            <ConversionNote>
              Cells beginning with “=” are treated as formulas only for display.
              They are never executed. Date and boolean cells keep their type
              representation in the rendered table.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Render XLSX to PDF</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Source unchanged · validated PDF · stays in your browser
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Table2" className="size-4" />
                Render PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
