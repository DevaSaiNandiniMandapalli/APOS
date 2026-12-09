import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import {
  countPages,
  runCompressionLab,
  type ConversionLabReport,
} from "@/core/lab/conversion-lab";

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ConversionLabTool() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ConversionLabReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ConversionError | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const reset = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setFile(null);
    setReport(null);
    setError(null);
  };

  const run = async (target: File) => {
    setError(null);
    setReport(null);
    setRunning(true);
    try {
      const bytes = new Uint8Array(await target.arrayBuffer());
      const pages = await countPages(bytes);
      setReport(await runCompressionLab(target.name, bytes, pages));
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setRunning(false);
    }
  };

  const download = (mode: string, bytes: Uint8Array) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const base = (report?.fileName ?? "file.pdf").replace(/\.[^.]+$/, "");
    const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const link = document.createElement("a");
    link.href = url;
    link.download = `${base}-lab-${mode}.pdf`;
    link.click();
  };

  return (
    <ToolShell
      title="Conversion Lab"
      description="Run one PDF through several verified presets and compare the measured results side by side - real output sizes, real deltas, page count verified per run. The lab never edits your original and tells you honestly when keeping the original is the better call."
      icon="FlaskConical"
      mode="browser"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">
            Compare, then decide
          </h2>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Instead of guessing which compression level suits a file, the lab
            runs low, balanced and high on the same input and shows what each
            actually produces. Download only the preset that wins.
          </p>
        </Card>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to experiment on"
          description="Three compression presets run locally; your file is never modified."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => {
              const next = files[0];
              if (!next) return;
              setFile(next);
              void run(next);
            }}
            disabled={running}
            title="Drop a PDF into the lab"
            hint="PDF only · 3 presets · read-only"
            note="Best for scan-heavy or image-heavy PDFs where compression results are hard to predict."
            icon="FlaskConical"
            inputLabel="Choose a PDF"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Source: {formatKb(report?.sourceBytes ?? file.size)}
                  {report ? ` · ${report.runs[0]?.pages ?? 0} pages verified` : " · running..."}
                </p>
              </div>
              <button type="button" onClick={reset} className={buttonClasses("secondary", "sm")}>
                Replace file
              </button>
            </div>
          </Card>

          {running ? (
            <Card>
              <p className="flex items-center gap-2 text-[12.5px] text-muted">
                <Icon name="LoaderCircle" className="size-4 animate-spin" />
                Running all three presets...
              </p>
            </Card>
          ) : null}

          {report && !running ? (
            <>
              <Card
                className={`border ${
                  report.bestMode
                    ? "border-success/30 bg-success-soft/40"
                    : "border-warning/30 bg-warning-soft/40"
                }`}
              >
                <p className="flex gap-2 text-[12.5px] leading-relaxed">
                  <Icon
                    name={report.bestMode ? "Check" : "TriangleAlert"}
                    className="mt-0.5 size-4 shrink-0"
                  />
                  {report.recommendation}
                </p>
              </Card>

              <div className="grid gap-3 md:grid-cols-3">
                {report.runs.map((run) => (
                  <Card key={run.mode}>
                    <div className="flex items-center justify-between">
                      <h2 className="text-[13px] font-semibold capitalize text-text">
                        {run.mode}
                      </h2>
                      {report.bestMode === run.mode ? (
                        <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-semibold text-success">
                          best
                        </span>
                      ) : null}
                    </div>
                    {run.pagesMatch ? (
                      <>
                        <p className="mt-1.5 text-[20px] font-bold leading-none">
                          {formatKb(run.sizeBytes)}
                        </p>
                        <p
                          className={`mt-1 text-[11.5px] font-medium ${
                            run.deltaBytes < 0 ? "text-success" : "text-warning"
                          }`}
                        >
                          {run.deltaBytes < 0 ? "-" : "+"}
                          {formatKb(Math.abs(run.deltaBytes))} (
                          {run.deltaPercent.toFixed(1)}%)
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-faint">
                          {run.pages} page(s) verified · {run.durationMs} ms
                        </p>
                        <button
                          type="button"
                          onClick={() => download(run.mode, run.outputBytes)}
                          className={`${buttonClasses("secondary", "sm")} mt-2 w-full`}
                        >
                          <Icon name="Download" className="size-4" />
                          Download this preset
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-[11.5px] leading-relaxed text-danger">
                        This preset failed on this file. The other presets were
                        unaffected; the original is untouched.
                      </p>
                    )}
                  </Card>
                ))}
              </div>
              <ConversionNote>
                Sizes are measured from the actual output bytes. If even the
                best preset grows the file, the lab says so - compressing an
                already-optimal PDF is pointless.
              </ConversionNote>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
