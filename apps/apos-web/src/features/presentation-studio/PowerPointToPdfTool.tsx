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
          "PowerPoint to PDF accepts .pptx files only. Legacy .ppt and ODP require a separate engine.",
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
      const next = await renderOfficeOnLocalService("powerpoint-to-pdf", file, {}, {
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
      description="Render PPTX slides at their native aspect ratio, preserving text, pictures and simple tables. Animations, transitions, charts, SmartArt and notes are not preserved."
      icon="Presentation"
      mode="local-service"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)} per deck. The local service
          validates the OOXML container, enforces a 120-second timeout and
          provides a single-use download.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">
              Preserved in the PDF
            </h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>Slide order and native slide dimensions.</li>
              <li>Text boxes and basic run styling.</li>
              <li>Pictures and simple tables.</li>
              <li>Output page count equal to slide count.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">
              Not a PowerPoint clone
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Animations, transitions, SmartArt, charts, embedded media, speaker
              notes and exact theme typography are not rendered. Charts and
              unsupported shapes are counted and reported.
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
          description="The local APOS service parses slide geometry, text, pictures and tables with python-pptx."
        >
          <ConversionDropzone
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop a PPTX presentation"
            hint="PPTX only · local APOS service"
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
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {formatBytes(file.size)} · PPTX · local slide render
                </p>
                <Badge tone="warning" className="mt-1.5">
                  APOS renderer, not LibreOffice
                </Badge>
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
            title="Slide rendering"
            description="Every slide becomes one PDF page at the presentation’s native width and height."
          >
            <ConversionNote>
              The renderer intentionally avoids claiming PowerPoint fidelity.
              Unsupported charts, SmartArt, groups, media and notes are reported
              in the result warnings.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">Render PPTX to PDF</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Source unchanged · validated PDF · local service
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
