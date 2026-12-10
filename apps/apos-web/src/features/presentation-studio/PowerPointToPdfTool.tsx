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

export function PowerPointToPdfTool() {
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
      if (!/\.pptx$/i.test(next.name)) {
        throw new ConversionError(
          "unsupported-format",
          "PowerPoint to PDF accepts .pptx files only. Legacy .ppt and ODP are not supported by this renderer.",
        );
      }
      const head = new Uint8Array(await next.slice(0, 4).arrayBuffer());
      if (String.fromCharCode(...head) !== "PK\u0003\u0004") {
        throw new ConversionError(
          "invalid-signature",
          "This file is not a valid PPTX ZIP container.",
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
      message: "Preparing the PPTX slide renderer.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await renderOfficeToPdf(file, "powerpoint-to-pdf", {}, {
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
      current ? { ...current, phase: "cancelled", message: "Slide render cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="PowerPoint to PDF"
      description="Render PPTX slides at their native aspect ratio entirely in your browser, placing text, pictures and tables at their slide positions. Animations, transitions, charts, SmartArt and notes are not preserved."
      icon="Presentation"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)} and 300 slides per deck. The
          presentation never leaves this browser tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Preserved in the PDF
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>Slide order and native slide dimensions.</li>
              <li>Text boxes with run styling at their positions.</li>
              <li>Pictures and simple tables at their positions.</li>
              <li>Output page count equal to slide count.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Not a PowerPoint clone
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Animations, transitions, SmartArt, charts, embedded media, speaker
              notes and exact theme typography are not rendered. Charts and
              unsupported shapes are reported as warnings.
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
            title="Slide PDF is ready"
          />
          <ConversionSummary summary={result.summary} title="PPTX render result" />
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
          title="Choose a PPTX deck"
          description="APOS parses slide geometry, text, pictures and tables and renders them locally."
        >
          <ConversionDropzone
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop a PPTX presentation"
            hint="PPTX only · processed in your browser"
            note="No animations, media or external links are fetched."
            icon="Presentation"
            inputLabel="Choose a PPTX presentation"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="Presentation" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {formatBytes(file.size)} · PPTX · rendered in your browser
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
            title="Slide rendering"
            description="Every slide becomes one PDF page at the presentation’s native width and height."
          >
            <ConversionNote>
              The renderer intentionally avoids claiming PowerPoint fidelity.
              Unsupported charts, SmartArt, media and notes are reported in the
              result warnings, never silently dropped.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Render PPTX to PDF</p>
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
                <Icon name="Presentation" className="size-4" />
                Render PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
