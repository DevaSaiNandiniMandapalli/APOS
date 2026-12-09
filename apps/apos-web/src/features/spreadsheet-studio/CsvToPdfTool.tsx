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
import { OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  CSV_LIMITS,
  parseCsv,
  type CsvOptions,
  type CsvParseResult,
} from "@/core/spreadsheet/csv-parser";
import { renderCsvToPdf } from "@/core/spreadsheet/csv-to-pdf";

interface CsvFile {
  file: File;
  source: string;
}

export function CsvToPdfTool() {
  const [selected, setSelected] = useState<CsvFile | null>(null);
  const [parsed, setParsed] = useState<CsvParseResult | null>(null);
  const [delimiter, setDelimiter] = useState<CsvOptions["delimiter"]>("auto");
  const [firstRowHeader, setFirstRowHeader] = useState(true);
  const [orientation, setOrientation] = useState<CsvOptions["orientation"]>("landscape");
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState(false);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    name: string;
    pageCount: number;
    summary: Record<string, unknown>;
    warnings: string[];
  } | null>(null);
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

  useEffect(() => {
    if (!selected) {
      setParsed(null);
      return;
    }
    try {
      const next = parseCsv(selected.source, { delimiter });
      setParsed(next);
      setFileError(null);
    } catch (cause) {
      setParsed(null);
      setFileError(toConversionError(cause));
    }
    setResult(null);
    clearObjectUrl();
  }, [selected, delimiter]);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    setSelected(null);
    setParsed(null);
    setReading(true);
    try {
      if (!/\.(csv|tsv)$/i.test(file.name)) {
        throw new ConversionError(
          "unsupported-format",
          "Choose a .csv or .tsv file for this tool.",
        );
      }
      if (file.size > CSV_LIMITS.maxBytes) {
        throw new ConversionError(
          "file-too-large",
          `CSV input must be at most ${CSV_LIMITS.maxBytes / (1024 * 1024)} MB.`,
        );
      }
      const source = await file.text();
      const next = parseCsv(source, { delimiter });
      setSelected({ file, source });
      setParsed(next);
    } catch (cause) {
      setFileError(toConversionError(cause));
    } finally {
      setReading(false);
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setSelected(null);
    setParsed(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!selected || !parsed) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing the CSV table.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await renderCsvToPdf(
        selected.source,
        { delimiter, firstRowHeader, orientation },
        {
          baseName: selected.file.name.replace(/\.[^.]+$/, ""),
          fileName: selected.file.name,
          signal: controller.signal,
          onProgress: setProgress,
        },
      );
      const url = URL.createObjectURL(
        new Blob([next.bytes as BlobPart], { type: "application/pdf" }),
      );
      objectUrlRef.current = url;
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
      current ? { ...current, phase: "cancelled", message: "CSV rendering cancelled." } : null,
    );
  };

  const previewRows = parsed?.rows.slice(0, 24) ?? [];
  const previewColumns = parsed?.columns ?? 0;

  return (
    <ToolShell
      title="CSV to PDF"
      description="Turn CSV or TSV data into a paginated table with a repeating header. The parser handles quoted commas and embedded newlines locally."
      icon="Table2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(CSV_LIMITS.maxBytes)} and{" "}
          {CSV_LIMITS.maxRows.toLocaleString()} rows / {CSV_LIMITS.maxColumns}{" "}
          columns. No CSV data leaves this browser tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Table behavior</h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>Quoted delimiters and embedded newlines are parsed.</li>
              <li>The first row can repeat as a header on every page.</li>
              <li>Formula-like text is displayed literally and never executed.</li>
              <li>Output is a PDF table, not an editable spreadsheet.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">
              Large tables
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Very wide or long tables may produce small text or truncated cells.
              APOS reports truncation and page-limit warnings instead of hiding
              them.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.name,
              mimeType: "application/pdf",
              size: result.bytes.byteLength,
              objectUrl: objectUrlRef.current ?? undefined,
            }}
            onReset={reset}
            title="CSV table PDF is ready"
          />
          <ConversionSummary summary={result.summary} title="CSV result" />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `csv-warning-${index}`,
              message,
            }))}
          />
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!selected ? (
        <ToolStep
          step={1}
          title="Choose a CSV or TSV file"
          description="APOS reads the file in the browser, detects the delimiter and previews the rows before rendering."
        >
          <ConversionDropzone
            accept=".csv,.tsv,text/csv,text/tab-separated-values"
            onFiles={(files) => void addFile(files)}
            disabled={reading || running}
            title="Drop a CSV or TSV file"
            hint="CSV / TSV · browser-local"
            note="Quoted fields and embedded newlines supported."
            icon="Table2"
            inputLabel="Choose a CSV or TSV file"
          />
          {reading ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading and parsing the table…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="Table2" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-text">
                  {selected.file.name}
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {parsed?.rows.length ?? 0} row(s) · {previewColumns} column(s) ·{" "}
                  {formatBytes(selected.file.size)}
                </p>
                {parsed ? (
                  <Badge tone="neutral" className="mt-1">
                    detected: {parsed.delimiter === "\t" ? "tab" : parsed.delimiter === ";" ? "semicolon" : "comma"}
                  </Badge>
                ) : null}
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-[11.5px] font-medium text-accent hover:underline"
              >
                Replace
              </button>
            </div>
          </Card>

          <ToolStep
            step={2}
            title="Table settings"
            description="The preview reflects the current delimiter and header choice."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OptionField label="Delimiter">
                <SegmentedOptions
                  label="CSV delimiter"
                  value={delimiter}
                  onChange={(value) => setDelimiter(value as CsvOptions["delimiter"])}
                  options={[
                    { value: "auto", label: "Auto" },
                    { value: "comma", label: "Comma" },
                    { value: "tab", label: "Tab" },
                    { value: "semicolon", label: "Semicolon" },
                  ]}
                />
              </OptionField>
              <OptionField label="Page orientation">
                <SegmentedOptions
                  label="CSV page orientation"
                  value={orientation}
                  onChange={(value) =>
                    setOrientation(value as CsvOptions["orientation"])
                  }
                  options={[
                    { value: "landscape", label: "Landscape" },
                    { value: "portrait", label: "Portrait" },
                  ]}
                />
              </OptionField>
              <label className="flex items-center gap-2 pt-6 text-[11.5px] text-text">
                <input
                  type="checkbox"
                  checked={firstRowHeader}
                  onChange={(event) => {
                    setFirstRowHeader(event.target.checked);
                    setResult(null);
                    clearObjectUrl();
                  }}
                  disabled={running}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                First row is a header; repeat it on each page
              </label>
            </div>
          </ToolStep>

          <Card>
            <h2 className="text-[13px] font-semibold text-text">Table preview</h2>
            <p className="mt-0.5 text-[10.5px] text-faint">
              First {previewRows.length} row(s) shown; the PDF includes all{" "}
              {parsed?.rows.length ?? 0} row(s).
            </p>
            <div className="mt-2 overflow-x-auto rounded-[7px] border border-border">
              <table className="w-full min-w-[520px] border-collapse text-[10.5px]">
                <tbody>
                  {previewRows.map((row, rowIndex) => (
                    <tr key={rowIndex} className={rowIndex === 0 && firstRowHeader ? "bg-surface-2 font-semibold" : ""}>
                      {Array.from({ length: previewColumns }, (_, columnIndex) => (
                        <td
                          key={columnIndex}
                          className="max-w-[260px] truncate border-b border-r border-border px-1.5 py-1 text-text last:border-r-0"
                          title={row[columnIndex] ?? ""}
                        >
                          {row[columnIndex] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[10.5px] text-faint">
              CSV rows are parsed and rendered in this tab. APOS does not upload
              the file or evaluate spreadsheet formulas.
            </p>
          </ConversionPrivacyDisclosure>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">Render table to PDF</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {parsed?.rows.length ?? 0} rows · {previewColumns} columns ·{" "}
                  {orientation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || !parsed}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Table2" className="size-4" />
                Generate PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
