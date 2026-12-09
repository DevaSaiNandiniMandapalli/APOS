import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionNote, OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  extractPdfText,
  type ExtractTextFormat,
  type ExtractTextResult,
} from "@/core/document/extract-text";

export function ExtractTextTool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<ExtractTextFormat>("txt");
  const [includePageMarkers, setIncludePageMarkers] = useState(true);
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState(false);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [result, setResult] = useState<ExtractTextResult | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setObjectUrl(null);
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
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    setFile(null);
    setReading(true);
    try {
      if (!/\.pdf$/i.test(next.name) && next.type !== "application/pdf") {
        throw new ConversionError("unsupported-format", "Choose a PDF file.");
      }
      if (next.size > CONVERSION_LIMITS.localServiceMaxBytes) {
        throw new ConversionError(
          "file-too-large",
          `PDF text extraction supports files up to ${formatBytes(CONVERSION_LIMITS.localServiceMaxBytes)}.`,
        );
      }
      const head = new Uint8Array(await next.slice(0, 5).arrayBuffer());
      if (String.fromCharCode(...head) !== "%PDF-") {
        throw new ConversionError(
          "invalid-signature",
          "This file does not have a PDF signature, even if its name ends in .pdf.",
        );
      }
      setFile(next);
    } catch (cause) {
      setFileError(toConversionError(cause));
    } finally {
      setReading(false);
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
      message: "Preparing local PDF text extraction.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await extractPdfText(
        file,
        { format, includePageMarkers },
        { signal: controller.signal, onProgress: setProgress },
      );
      const url = URL.createObjectURL(
        new Blob([next.bytes as BlobPart], { type: next.mimeType }),
      );
      objectUrlRef.current = url;
      setObjectUrl(url);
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
      current ? { ...current, phase: "cancelled", message: "Text extraction cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Extract Text"
      description="Extract selectable text from a PDF in reading-item order using PDF.js. Download TXT or Markdown; scanned pages should be sent to OCR PDF."
      icon="FileSearch"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(CONVERSION_LIMITS.localServiceMaxBytes)} and{" "}
          {CONVERSION_LIMITS.localServiceMaxPages} pages. The PDF never leaves
          this browser tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">What is preserved</h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>Page order and PDF.js text item order.</li>
              <li>Page markers in TXT or Markdown.</li>
              <li>A UTF-8 download of all extracted text.</li>
              <li>Empty-page warnings and a clear no-text result.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">
              Scanned files
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Image-only PDFs contain no selectable text. Use OCR PDF to add a
              searchable text layer before extracting.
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
              mimeType: result.mimeType,
              size: result.bytes.byteLength,
              objectUrl: objectUrl ?? undefined,
            }}
            onReset={reset}
            title="Extracted text is ready"
          />
          <ConversionSummary summary={result.summary} title="Extraction result" />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `extract-warning-${index}`,
              message,
            }))}
          />
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-text">
                Text preview
              </h2>
              <Badge tone="neutral">{result.text.length.toLocaleString()} characters</Badge>
            </div>
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-[7px] bg-surface-2 p-3 text-[11px] leading-relaxed text-text">
              {result.text.slice(0, 16_000) || "No text extracted."}
            </pre>
          </Card>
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
          title="Choose a PDF"
          description="APOS opens the PDF locally, checks the PDF signature and extracts text page by page."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void addFile(files)}
            disabled={reading || running}
            title="Drop a PDF to extract text"
            hint="PDF only · browser-local"
            note="No document upload · OCR is a separate tool."
            icon="FileSearch"
            inputLabel="Choose a PDF to extract text"
          />
          {reading ? (
            <p className="mt-2 text-[11.5px] text-muted">Checking the PDF…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileText" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {formatBytes(file.size)} · PDF · text extraction
                </p>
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
            title="Output format"
            description="Markdown adds page headings; TXT uses plain page separators."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OptionField label="Format">
                <SegmentedOptions
                  label="Text output format"
                  value={format}
                  onChange={(value) => {
                    setFormat(value as ExtractTextFormat);
                    setResult(null);
                    clearObjectUrl();
                  }}
                  options={[
                    { value: "txt", label: "Plain text" },
                    { value: "markdown", label: "Markdown" },
                  ]}
                />
              </OptionField>
              <label className="flex items-center gap-2 pt-6 text-[11.5px] text-text">
                <input
                  type="checkbox"
                  checked={includePageMarkers}
                  onChange={(event) => {
                    setIncludePageMarkers(event.target.checked);
                    setResult(null);
                    clearObjectUrl();
                  }}
                  disabled={running}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                Include page markers
              </label>
            </div>
            <ConversionNote>
              PDF.js text items are not a layout reconstruction. Multi-column
              pages, tables and vector outlines may produce a different order
              than the visual page.
            </ConversionNote>
          </ToolStep>
          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[10.5px] text-faint">
              Text is extracted in this tab with the bundled PDF.js worker. No
              PDF bytes or extracted text are sent to APOS or an external service.
            </p>
          </ConversionPrivacyDisclosure>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">Extract text</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {format === "markdown" ? "Markdown" : "Plain text"} output · page markers{" "}
                  {includePageMarkers ? "on" : "off"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="FileSearch" className="size-4" />
                Extract text
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
