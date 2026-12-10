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
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  detectOfficeKind,
  renderOfficeToPdf,
} from "@/core/office/office-to-pdf";
import type { OfficeResult, OfficeTarget } from "@/core/office/office-types";

const OPEN_EXTENSIONS = ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp"];
const OOXML_EXTENSIONS = ["docx", "xlsx", "pptx"];

const TARGET_FOR_KIND = {
  docx: "word-to-pdf",
  xlsx: "excel-to-pdf",
  pptx: "powerpoint-to-pdf",
} as const;

const KIND_LABELS: Record<string, string> = {
  docx: "Word document",
  xlsx: "Excel workbook",
  pptx: "PowerPoint presentation",
};

function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export function OfficeToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<"docx" | "xlsx" | "pptx" | null>(null);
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

  const addFile = async (incoming: File[]) => {
    const next = incoming[0];
    if (!next) return;
    clearObjectUrl();
    setFileError(null);
    setError(null);
    setResult(null);
    setFile(null);
    setKind(null);
    try {
      const extension = extensionOf(next.name);
      if (!OPEN_EXTENSIONS.includes(extension)) {
        throw new ConversionError(
          "unsupported-format",
          "Choose a DOC, DOCX, XLS, XLSX, PPT, PPTX, ODT, ODS or ODP file.",
        );
      }
      if (next.size === 0) {
        throw new ConversionError("empty-file", "This Office file is empty.");
      }
      if (next.size > CONVERSION_LIMITS.officeMaxBytes) {
        throw new ConversionError(
          "file-too-large",
          `This file is ${(next.size / (1024 * 1024)).toFixed(1)} MB. Office to PDF supports up to 50 MB.`,
        );
      }
      if (!OOXML_EXTENSIONS.includes(extension)) {
        throw new ConversionError(
          "unsupported-format",
          `The browser renderer converts modern Office formats only. Open this .${extension} file in Word, Excel or PowerPoint (or LibreOffice) and save it as ${
            extension.startsWith("d") ? "DOCX" : extension.startsWith("x") ? "XLSX" : "PPTX"
          } first, or use the dedicated Word/Excel/PowerPoint to PDF tools with the saved copy.`,
        );
      }
      const data = new Uint8Array(await next.arrayBuffer());
      const detected = detectOfficeKind(data);
      if (detected === "legacy") {
        throw new ConversionError(
          "invalid-signature",
          "This is a legacy binary Office file, not a valid DOCX/XLSX/PPTX container. Re-save it in the modern format first.",
        );
      }
      if (detected !== extension) {
        throw new ConversionError(
          "invalid-signature",
          "This file does not contain a valid OOXML Office document signature.",
        );
      }
      setFile(next);
      setKind(detected);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setKind(null);
    setFileError(null);
    setError(null);
    setResult(null);
    setProgress(null);
    setRunning(false);
  };

  const handleConvert = async () => {
    if (!file || !kind || running) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing the browser Office renderer.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const target = TARGET_FOR_KIND[kind] as OfficeTarget;
      const next = await renderOfficeToPdf(file, target, {}, {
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
      current ? { ...current, phase: "cancelled", message: "Render cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Office to PDF"
      description="Convert DOCX, XLSX and PPTX files to PDF entirely in your browser with the APOS OOXML renderer. Legacy DOC, XLS, PPT and OpenDocument files are rejected with guidance instead of being silently mis-converted."
      icon="FileType2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(CONVERSION_LIMITS.officeMaxBytes)} per file, 300
          pages or slides. The document never leaves this browser tab; the
          result is validated before download.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              What is preserved
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>Word: headings, lists, tables, inline images.</li>
              <li>Excel: sheets as paginated tables, dates, merges.</li>
              <li>PowerPoint: slides at native size with positioned text.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Honest boundaries
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              This is a content renderer, not a Word-identical layout clone.
              Formulas are not recalculated; charts, animations and SmartArt
              are not rendered and reported as warnings. Legacy .doc, .xls,
              .ppt and OpenDocument formats are not accepted.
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
            onReset={handleReset}
            title="Office PDF is ready"
          />
          <ConversionSummary summary={result.summary} title="Render result" />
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
          title="Choose an Office document"
          description="DOCX, XLSX and PPTX are detected by signature and rendered locally. Nothing is uploaded."
        >
          <ConversionDropzone
            accept=".doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop an Office document"
            hint="DOCX, XLSX or PPTX · processed in your browser"
            note="Legacy DOC/XLS/PPT and ODT/ODS/ODP need a one-time re-save in the modern format."
            icon="FileType2"
            inputLabel="Choose an Office document"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileType2" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {formatBytes(file.size)} · {extensionOf(file.name).toUpperCase()} ·{" "}
                  {kind ? KIND_LABELS[kind] : "Office document"} · rendered in your browser
                </p>
                <Badge tone="success" className="mt-1.5">
                  No upload · APOS browser renderer
                </Badge>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Replace
              </button>
            </div>
          </Card>
          <ToolStep
            step={2}
            title="Render to PDF"
            description="The matching renderer runs locally and the output PDF is validated by reopening it."
          >
            <ConversionNote>
              Skipped content — for example charts, animations or emoji that the
              bundled fonts cannot draw — is listed in the render result instead
              of being silently dropped.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Convert {kind ? KIND_LABELS[kind] : "document"} to PDF
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Source unchanged · validated PDF · stays in your browser
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleConvert()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="FileType2" className="size-4" />
                Convert to PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
