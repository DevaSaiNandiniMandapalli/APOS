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

export function WordToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [includeImages, setIncludeImages] = useState(true);
  const [includeTables, setIncludeTables] = useState(true);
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
      if (!/\.docx$/i.test(next.name)) {
        throw new ConversionError(
          "unsupported-format",
          "Word to PDF accepts .docx files only. Legacy .doc and ODT/RTF require a separate engine.",
        );
      }
      const head = new Uint8Array(await next.slice(0, 4).arrayBuffer());
      if (String.fromCharCode(...head) !== "PK\u0003\u0004") {
        throw new ConversionError(
          "invalid-signature",
          "This file is not a valid DOCX ZIP container.",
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
      message: "Preparing the DOCX content renderer.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await renderOfficeOnLocalService(
        "word-to-pdf",
        file,
        { include_images: includeImages, include_tables: includeTables },
        { signal: controller.signal, onProgress: setProgress },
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
      current ? { ...current, phase: "cancelled", message: "Word render cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Word to PDF"
      description="Render DOCX text, headings, simple lists, tables and inline images to PDF using the APOS content renderer. This is not a Word-identical layout clone."
      icon="FileType2"
      mode="local-service"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)} per DOCX. The local service
          isolates the upload, enforces a 120-second timeout and deletes the
          temporary files.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">
              Preserved in the PDF
            </h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>Headings and paragraph text.</li>
              <li>Basic bold, italic and underline runs.</li>
              <li>Simple bullet/numbered lists.</li>
              <li>Tables with basic cell content and grid.</li>
              <li>Inline images and page breaks.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">
              Not layout-identical
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Exact Word pagination, columns, headers/footers, text boxes,
              footnotes, fields, tracked changes and advanced numbering are not
              preserved. LibreOffice is not installed; Office to PDF remains
              Conditional.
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
            title="Word content PDF is ready"
          />
          <ConversionSummary summary={result.summary} title="DOCX render result" />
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
          title="Choose a DOCX document"
          description="The file is opened by python-docx inside the local APOS service; macro-enabled and legacy formats are rejected."
        >
          <ConversionDropzone
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop a DOCX document"
            hint="DOCX only · local APOS service"
            note="Content-focused renderer, not a layout clone."
            icon="FileType2"
            inputLabel="Choose a DOCX document"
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
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {formatBytes(file.size)} · DOCX · local content render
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
            title="Render options"
            description="Choose whether embedded images and tables are included. Text is always rendered."
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2 text-[11.5px] text-text">
                <input
                  type="checkbox"
                  checked={includeTables}
                  onChange={(event) => setIncludeTables(event.target.checked)}
                  disabled={running}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                Include tables
              </label>
              <label className="flex items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2 text-[11.5px] text-text">
                <input
                  type="checkbox"
                  checked={includeImages}
                  onChange={(event) => setIncludeImages(event.target.checked)}
                  disabled={running}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                Include inline images
              </label>
            </div>
            <ConversionNote>
              The output is validated by reopening it with pypdf and checking
              page count and extractable text. Unsupported features are reported
              as warnings, not silently promised.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">Render DOCX to PDF</p>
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
                <Icon name="FileType2" className="size-4" />
                Render PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
