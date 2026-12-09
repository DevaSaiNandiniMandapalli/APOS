import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import {
  buildDocumentTimeline,
  type DocumentTimelineReport,
} from "@/core/timeline/timeline";

const _SOURCE_LABEL: Record<DocumentTimelineReport["events"][number]["source"], string> = {
  "Info dict": "fact - read from the file's Info dictionary",
  "Byte structure": "fact - measured in the raw bytes",
  Derived: "inference - the file does not state this directly",
};

export function DocumentTimelineTool() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<DocumentTimelineReport | null>(null);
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
      setReport(await buildDocumentTimeline(target.name, bytes));
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setRunning(false);
    }
  };

  const exportJson = () => {
    if (!report) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.fileName.replace(/\.[^.]+$/, "")}-timeline.json`;
    link.click();
  };

  return (
    <ToolShell
      title="Document Timeline"
      description="Reconstruct what a PDF's own bytes reveal about its history: creation and modification dates, the tools that wrote it, how many times it was appended to, and date anomalies that hint at tampering. Every event is labelled fact or inference."
      icon="History"
      mode="browser"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">
            Revisions can hide content
          </h2>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Incrementally updated PDFs keep earlier layers. Text that was
            "deleted" in the latest revision may still live in a previous
            one and remain extractable. A full resave or flatten drops old
            layers.
          </p>
        </Card>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to date-stamp"
          description="Metadata and byte-level revision markers are read locally, in seconds."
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
            title="Drop a PDF for its timeline"
            hint="PDF only · read-only scan"
            note="Shows the file's history as its own bytes record it - no external lookups."
            icon="History"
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
                  {report
                    ? `${report.revisions} revision marker(s) · ${report.incrementalUpdates} incremental update(s) · PDF ${report.pdfVersion ?? "?"}`
                    : "analyzing..."}
                </p>
              </div>
              <div className="flex gap-2">
                {report ? (
                  <button type="button" onClick={exportJson} className={buttonClasses("secondary", "sm")}>
                    <Icon name="Download" className="size-4" />
                    Export JSON
                  </button>
                ) : null}
                <button type="button" onClick={reset} className={buttonClasses("secondary", "sm")}>
                  Replace file
                </button>
              </div>
            </div>
          </Card>

          {running ? (
            <Card>
              <p className="flex items-center gap-2 text-[12.5px] text-muted">
                <Icon name="LoaderCircle" className="size-4 animate-spin" />
                Reading the file's history...
              </p>
            </Card>
          ) : null}

          {report && !running ? (
            <>
              <Card>
                <h2 className="text-[13px] font-semibold text-text">History</h2>
                <ol className="mt-2 space-y-0">
                  {report.events.map((event, index) => (
                    <li key={`${event.label}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
                      <div className="flex flex-col items-center">
                        <span className="mt-1 size-2.5 shrink-0 rounded-full border-2 border-line bg-surface" />
                        {index < report.events.length - 1 ? (
                          <span className="w-px grow bg-line" />
                        ) : null}
                      </div>
                      <div className="min-w-0 pb-1">
                        <p className="text-[12.5px] font-medium text-text">
                          {event.when ? `${event.when} - ` : ""}
                          {event.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{event.detail}</p>
                        <p className="mt-0.5 text-[10px] text-faint">{_SOURCE_LABEL[event.source]}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>

              {report.anomalies.length > 0 ? (
                <Card className="border-warning/30 bg-warning-soft/40">
                  <h2 className="text-[13px] font-semibold text-text">Anomalies</h2>
                  <ul className="mt-1.5 space-y-1">
                    {report.anomalies.map((anomaly) => (
                      <li key={anomaly.id} className="flex gap-1.5 text-[11.5px] leading-relaxed text-muted">
                        <Icon name="TriangleAlert" className="mt-0.5 size-3.5 shrink-0 text-warning" />
                        {anomaly.detail}
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}

              <Card>
                <h2 className="text-[13px] font-semibold text-text">Recorded facts</h2>
                <div className="mt-1 grid grid-cols-2 gap-x-6 gap-y-1 text-[11.5px] text-muted">
                  <p><span className="font-medium text-text">Created:</span> {report.created ?? "not recorded"}</p>
                  <p><span className="font-medium text-text">Modified:</span> {report.modified ?? "not recorded"}</p>
                  <p><span className="font-medium text-text">Producer:</span> {report.producer ?? "not recorded"}</p>
                  <p><span className="font-medium text-text">Creator:</span> {report.creator ?? "not recorded"}</p>
                  <p><span className="font-medium text-text">Title:</span> {report.title ?? "not recorded"}</p>
                  <p><span className="font-medium text-text">Size:</span> {(report.sizeBytes / 1024).toFixed(1)} KB</p>
                </div>
              </Card>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
