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
import { renderOfficeOnLocalService } from "@/core/office/office-client";
import type { OfficeResult } from "@/core/office/office-types";

export function ExcelToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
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
          "Excel to PDF accepts .xlsx files only. Legacy .xls and ODS require a separate engine.",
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
      const next = await renderOfficeOnLocalService("excel-to-pdf", file, {}, {
        signal: controller.signal,
        onProgress: setProgress,
      });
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
      description="Render XLSX worksheets as paginated PDF tables. Grid content, sheet names, merged ranges and basic formatting are preserved; formulas are not recalculated."
      icon="Table2"
      mode="local-service"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)} per workbook. The APOS conversion service
          limits processing to 300 seconds and deletes temporary files after the
          single-use download.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Workbook behavior
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>All visible worksheets are rendered.</li>
              <li>Sheet names, values, dates and booleans are preserved.</li>
              <li>Merged ranges and basic bold headers are drawn.</li>
              <li>Formulas use cached values when present, otherwise formula text.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              No calculation engine
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              openpyxl does not calculate Excel formulas. Charts, pivot visuals,
              macros, external links and full Excel print layout are not
              preserved and are reported in the render result.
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
          description="APOS validates the OOXML container locally and renders each visible worksheet."
        >
          <ConversionDropzone
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop an XLSX workbook"
            hint="XLSX only · online service"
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
                  {formatBytes(file.size)} · XLSX · local spreadsheet render
                </p>
                <Badge tone="warning" className="mt-1.5">
                  APOS renderer, not LibreOffice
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
            title="Render workbook"
            description="Every visible sheet is laid out; the result reports sheet, row, formula and warning counts."
          >
            <ConversionNote>
              Cells beginning with “=” are treated as formulas only for display.
              They are never executed. Date and boolean cells retain their type
              representation in the rendered table.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Render XLSX to PDF</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Source unchanged · validated PDF · online service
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
