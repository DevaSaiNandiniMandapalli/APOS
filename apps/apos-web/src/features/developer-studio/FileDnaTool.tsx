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
import { analyzeFileDna, type DnaReport } from "@/core/dna/dna";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1.5 last:border-0">
      <span className="text-[11px] text-muted">{label}</span>
      <span className="max-w-[70%] truncate text-[12px] font-medium text-text" title={value}>
        {value}
      </span>
    </div>
  );
}

export function FileDnaTool() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<DnaReport | null>(null);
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
      setReport(await analyzeFileDna(target.name, bytes));
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setRunning(false);
    }
  };

  const exportJson = () => {
    if (!report) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.fileName.replace(/\.[^.]+$/, "")}-dna.json`;
    link.click();
  };

  return (
    <ToolShell
      title="File DNA"
      description="A deep structural fingerprint of a PDF: identity hash, page geometry, fonts, images, annotations, links, forms, attachments and revision markers. Read-only, in your browser, exportable as JSON."
      icon="Fingerprint"
      mode="browser"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">
            Why a fingerprint?
          </h2>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            The SHA-256 proves whether two files are byte-identical. The
            inventory shows what a file is made of before you convert,
            archive or share it - including things a viewer never shows,
            like incremental revisions and unembedded fonts.
          </p>
        </Card>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to fingerprint"
          description="The DNA scan reads bytes and structure locally. Nothing is uploaded or modified."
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
            title="Drop a PDF for its DNA"
            hint="PDF only · read-only scan"
            note="Two copies of the same document produce the same SHA-256 fingerprint."
            icon="Fingerprint"
            inputLabel="Choose a PDF"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 break-all text-[10.5px] text-faint">
                  {report ? `SHA-256 ${report.sha256.slice(0, 32)}...` : "analyzing..."}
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
                Sequencing the file...
              </p>
            </Card>
          ) : null}

          {report && !running ? (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <Card>
                  <h2 className="text-[13px] font-semibold text-text">Identity</h2>
                  <div className="mt-1">
                    <Row label="SHA-256" value={report.sha256} />
                    <Row label="PDF version" value={report.pdfVersion ?? "-"} />
                    <Row label="Size" value={`${(report.sizeBytes / 1024).toFixed(1)} KB`} />
                    <Row label="Indirect objects" value={String(report.objectCount)} />
                    <Row label="Incremental updates" value={String(report.incrementalUpdates)} />
                    <Row label="Encrypted" value={report.encrypted ? "yes" : "no"} />
                    <Row label="Header / EOF intact" value={report.headerOk && report.eofOk ? "yes" : "no"} />
                  </div>
                </Card>
                <Card>
                  <h2 className="text-[13px] font-semibold text-text">Pages</h2>
                  <div className="mt-1">
                    <Row label="Page count" value={String(report.pageGeometry.pageCount)} />
                    {report.pageGeometry.sizeHistogram.slice(0, 4).map((entry) => (
                      <Row key={entry.size} label={`Size ${entry.size}`} value={`${entry.count} page(s)`} />
                    ))}
                    {report.pageGeometry.rotations.map((entry) => (
                      <Row key={entry.degrees} label={`Rotation ${entry.degrees}\u00b0`} value={`${entry.count} page(s)`} />
                    ))}
                  </div>
                </Card>
                <Card>
                  <h2 className="text-[13px] font-semibold text-text">Fonts & images</h2>
                  <div className="mt-1">
                    <Row label="Fonts referenced" value={String(report.fonts.total)} />
                    <Row label="Fonts embedded" value={String(report.fonts.embedded)} />
                    <Row label="Fonts unembedded" value={report.fonts.unembedded.slice(0, 3).join(", ") || "0"} />
                    <Row label="Images" value={String(report.images.count)} />
                    <Row
                      label="Largest image"
                      value={report.images.largest ? `${report.images.largest.width} x ${report.images.largest.height}px` : "-"}
                    />
                  </div>
                </Card>
                <Card>
                  <h2 className="text-[13px] font-semibold text-text">Interactive & attached</h2>
                  <div className="mt-1">
                    {report.annotations.slice(0, 4).map((entry) => (
                      <Row key={entry.subtype} label={`Annotations: ${entry.subtype}`} value={String(entry.count)} />
                    ))}
                    {report.annotations.length === 0 ? <Row label="Annotations" value="none" /> : null}
                    <Row label="Links" value={`${report.links.total} (external ${report.links.external} / internal ${report.links.internal})`} />
                    <Row label="Form fields" value={String(report.form.fieldCount)} />
                    <Row label="Attachments" value={String(report.attachments)} />
                  </div>
                </Card>
              </div>
              <Card>
                <h2 className="text-[13px] font-semibold text-text">Metadata</h2>
                <div className="mt-1">
                  <Row label="Title" value={report.metadata.title ?? "-"} />
                  <Row label="Author" value={report.metadata.author ?? "-"} />
                  <Row label="Producer" value={report.metadata.producer ?? "-"} />
                  <Row label="Creator" value={report.metadata.creator ?? "-"} />
                  <Row label="Created" value={report.metadata.creationDate ?? "-"} />
                  <Row label="Modified" value={report.metadata.modDate ?? "-"} />
                </div>
              </Card>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
